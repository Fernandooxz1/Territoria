import { normalizeRoomCode, roomCodeToPeerId } from "./room-code.js";

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" }
  ]
};

const MAX_RECONNECT_ATTEMPTS = 4;
const RECONNECT_DELAYS_MS = [1200, 2400, 3800, 5000];
const ACTION_ACK_TIMEOUT_MS = 2800;

export function createPeerClient({
  roomCode,
  profile,
  token,
  onWelcome,
  onLobbyChange,
  onGameState,
  onAimUpdate,
  onDiceRolling,
  onClockSync,
  onReaction,
  onReconnecting,
  onReconnected,
  onRejected,
  onDisconnected,
  onStatus
}) {
  if (!window.Peer) {
    onRejected?.("No se pudo cargar PeerJS para modo online.");
    return null;
  }

  const cleanCode = normalizeRoomCode(roomCode);
  const targetPeerId = roomCodeToPeerId(cleanCode);
  const clientInstanceId = Math.random().toString(36).slice(2, 9);
  let peer = null;
  let conn = null;
  let destroyed = false;
  let everWelcomed = false;
  let handshakeDone = false;
  let reconnectingNow = false;
  let timeoutId = null;
  let retryTimerId = null;
  let ackTimerId = null;
  let watchdogId = null;
  let reconnectAttempt = 0;
  let lastHostMsgAt = Date.now();
  let actionSeq = 0;
  const pendingActions = []; // [{ seq, action, sentAt }]

  function isConnHealthy(c) {
    if (!c || !c.open) return false;
    if (c.dataChannel && c.dataChannel.readyState && c.dataChannel.readyState !== "open") return false;
    const ice = c.peerConnection?.iceConnectionState;
    if (ice === "failed" || ice === "closed") return false;
    return true;
  }

  function safeSend(c, payload) {
    if (!isConnHealthy(c)) return false;
    try {
      c.send(payload);
      return true;
    } catch (_) {
      return false;
    }
  }

  function clearTimers() {
    if (timeoutId) { clearTimeout(timeoutId); timeoutId = null; }
    if (retryTimerId) { clearTimeout(retryTimerId); retryTimerId = null; }
    if (ackTimerId) { clearTimeout(ackTimerId); ackTimerId = null; }
  }

  function armAckTimer() {
    if (ackTimerId || pendingActions.length === 0 || destroyed || reconnectingNow) return;
    ackTimerId = setTimeout(() => {
      ackTimerId = null;
      if (destroyed || reconnectingNow || pendingActions.length === 0) return;
      const oldest = pendingActions[0];
      if (Date.now() - oldest.sentAt >= ACTION_ACK_TIMEOUT_MS - 100) {
        // La acción no recibió respuesta del Host: el DataChannel quedó congelado, reconectar y reenviar
        scheduleReconnectOrFail("Reconectando canal de juego...");
      } else {
        armAckTimer();
      }
    }, ACTION_ACK_TIMEOUT_MS);
  }

  function flushPendingActions() {
    if (!handshakeDone || !isConnHealthy(conn) || pendingActions.length === 0) return;
    const now = Date.now();
    for (const item of pendingActions) {
      item.sentAt = now;
      safeSend(conn, { type: "ACTION", cid: clientInstanceId, seq: item.seq, action: item.action });
    }
    armAckTimer();
  }

  function scheduleReconnectOrFail(reasonMsg) {
    if (destroyed || reconnectingNow) return;
    clearTimers();
    handshakeDone = false;

    if (!everWelcomed) {
      destroyed = true;
      if (watchdogId) { clearInterval(watchdogId); watchdogId = null; }
      try { peer?.destroy(); } catch (_) {}
      onRejected?.(reasonMsg || `No se pudo conectar a la sala "${cleanCode}".`);
      return;
    }

    if (reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
      destroyed = true;
      pendingActions.length = 0;
      if (watchdogId) { clearInterval(watchdogId); watchdogId = null; }
      try { peer?.destroy(); } catch (_) {}
      onDisconnected?.(reasonMsg || "Se perdió la conexión con el anfitrión.");
      return;
    }

    reconnectingNow = true;
    const attemptNum = reconnectAttempt + 1;
    const delayMs = RECONNECT_DELAYS_MS[reconnectAttempt] || 4000;
    reconnectAttempt++;
    onStatus?.("connecting", `Reconectando a ${cleanCode} (${attemptNum}/${MAX_RECONNECT_ATTEMPTS})...`);
    onReconnecting?.(attemptNum, MAX_RECONNECT_ATTEMPTS);

    if (conn) { try { conn.close(); } catch (_) {} conn = null; }
    if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }

    retryTimerId = setTimeout(() => {
      retryTimerId = null;
      reconnectingNow = false;
      if (!destroyed) openConnection(true);
    }, delayMs);
  }

  function openConnection(isRetry = false) {
    if (destroyed) return;
    if (!isRetry) {
      onStatus?.("connecting", `Conectando a ${cleanCode}...`);
    }
    handshakeDone = false;
    peer = new window.Peer(undefined, { config: ICE_CONFIG });

    timeoutId = setTimeout(() => {
      if (!handshakeDone && !destroyed) {
        scheduleReconnectOrFail(`No se encontró la sala "${cleanCode}" o el anfitrión no respondió.`);
      }
    }, isRetry ? 8000 : 12000);

    peer.on("open", () => {
      if (destroyed) return;
      const activeConn = peer.connect(targetPeerId, { reliable: true });
      conn = activeConn;

      activeConn.on("open", () => {
        if (destroyed || conn !== activeConn) return;
        lastHostMsgAt = Date.now();
        safeSend(activeConn, {
          type: "HELLO",
          token,
          name: profile.nickname,
          colorIdx: profile.colorIdx,
          emblemId: profile.emblemId
        });
      });

      activeConn.on("data", (msg) => {
        if (destroyed || conn !== activeConn || !msg || typeof msg !== "object") return;
        lastHostMsgAt = Date.now();

        if (msg.type === "PING") {
          safeSend(activeConn, { type: "PONG", t: msg.t });
          return;
        }

        if (msg.type === "ACTION_ACK") {
          if (typeof msg.seq === "number") {
            while (pendingActions.length > 0 && pendingActions[0].seq <= msg.seq) {
              pendingActions.shift();
            }
            if (pendingActions.length === 0 && ackTimerId) {
              clearTimeout(ackTimerId);
              ackTimerId = null;
            }
          }
          return;
        }

        if (msg.type === "WELCOME") {
          const wasReconnect = everWelcomed;
          everWelcomed = true;
          handshakeDone = true;
          reconnectingNow = false;
          reconnectAttempt = 0;
          clearTimers();
          onStatus?.("ready", `Conectado a ${cleanCode}`);
          onWelcome?.(msg.seatId, msg.lobby);
          if (wasReconnect) {
            onReconnected?.();
            flushPendingActions();
          }
          return;
        }
        if (msg.type === "LOBBY_UPDATE") {
          onLobbyChange?.(msg.lobby);
          return;
        }
        if (msg.type === "GAME_STATE") {
          onGameState?.(msg.state, msg.fxEvents || [], msg.sfx || null);
          return;
        }
        if (msg.type === "AIM") {
          onAimUpdate?.(msg.aim || null);
          return;
        }
        if (msg.type === "DICE_ROLLING") {
          onDiceRolling?.(msg.payload || null);
          return;
        }
        if (msg.type === "CLOCK_SYNC") {
          onClockSync?.(msg.clock || null);
          return;
        }
        if (msg.type === "REACTION") {
          onReaction?.(msg.payload || null);
          return;
        }
        if (msg.type === "REJECT" || msg.type === "KICKED") {
          clearTimers();
          pendingActions.length = 0;
          if (watchdogId) { clearInterval(watchdogId); watchdogId = null; }
          destroyed = true;
          try { peer?.destroy(); } catch (_) {}
          onRejected?.(msg.message || "No se pudo ingresar a la sala.");
        }
      });

      activeConn.on("close", () => {
        if (destroyed || conn !== activeConn) return;
        scheduleReconnectOrFail("Se cerró la conexión con el anfitrión.");
      });

      activeConn.on("error", () => {
        if (destroyed || conn !== activeConn) return;
        scheduleReconnectOrFail(`No se pudo conectar a la sala "${cleanCode}".`);
      });

      activeConn.on("iceStateChanged", (iceState) => {
        if (destroyed || conn !== activeConn || !handshakeDone) return;
        if (iceState === "failed" || iceState === "closed") {
          scheduleReconnectOrFail("Conexión P2P interrumpida, reconectando...");
        }
      });
    });

    peer.on("error", (err) => {
      if (destroyed) return;
      const msg = err?.type === "peer-unavailable"
        ? `La sala "${cleanCode}" no existe o ya cerró.`
        : `Error de conexión P2P (${err?.type || "red"}).`;
      scheduleReconnectOrFail(msg);
    });
  }

  openConnection(false);

  // Watchdog del cliente: si el Host deja de enviar PING/datos por >16s tras estar conectado, forzar reconexión
  watchdogId = setInterval(() => {
    if (destroyed || !handshakeDone || reconnectingNow) return;
    if (Date.now() - lastHostMsgAt > 16000) {
      scheduleReconnectOrFail("El anfitrión dejó de responder.");
    }
  }, 4500);

  return {
    updateSeat(partial) {
      safeSend(conn, { type: "UPDATE_SEAT", ...partial });
    },
    sendAction(action) {
      if (destroyed || !action) return;
      const seq = ++actionSeq;
      if (pendingActions.length >= 12) pendingActions.shift();
      pendingActions.push({ seq, action, sentAt: Date.now() });

      if (!handshakeDone || !isConnHealthy(conn)) {
        if (everWelcomed && !reconnectingNow) {
          scheduleReconnectOrFail("Reconectando canal de juego...");
        }
        return;
      }
      const sent = safeSend(conn, { type: "ACTION", cid: clientInstanceId, seq, action });
      if (!sent) {
        scheduleReconnectOrFail("Reconectando canal de juego...");
        return;
      }
      armAckTimer();
    },
    sendAim(aimPayload) {
      safeSend(conn, { type: "AIM", aim: aimPayload });
    },
    sendDiceRolling(payload) {
      safeSend(conn, { type: "DICE_ROLLING", payload });
    },
    sendReaction(reactionId) {
      safeSend(conn, { type: "REACTION", reactionId });
    },
    destroy() {
      destroyed = true;
      pendingActions.length = 0;
      clearTimers();
      if (watchdogId) { clearInterval(watchdogId); watchdogId = null; }
      if (conn) { try { conn.close(); } catch (_) {} conn = null; }
      if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }
    }
  };
}
