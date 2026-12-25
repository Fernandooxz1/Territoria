import { PLAYER_COLORS } from "../data/map-data.js";
import { EMBLEMS } from "../data/emblems.js";
import { applyGameAction } from "../engine/actions.js";
import { normalizeClockConfig } from "../engine/clock.js";
import {
  addLog,
  buildFilteredState,
  createGameState,
  currentPlayer,
  ensureStateCompatibility,
  isCountryVisibleTo
} from "../engine/state.js";
import { generateRoomCode, roomCodeToPeerId } from "./room-code.js";

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" }
  ]
};

function findColorIndexByHex(hex, fallbackIdx) {
  const idx = PLAYER_COLORS.findIndex((c) => c.hex.toLowerCase() === String(hex || "").toLowerCase());
  return idx >= 0 ? idx : fallbackIdx % PLAYER_COLORS.length;
}

export function createPeerHost({
  profile,
  token,
  resumeState = null,
  onLobbyChange,
  onGameState,
  onReturnToLobby,
  onAimUpdate,
  onDiceRolling,
  onReaction,
  onStatus,
  onError
}) {
  if (!window.Peer) {
    onError?.("No se pudo cargar PeerJS para modo online.");
    return null;
  }

  let peer = null;
  let destroyed = false;
  let retries = 0;
  let fullState = null;
  let pendingResume = resumeState ? ensureStateCompatibility(JSON.parse(JSON.stringify(resumeState))) : null;
  const conns = new Map(); // peerId -> { conn, seatId, lastSeenAt }
  const lastSeqBySeat = new Map(); // seatId -> { cid, seq }
  const lobbyPruneTimers = new Map(); // seatId -> timeoutId (gracia móvil en Lobby)
  let heartbeatId = null;

  function clearSeatPruneTimer(seatId) {
    const tid = lobbyPruneTimers.get(seatId);
    if (tid) {
      clearTimeout(tid);
      lobbyPruneTimers.delete(seatId);
    }
  }

  function isConnReady(c) {
    if (!c || !c.open) return false;
    if (c.dataChannel && c.dataChannel.readyState && c.dataChannel.readyState !== "open") return false;
    return true;
  }

  function safeSend(c, payload) {
    if (!isConnReady(c)) return false;
    try {
      c.send(payload);
      return true;
    } catch (_) {
      return false;
    }
  }

  let hostSeatId = 0;
  let initialSeats = [];
  let initialRules = {
    winTarget: 30,
    secretObjectives: true,
    showOdds: true,
    fogOfWar: false,
    fortifyMode: "free",
    continentBonusMode: "free",
    clock: normalizeClockConfig({ mode: "none", perTurnSec: 90, initialSec: 600 })
  };

  if (pendingResume) {
    // Reanudar partida guardada: priorizar asiento por token+nombre, luego asiento original del Host (id === 0)
    const hostNick = String(profile.nickname || "").trim().toLowerCase();
    let chosenHostIdx = pendingResume.players.findIndex(
      (p) => p.token && p.token === token && hostNick && p.name.toLowerCase() === hostNick
    );
    if (chosenHostIdx < 0) {
      chosenHostIdx = pendingResume.players.findIndex((p) => p.id === 0);
    }
    if (chosenHostIdx < 0) {
      chosenHostIdx = pendingResume.players.findIndex((p) => p.token && p.token === token);
    }
    if (chosenHostIdx < 0) chosenHostIdx = 0;
    hostSeatId = pendingResume.players[chosenHostIdx].id;
    initialRules = {
      winTarget: pendingResume.winTarget || 30,
      secretObjectives: Boolean(pendingResume.secretObjectives),
      showOdds: pendingResume.showOdds !== false,
      fogOfWar: Boolean(pendingResume.fogOfWar),
      fortifyMode: pendingResume.fortifyMode === "strict" ? "strict" : "free",
      continentBonusMode: pendingResume.continentBonusMode === "mandatory" ? "mandatory" : "free",
      clock: normalizeClockConfig(pendingResume.clock || { mode: "none" })
    };
    initialSeats = pendingResume.players.map((p, idx) => {
      const isHostSeat = p.id === hostSeatId;
      return {
        seatId: p.id,
        token: isHostSeat ? token : (p.token || null),
        peerId: isHostSeat ? "host" : null,
        name: p.name,
        colorIdx: findColorIndexByHex(p.color?.hex, idx),
        emblemId: p.emblemId || EMBLEMS[idx % EMBLEMS.length].id,
        isHost: isHostSeat,
        connected: isHostSeat,
        claimable: !isHostSeat
      };
    });
  } else {
    initialSeats = [
      {
        seatId: 0,
        token,
        peerId: "host",
        name: (profile.nickname || "Anfitrión").trim().slice(0, 18) || "Anfitrión",
        colorIdx: profile.colorIdx ?? 0,
        emblemId: profile.emblemId || EMBLEMS[0].id,
        isHost: true,
        connected: true,
        claimable: false
      }
    ];
  }

  let nextSeatId = initialSeats.reduce((m, s) => Math.max(m, s.seatId), 0) + 1;

  const lobby = {
    roomCode: generateRoomCode(),
    status: "lobby", // "lobby" | "playing"
    resuming: Boolean(pendingResume),
    rules: initialRules,
    seats: initialSeats
  };

  function firstFreeColor(preferred) {
    const used = new Set(lobby.seats.map((s) => s.colorIdx));
    if (typeof preferred === "number" && preferred >= 0 && preferred < PLAYER_COLORS.length && !used.has(preferred)) {
      return preferred;
    }
    for (let i = 0; i < PLAYER_COLORS.length; i++) {
      if (!used.has(i)) return i;
    }
    return 0;
  }

  function firstFreeEmblem(preferred) {
    const used = new Set(lobby.seats.map((s) => s.emblemId));
    if (preferred && EMBLEMS.some((e) => e.id === preferred) && !used.has(preferred)) {
      return preferred;
    }
    const free = EMBLEMS.find((e) => !used.has(e.id));
    return free ? free.id : EMBLEMS[0].id;
  }

  function publicLobbySnapshot() {
    return {
      roomCode: lobby.roomCode,
      status: lobby.status,
      resuming: lobby.resuming,
      rules: {
        winTarget: lobby.rules.winTarget,
        secretObjectives: lobby.rules.secretObjectives,
        showOdds: Boolean(lobby.rules.showOdds),
        fogOfWar: Boolean(lobby.rules.fogOfWar),
        fortifyMode: lobby.rules.fortifyMode,
        continentBonusMode: lobby.rules.continentBonusMode,
        clock: { ...lobby.rules.clock }
      },
      seats: lobby.seats.map((s) => ({
        seatId: s.seatId,
        name: s.name,
        colorIdx: s.colorIdx,
        emblemId: s.emblemId,
        isHost: s.isHost,
        connected: s.connected,
        claimable: Boolean(s.claimable)
      }))
    };
  }

  function broadcastLobby() {
    const snap = publicLobbySnapshot();
    onLobbyChange?.(snap);
    for (const { conn } of conns.values()) {
      safeSend(conn, { type: "LOBBY_UPDATE", lobby: snap });
    }
  }

  function dedupeSeatName(rawName, fallback, excludeSeatId = null) {
    const base = String(rawName || fallback || "Jugador").trim().slice(0, 18) || fallback || "Jugador";
    const exists = (cand) => lobby.seats.some(
      (s) => s.seatId !== excludeSeatId && s.name.toLowerCase() === cand.toLowerCase()
    );
    if (!exists(base)) return base;
    for (let n = 2; n <= 9; n++) {
      const suffix = ` (${n})`;
      const cand = `${base.slice(0, 18 - suffix.length).trim()}${suffix}`;
      if (!exists(cand)) return cand;
    }
    return base;
  }

  function filterFxForRecipient(fxEvents, recipientId) {
    const fogActive = Boolean(fullState && fullState.fogOfWar && fullState.winnerId === null);
    return (fxEvents || []).filter((ev) => {
      if (ev.type === "drawCard") return ev.playerId === recipientId;
      if (fogActive && ev.country && (ev.type === "float" || ev.type === "flash" || ev.type === "bounce")) {
        return isCountryVisibleTo(fullState, ev.country, recipientId);
      }
      return true;
    });
  }

  function broadcastGameState(fxEvents = [], sfx = null) {
    if (!fullState) return;
    const hostView = buildFilteredState(fullState, hostSeatId);
    onGameState?.(hostView, filterFxForRecipient(fxEvents, hostSeatId), sfx);
    for (const { conn, seatId } of conns.values()) {
      safeSend(conn, {
        type: "GAME_STATE",
        state: buildFilteredState(fullState, seatId),
        fxEvents: filterFxForRecipient(fxEvents, seatId),
        sfx
      });
    }
  }

  function broadcastReaction(senderSeatId, reactionId) {
    if (!fullState || !reactionId) return;
    const pl = fullState.players.find((p) => p.id === senderSeatId);
    const payload = {
      reactionId,
      playerId: senderSeatId,
      playerName: pl ? pl.name : "Jugador",
      colorHex: pl ? pl.color.hex : "#c59540",
      emblemId: pl ? pl.emblemId : EMBLEMS[0].id
    };
    onReaction?.(payload);
    for (const { conn } of conns.values()) {
      safeSend(conn, { type: "REACTION", payload });
    }
  }

  function broadcastAim(senderSeatId, aimPayload) {
    if (!fullState || fullState.winnerId !== null || fullState.paused) return;
    if (currentPlayer(fullState).id !== senderSeatId) return;
    const seat = lobby.seats.find((s) => s.seatId === senderSeatId);
    const enriched = aimPayload
      ? {
          from: aimPayload.from || null,
          to: aimPayload.to || null,
          phase: fullState.phase,
          playerId: senderSeatId,
          playerName: seat ? seat.name : currentPlayer(fullState).name,
          colorHex: currentPlayer(fullState).color.hex
        }
      : null;

    const fogActive = Boolean(fullState.fogOfWar && fullState.winnerId === null);
    const canSeeAim = (viewerId) => {
      if (!enriched || !fogActive) return true;
      const fromVis = enriched.from ? isCountryVisibleTo(fullState, enriched.from, viewerId) : false;
      const toVis = enriched.to ? isCountryVisibleTo(fullState, enriched.to, viewerId) : false;
      return fromVis || toVis;
    };

    if (senderSeatId !== hostSeatId) {
      onAimUpdate?.(canSeeAim(hostSeatId) ? enriched : null);
    }
    for (const { conn, seatId } of conns.values()) {
      if (seatId !== senderSeatId) {
        safeSend(conn, { type: "AIM", aim: canSeeAim(seatId) ? enriched : null });
      }
    }
  }

  function broadcastDiceRolling(senderSeatId, payload) {
    if (!fullState || fullState.winnerId !== null || fullState.paused) return;
    if (currentPlayer(fullState).id !== senderSeatId) return;
    if (senderSeatId !== hostSeatId) {
      onDiceRolling?.(payload);
    }
    for (const { conn, seatId } of conns.values()) {
      if (seatId !== senderSeatId) {
        safeSend(conn, { type: "DICE_ROLLING", payload });
      }
    }
  }

  function handleActionFrom(senderSeatId, action) {
    if (!fullState || fullState.winnerId !== null || !action) return;
    if (action.type === "TOGGLE_PAUSE") {
      const seat = lobby.seats.find((s) => s.seatId === senderSeatId);
      const { changed, fxEvents, sfx } = applyGameAction(fullState, {
        type: "TOGGLE_PAUSE",
        by: seat ? seat.name : "Jugador"
      });
      if (changed) {
        broadcastAim(currentPlayer(fullState).id, null);
        broadcastGameState(fxEvents, sfx);
      }
      return;
    }

    if (action.type !== "TIMEOUT_TURN" && currentPlayer(fullState).id !== senderSeatId) return;
    const { changed, fxEvents, sfx } = applyGameAction(fullState, action);
    if (changed) {
      // Actualizar siempre primero el estado autoritativo (Host + invitados) y limpiar mira con safeSend
      onAimUpdate?.(null);
      for (const { conn } of conns.values()) {
        safeSend(conn, { type: "AIM", aim: null });
      }
      broadcastGameState(fxEvents, sfx);
    }
  }

  function attachSeat(conn, seat, msgToken) {
    clearSeatPruneTimer(seat.seatId);
    // Si había una conexión previa colgada (half-open) en ese asiento, limpiarla antes de reasignar
    if (seat.peerId && seat.peerId !== conn.peer && conns.has(seat.peerId)) {
      const stale = conns.get(seat.peerId);
      conns.delete(seat.peerId);
      try { stale.conn.close(); } catch (_) {}
    }
    seat.peerId = conn.peer;
    seat.connected = true;
    seat.claimable = false;
    if (msgToken) seat.token = msgToken;
    conns.set(conn.peer, { conn, seatId: seat.seatId, lastSeenAt: Date.now() });
    safeSend(conn, { type: "WELCOME", seatId: seat.seatId, lobby: publicLobbySnapshot() });
  }

  function handleConnClose(conn) {
    const entry = conns.get(conn.peer);
    if (!entry) return;
    conns.delete(conn.peer);
    const seat = lobby.seats.find((s) => s.seatId === entry.seatId);
    if (lobby.status === "lobby") {
      if (lobby.resuming && seat) {
        seat.connected = false;
        seat.claimable = true;
        seat.peerId = null;
      } else if (seat) {
        // Gracia de 60s por si el invitado fue a WhatsApp desde el celular antes de empezar
        seat.connected = false;
        seat.peerId = null;
        clearSeatPruneTimer(seat.seatId);
        const tid = setTimeout(() => {
          lobbyPruneTimers.delete(seat.seatId);
          if (destroyed || lobby.status !== "lobby" || lobby.resuming) return;
          const cur = lobby.seats.find((s) => s.seatId === seat.seatId);
          if (cur && !cur.connected && !cur.isHost) {
            lobby.seats = lobby.seats.filter((s) => s.seatId !== seat.seatId);
            broadcastLobby();
          }
        }, 60000);
        lobbyPruneTimers.set(seat.seatId, tid);
      }
      broadcastLobby();
    } else if (seat) {
      seat.connected = false;
      seat.peerId = null;
      if (fullState) {
        addLog(fullState, `⚠ ${seat.name} cambió de app o perdió señal. Esperando reconexión...`);
        broadcastGameState([], null);
      }
      broadcastLobby();
    }
  }

  function handleIncomingData(conn, msg) {
    if (!msg || typeof msg !== "object") return;
    const existingEntry = conns.get(conn.peer);
    if (existingEntry) {
      existingEntry.lastSeenAt = Date.now();
    }
    if (msg.type === "PONG") return;
    if (msg.type === "CLIENT_PING") {
      safeSend(conn, { type: "PONG", t: msg.t });
      return;
    }

    if (msg.type === "HELLO") {
      const cleanName = String(msg.name || "").trim().toLowerCase();
      // Permitir reconexión por token incluso si la conexión anterior aún figuraba half-open
      const byToken = msg.token
        ? lobby.seats.find((s) => !s.isHost && s.token && s.token === msg.token)
        : null;
      const byClaimableName = cleanName
        ? lobby.seats.find((s) => !s.isHost && !s.connected && s.claimable && s.name.toLowerCase() === cleanName)
        : null;
      const byClaimableAny = lobby.seats.find((s) => !s.isHost && !s.connected && s.claimable);

      if (lobby.status !== "lobby") {
        const targetSeat = byToken || byClaimableName || byClaimableAny;
        if (targetSeat) {
          attachSeat(conn, targetSeat, msg.token || `guest-${conn.peer}`);
          if (fullState) {
            const pl = fullState.players.find((p) => p.id === targetSeat.seatId);
            if (pl) pl.token = targetSeat.token;
            addLog(fullState, `🟢 ${targetSeat.name} se reconectó a la partida.`);
          }
          broadcastLobby();
          broadcastGameState([], "turn");
          return;
        }
        safeSend(conn, { type: "REJECT", message: "La partida ya comenzó (sin modo espectador)." });
        setTimeout(() => { try { conn.close(); } catch (_) {} }, 120);
        return;
      }

      // En Lobby: si estamos reanudando una partida guardada, asignar a un asiento guardado libre
      if (lobby.resuming) {
        const targetSeat = byToken || byClaimableName || byClaimableAny;
        if (!targetSeat) {
          safeSend(conn, { type: "REJECT", message: "Todos los asientos de esta partida guardada ya están ocupados." });
          setTimeout(() => { try { conn.close(); } catch (_) {} }, 120);
          return;
        }
        attachSeat(conn, targetSeat, msg.token || `guest-${conn.peer}`);
        broadcastLobby();
        return;
      }

      if (byToken) {
        attachSeat(conn, byToken, msg.token);
        broadcastLobby();
        return;
      }

      if (lobby.seats.length >= 6) {
        safeSend(conn, { type: "REJECT", message: "La sala está llena (máximo 6 jugadores)." });
        setTimeout(() => { try { conn.close(); } catch (_) {} }, 120);
        return;
      }

      const fallbackName = `Jugador ${lobby.seats.length + 1}`;
      const seat = {
        seatId: nextSeatId++,
        token: msg.token || `guest-${conn.peer}`,
        peerId: conn.peer,
        name: dedupeSeatName(msg.name, fallbackName),
        colorIdx: firstFreeColor(msg.colorIdx),
        emblemId: firstFreeEmblem(msg.emblemId),
        isHost: false,
        connected: true,
        claimable: false
      };
      lobby.seats.push(seat);
      conns.set(conn.peer, { conn, seatId: seat.seatId, lastSeenAt: Date.now() });
      safeSend(conn, { type: "WELCOME", seatId: seat.seatId, lobby: publicLobbySnapshot() });
      broadcastLobby();
      return;
    }

    const entry = conns.get(conn.peer);
    if (!entry) return;

    if (msg.type === "UPDATE_SEAT" && lobby.status === "lobby" && !lobby.resuming) {
      const seat = lobby.seats.find((s) => s.seatId === entry.seatId);
      if (!seat) return;
      if (typeof msg.name === "string" && msg.name.trim()) {
        seat.name = dedupeSeatName(msg.name, seat.name, seat.seatId);
      }
      if (typeof msg.colorIdx === "number" && msg.colorIdx >= 0 && msg.colorIdx < PLAYER_COLORS.length) {
        const taken = lobby.seats.some((s) => s.seatId !== seat.seatId && s.colorIdx === msg.colorIdx);
        if (!taken) seat.colorIdx = msg.colorIdx;
      }
      if (typeof msg.emblemId === "string" && EMBLEMS.some((e) => e.id === msg.emblemId)) {
        const taken = lobby.seats.some((s) => s.seatId !== seat.seatId && s.emblemId === msg.emblemId);
        if (!taken) seat.emblemId = msg.emblemId;
      }
      broadcastLobby();
      return;
    }

    if (msg.type === "ACTION" && lobby.status === "playing") {
      // Confirmar recepción inmediata al cliente y evitar duplicar acciones reenviadas tras reconexión
      if (typeof msg.seq === "number") {
        safeSend(conn, { type: "ACTION_ACK", seq: msg.seq });
        const cid = String(msg.cid || "");
        const prev = lastSeqBySeat.get(entry.seatId);
        if (prev && prev.cid === cid && msg.seq <= prev.seq) {
          if (fullState) {
            safeSend(conn, {
              type: "GAME_STATE",
              state: buildFilteredState(fullState, entry.seatId),
              fxEvents: [],
              sfx: null
            });
          }
          return;
        }
        lastSeqBySeat.set(entry.seatId, { cid, seq: msg.seq });
      }
      handleActionFrom(entry.seatId, msg.action);
      return;
    }

    if (msg.type === "AIM" && lobby.status === "playing") {
      broadcastAim(entry.seatId, msg.aim);
      return;
    }

    if (msg.type === "DICE_ROLLING" && lobby.status === "playing") {
      broadcastDiceRolling(entry.seatId, msg.payload);
      return;
    }

    if (msg.type === "REACTION" && lobby.status === "playing") {
      broadcastReaction(entry.seatId, msg.reactionId);
    }
  }

  function openPeer() {
    if (destroyed) return;
    const peerId = roomCodeToPeerId(lobby.roomCode);
    onStatus?.("connecting", `Abriendo sala ${lobby.roomCode}...`);
    peer = new window.Peer(peerId, { config: ICE_CONFIG });

    peer.on("open", () => {
      if (destroyed) return;
      onStatus?.("ready", `Sala activa (${lobby.roomCode})`);
      broadcastLobby();
    });

    peer.on("connection", (conn) => {
      conn.on("data", (data) => handleIncomingData(conn, data));
      conn.on("close", () => handleConnClose(conn));
      conn.on("error", () => handleConnClose(conn));
      conn.on("iceStateChanged", (iceState) => {
        if (iceState === "failed" || iceState === "closed") {
          handleConnClose(conn);
        }
      });
    });

    peer.on("error", (err) => {
      if (destroyed) return;
      if (err && err.type === "unavailable-id" && retries < 3) {
        retries++;
        try { peer.destroy(); } catch (_) {}
        lobby.roomCode = generateRoomCode();
        openPeer();
        return;
      }
      onStatus?.("error", "Error de conexión P2P");
      onError?.(`No se pudo abrir la sala P2P (${err?.type || "red"}).`);
    });
  }

  openPeer();

  function reviveSignalingIfDisconnected() {
    if (destroyed || !peer || peer.destroyed) return;
    if (peer.disconnected) {
      try { peer.reconnect(); } catch (_) {}
    }
  }

  function onHostVisibilityChange() {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      reviveSignalingIfDisconnected();
    }
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onHostVisibilityChange);
  }

  // Heartbeat cada 5s (con ventana de 45s para tolerar cambios breves a WhatsApp en celulares sin cortar el asiento)
  heartbeatId = setInterval(() => {
    if (destroyed) return;
    reviveSignalingIfDisconnected();
    const now = Date.now();
    for (const entry of Array.from(conns.values())) {
      if (now - entry.lastSeenAt > 45000) {
        try { entry.conn.close(); } catch (_) {}
        handleConnClose(entry.conn);
      } else if (entry.conn.open) {
        safeSend(entry.conn, { type: "PING", t: now });
      }
    }
  }, 5000);

  return {
    getRoomCode: () => lobby.roomCode,
    getHostSeatId: () => hostSeatId,
    getLobby: () => publicLobbySnapshot(),
    getFullState: () => fullState,
    updateRules(partial) {
      if (lobby.status !== "lobby" || lobby.resuming) return;
      if (typeof partial.winTarget === "number") {
        lobby.rules.winTarget = Math.max(10, Math.min(50, partial.winTarget));
      }
      if (typeof partial.secretObjectives === "boolean") {
        lobby.rules.secretObjectives = partial.secretObjectives;
      }
      if (typeof partial.showOdds === "boolean") {
        lobby.rules.showOdds = partial.showOdds;
      }
      if (typeof partial.fogOfWar === "boolean") {
        lobby.rules.fogOfWar = partial.fogOfWar;
      }
      if (partial.fortifyMode === "free" || partial.fortifyMode === "strict") {
        lobby.rules.fortifyMode = partial.fortifyMode;
      }
      if (partial.continentBonusMode === "free" || partial.continentBonusMode === "mandatory") {
        lobby.rules.continentBonusMode = partial.continentBonusMode;
      }
      if (partial.clock && typeof partial.clock === "object") {
        lobby.rules.clock = normalizeClockConfig({ ...lobby.rules.clock, ...partial.clock });
      }
      broadcastLobby();
    },
    updateHostSeat(partial) {
      if (lobby.status !== "lobby" || lobby.resuming) return;
      const hostSeat = lobby.seats.find((s) => s.isHost);
      if (!hostSeat) return;
      if (typeof partial.colorIdx === "number" && partial.colorIdx >= 0 && partial.colorIdx < PLAYER_COLORS.length) {
        const taken = lobby.seats.some((s) => s.seatId !== hostSeat.seatId && s.colorIdx === partial.colorIdx);
        if (!taken) hostSeat.colorIdx = partial.colorIdx;
      }
      if (typeof partial.emblemId === "string" && EMBLEMS.some((e) => e.id === partial.emblemId)) {
        const taken = lobby.seats.some((s) => s.seatId !== hostSeat.seatId && s.emblemId === partial.emblemId);
        if (!taken) hostSeat.emblemId = partial.emblemId;
      }
      broadcastLobby();
    },
    kickSeat(seatId) {
      if (lobby.status !== "lobby" || seatId === hostSeatId) return;
      for (const [pid, entry] of conns.entries()) {
        if (entry.seatId === seatId) {
          try { entry.conn.send({ type: "KICKED", message: "El anfitrión te retiró de la sala." }); } catch (_) {}
          setTimeout(() => { try { entry.conn.close(); } catch (_) {} }, 100);
          conns.delete(pid);
        }
      }
      if (lobby.resuming) {
        const s = lobby.seats.find((x) => x.seatId === seatId);
        if (s) { s.connected = false; s.claimable = true; s.peerId = null; }
      } else {
        clearSeatPruneTimer(seatId);
        lobby.seats = lobby.seats.filter((s) => s.seatId !== seatId);
      }
      broadcastLobby();
    },
    releaseSeat(seatId) {
      if (lobby.status !== "playing" || seatId === hostSeatId) return;
      const seat = lobby.seats.find((s) => s.seatId === seatId);
      if (!seat || seat.connected) return;
      seat.claimable = !seat.claimable;
      if (fullState) {
        addLog(
          fullState,
          seat.claimable
            ? `🔓 Asiento de ${seat.name} liberado: puede entrar desde otro dispositivo.`
            : `🔒 Asiento de ${seat.name} bloqueado nuevamente.`
        );
        broadcastGameState([], null);
      }
      broadcastLobby();
    },
    startGame() {
      if (lobby.status !== "lobby") return false;
      const connectedCount = lobby.seats.filter((s) => s.connected).length;
      if (connectedCount < 2) return false;
      if (!lobby.resuming) {
        // Limpiar asientos temporales desconectados antes de iniciar partida nueva
        for (const s of lobby.seats) {
          if (!s.connected && !s.isHost) clearSeatPruneTimer(s.seatId);
        }
        lobby.seats = lobby.seats.filter((s) => s.connected || s.isHost);
      }
      lobby.status = "playing";
      if (pendingResume) {
        fullState = pendingResume;
        fullState.online = true;
        fullState.showHandoff = false;
        fullState.paused = false;
        fullState.pausedBy = null;
        for (const s of lobby.seats) {
          const pl = fullState.players.find((p) => p.id === s.seatId);
          if (pl) pl.token = s.token;
        }
        addLog(fullState, `📂 Partida reanudada en sala ${lobby.roomCode}.`);
        pendingResume = null;
      } else {
        fullState = createGameState(
          lobby.seats,
          lobby.rules.winTarget,
          lobby.rules.secretObjectives,
          {
            online: true,
            clock: lobby.rules.clock,
            fortifyMode: lobby.rules.fortifyMode,
            continentBonusMode: lobby.rules.continentBonusMode,
            showOdds: lobby.rules.showOdds,
            fogOfWar: lobby.rules.fogOfWar
          }
        );
      }
      broadcastLobby();
      broadcastGameState([], "turn");
      return true;
    },
    sendHostAction(action) {
      handleActionFrom(hostSeatId, action);
    },
    sendHostAim(aimPayload) {
      broadcastAim(hostSeatId, aimPayload);
    },
    sendHostDiceRolling(payload) {
      broadcastDiceRolling(hostSeatId, payload);
    },
    sendHostReaction(reactionId) {
      broadcastReaction(hostSeatId, reactionId);
    },
    broadcastClockSync() {
      if (!fullState) return;
      const clockSnap = JSON.parse(JSON.stringify(fullState.clock));
      for (const { conn } of conns.values()) {
        safeSend(conn, { type: "CLOCK_SYNC", clock: clockSnap });
      }
    },
    returnToLobby() {
      if (destroyed) return false;
      fullState = null;
      pendingResume = null;
      lastSeqBySeat.clear();
      lobby.status = "lobby";
      lobby.resuming = false;
      for (const s of lobby.seats) {
        clearSeatPruneTimer(s.seatId);
      }
      lobby.seats = lobby.seats.filter((s) => s.isHost || s.connected);
      const snap = publicLobbySnapshot();
      onReturnToLobby?.(snap);
      onLobbyChange?.(snap);
      for (const { conn } of conns.values()) {
        safeSend(conn, { type: "RETURN_TO_LOBBY", lobby: snap });
      }
      return true;
    },
    destroy() {
      destroyed = true;
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onHostVisibilityChange);
      }
      for (const tid of lobbyPruneTimers.values()) clearTimeout(tid);
      lobbyPruneTimers.clear();
      if (heartbeatId) { clearInterval(heartbeatId); heartbeatId = null; }
      for (const { conn } of conns.values()) {
        try { conn.close(); } catch (_) {}
      }
      conns.clear();
      if (peer) {
        try { peer.destroy(); } catch (_) {}
        peer = null;
      }
    }
  };
}
