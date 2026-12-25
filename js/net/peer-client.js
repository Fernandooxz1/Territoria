import { normalizeRoomCode, roomCodeToPeerId } from "./room-code.js";

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" }
  ]
};

const MAX_RECONNECT_ATTEMPTS = 8;
const RECONNECT_DELAYS_MS = [600, 1300, 2200, 3200, 4200, 5200, 6500, 8000];
const ACTION_ACK_TIMEOUT_MS = 3000;
const WAKE_PROBE_TIMEOUT_MS = 2200;

function isDocumentHidden() {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

export function createPeerClient({
  roomCode,
  profile,
  token,
  onWelcome,
  onLobbyChange,
  onGameState,
  onReturnToLobby,
  onAimUpdate,
  onDiceRolling,
  onClockSync,
  onReaction,
  onReconnecting,
  onReconnected,
  onReconnectExhausted,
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
  let pausedForBackground = false;
  let exhaustedPaused = false;
  let timeoutId = null;
  let retryTimerId = null;
  let ackTimerId = null;
  let wakeProbeTimerId = null;
  let watchdogId = null;
  let reconnectAttempt = 0;
  let lastHostMsgAt = Date.now();
  let actionSeq = 0;
  const pendingActions = []; // [{ seq, action, sentAt }]

  function isConnHealthy(c) {
    if (!c || !c.open) return false;
    if (c.dataChannel && c.dataChannel.readyState && c.dataChannel.readyState !== "open") return false;
    const ice = c.peerConnection?.iceConnectionState;
    if (ice === "failed" || ice === "closed" || ice === "disconnected") return false;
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
    if (wakeProbeTimerId) { clearTimeout(wakeProbeTimerId); wakeProbeTimerId = null; }
  }

  function tearDownCurrentPeer() {
    if (conn) { try { conn.close(); } catch (_) {} conn = null; }
    if (peer) { try { peer.destroy(); } catch (_) {} peer = null; }
  }

  function armAckTimer() {
    if (ackTimerId || pendingActions.length === 0 || destroyed || reconnectingNow || isDocumentHidden()) return;
    ackTimerId = setTimeout(() => {
      ackTimerId = null;
      if (destroyed || reconnectingNow || pendingActions.length === 0 || isDocumentHidden()) return;
      const oldest = pendingActions[0];
      if (Date.now() - oldest.sentAt >= ACTION_ACK_TIMEOUT_MS - 100) {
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

  function scheduleReconnectOrFail(reasonMsg, immediate = false) {
    if (destroyed) return;
    clearTimers();
    handshakeDone = false;

    if (!everWelcomed) {
      // Si el usuario cambió a WhatsApp antes de completar el primer ingreso, esperar a que vuelva
      if (isDocumentHidden()) {
        pausedForBackground = true;
        tearDownCurrentPeer();
        return;
      }
      destroyed = true;
      if (watchdogId) { clearInterval(watchdogId); watchdogId = null; }
      tearDownCurrentPeer();
      onRejected?.(reasonMsg || `No se pudo conectar a la sala "${cleanCode}".`);
      return;
    }

    // CLAVE MÓVIL (WhatsApp / cambio de app): mientras la pestaña está en 2do plano, NO gastar intentos
    // ni expulsar al jugador al menú; pausar y reconectar apenas vuelva a primer plano.
    if (isDocumentHidden()) {
      pausedForBackground = true;
      reconnectingNow = false;
      tearDownCurrentPeer();
      return;
    }

    if (reconnectingNow && !immediate) return;

    if (reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
      reconnectingNow = false;
      exhaustedPaused = true;
      tearDownCurrentPeer();
      onStatus?.("error", `Sin respuesta de ${cleanCode}`);
      if (onReconnectExhausted) {
        onReconnectExhausted(reasonMsg || "No se pudo restablecer la conexión con el anfitrión.");
      } else {
        destroyed = true;
        pendingActions.length = 0;
        if (watchdogId) { clearInterval(watchdogId); watchdogId = null; }
        onDisconnected?.(reasonMsg || "Se perdió la conexión con el anfitrión.");
      }
      return;
    }

    exhaustedPaused = false;
    reconnectingNow = true;
    const attemptNum = reconnectAttempt + 1;
    const delayMs = immediate ? 120 : (RECONNECT_DELAYS_MS[reconnectAttempt] || 5000);
    reconnectAttempt++;
    onStatus?.("connecting", `Reconectando a ${cleanCode} (${attemptNum}/${MAX_RECONNECT_ATTEMPTS})...`);
    onReconnecting?.(attemptNum, MAX_RECONNECT_ATTEMPTS);

    tearDownCurrentPeer();

    retryTimerId = setTimeout(() => {
      retryTimerId = null;
      reconnectingNow = false;
      if (destroyed) return;
      if (isDocumentHidden()) {
        pausedForBackground = true;
        return;
      }
      openConnection(true);
    }, delayMs);
  }

  function handleForegroundResume() {
    if (destroyed || isDocumentHidden()) return;
    lastHostMsgAt = Date.now();

    // Si se cayó mientras estaba en WhatsApp o había agotado reintentos, reconectar al instante con contador limpio
    if (pausedForBackground || exhaustedPaused || (!handshakeDone && !reconnectingNow)) {
      pausedForBackground = false;
      exhaustedPaused = false;
      reconnectAttempt = 0;
      reconnectingNow = false;
      scheduleReconnectOrFail("Retomando conexión tras volver a la app...", true);
      return;
    }

    if (!handshakeDone) return;

    if (!isConnHealthy(conn)) {
      reconnectAttempt = 0;
      scheduleReconnectOrFail("Restableciendo canal tras volver a la app...", true);
      return;
    }

    // El canal parece abierto, pero en iOS/Android puede haber quedado zombie: enviar sonda inmediata
    const probeAt = Date.now();
    const sent = safeSend(conn, { type: "CLIENT_PING", t: probeAt });
    if (!sent) {
      reconnectAttempt = 0;
      scheduleReconnectOrFail("Restableciendo canal...", true);
      return;
    }
    if (wakeProbeTimerId) clearTimeout(wakeProbeTimerId);
    wakeProbeTimerId = setTimeout(() => {
      wakeProbeTimerId = null;
      if (destroyed || isDocumentHidden() || reconnectingNow) return;
      if (lastHostMsgAt < probeAt) {
        reconnectAttempt = 0;
        scheduleReconnectOrFail("Reconectando con la sala...", true);
      } else {
        flushPendingActions();
      }
    }, WAKE_PROBE_TIMEOUT_MS);
  }

  function onVisibilityChange() {
    if (!isDocumentHidden()) handleForegroundResume();
  }
  function onPageShow() {
    if (!isDocumentHidden()) handleForegroundResume();
  }
  function onNetworkOnline() {
    if (!isDocumentHidden()) handleForegroundResume();
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }
  if (typeof window !== "undefined") {
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onNetworkOnline);
  }

  function removeLifecycleListeners() {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    if (typeof window !== "undefined") {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onNetworkOnline);
    }
  }

  function openConnection(isRetry = false) {
    if (destroyed) return;
    if (isDocumentHidden() && everWelcomed) {
      pausedForBackground = true;
      return;
    }
    if (!isRetry) {
      onStatus?.("connecting", `Conectando a ${cleanCode}...`);
    }
    handshakeDone = false;
    peer = new window.Peer(undefined, { config: ICE_CONFIG });

    timeoutId = setTimeout(() => {
      if (!handshakeDone && !destroyed) {
        scheduleReconnectOrFail(`No se encontró la sala "${cleanCode}" o el anfitrión no respondió.`);
      }
    }, isRetry ? 8500 : 12000);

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
        if (msg.type === "PONG") {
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
          pausedForBackground = false;
          exhaustedPaused = false;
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
        if (msg.type === "RETURN_TO_LOBBY") {
          pendingActions.length = 0;
          onReturnToLobby?.(msg.lobby);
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
          removeLifecycleListeners();
          destroyed = true;
          tearDownCurrentPeer();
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

  // Watchdog activo solo cuando la pestaña está visible (no desconectar en 2do plano mientras usa WhatsApp)
  watchdogId = setInterval(() => {
    if (destroyed || !handshakeDone || reconnectingNow || exhaustedPaused || isDocumentHidden()) return;
    if (Date.now() - lastHostMsgAt > 25000) {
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
          reconnectAttempt = 0;
          scheduleReconnectOrFail("Reconectando canal de juego...", true);
        }
        return;
      }
      const sent = safeSend(conn, { type: "ACTION", cid: clientInstanceId, seq, action });
      if (!sent) {
        reconnectAttempt = 0;
        scheduleReconnectOrFail("Reconectando canal de juego...", true);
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
    retryNow() {
      if (destroyed) return;
      pausedForBackground = false;
      exhaustedPaused = false;
      reconnectAttempt = 0;
      reconnectingNow = false;
      scheduleReconnectOrFail("Reintentando conexión...", true);
    },
    destroy() {
      destroyed = true;
      pendingActions.length = 0;
      clearTimers();
      if (watchdogId) { clearInterval(watchdogId); watchdogId = null; }
      removeLifecycleListeners();
      tearDownCurrentPeer();
    }
  };
}
