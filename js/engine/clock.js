export const CLOCK_MODES = {
  none: "Sin límite",
  turn: "Por turno",
  chess: "Tipo Ajedrez"
};

export function normalizeClockConfig(cfg = {}) {
  const mode = (cfg.mode === "turn" || cfg.mode === "chess") ? cfg.mode : "none";
  const perTurnSec = Math.max(15, Math.min(300, Number(cfg.perTurnSec) || 90));
  const initialSec = Math.max(60, Math.min(3600, Number(cfg.initialSec) || 600));
  return { mode, perTurnSec, initialSec };
}

export function createClockState(players, cfg = {}) {
  const norm = normalizeClockConfig(cfg);
  const remainingByPlayer = {};
  for (const pl of players) {
    remainingByPlayer[pl.id] = norm.initialSec * 1000;
  }
  return {
    mode: norm.mode,
    perTurnSec: norm.perTurnSec,
    initialSec: norm.initialSec,
    turnRemainingMs: norm.perTurnSec * 1000,
    remainingByPlayer
  };
}

export function ensureClockCompatibility(st) {
  if (!st) return;
  if (!st.clock || typeof st.clock !== "object") {
    st.clock = createClockState(st.players || [], { mode: "none" });
  } else {
    const norm = normalizeClockConfig(st.clock);
    st.clock.mode = norm.mode;
    st.clock.perTurnSec = norm.perTurnSec;
    st.clock.initialSec = norm.initialSec;
    if (typeof st.clock.turnRemainingMs !== "number") {
      st.clock.turnRemainingMs = norm.perTurnSec * 1000;
    }
    if (!st.clock.remainingByPlayer || typeof st.clock.remainingByPlayer !== "object") {
      st.clock.remainingByPlayer = {};
    }
    for (const pl of (st.players || [])) {
      if (typeof st.clock.remainingByPlayer[pl.id] !== "number") {
        st.clock.remainingByPlayer[pl.id] = norm.initialSec * 1000;
      }
    }
  }
  if (typeof st.paused !== "boolean") st.paused = false;
  if (typeof st.pausedBy === "undefined") st.pausedBy = null;
}

export function resetTurnClock(clock, activePlayerId) {
  if (!clock || clock.mode === "none") return;
  if (clock.mode === "turn") {
    clock.turnRemainingMs = clock.perTurnSec * 1000;
  } else if (clock.mode === "chess") {
    const bank = clock.remainingByPlayer?.[activePlayerId] ?? 0;
    // Si la bolsa de ajedrez llegó a 0, dar 15s de cortesía por turno para no trabar la mesa
    clock.turnRemainingMs = bank > 0 ? bank : 15000;
  }
}

export function getActiveRemainingMs(clock, activePlayerId) {
  if (!clock || clock.mode === "none") return null;
  if (clock.mode === "turn") return Math.max(0, clock.turnRemainingMs);
  const bank = clock.remainingByPlayer?.[activePlayerId];
  if (typeof bank === "number" && bank > 0) return Math.max(0, bank);
  return Math.max(0, clock.turnRemainingMs);
}

export function tickClock(clock, activePlayerId, deltaMs) {
  if (!clock || clock.mode === "none" || deltaMs <= 0) {
    return { expired: false, remainingMs: null };
  }
  if (clock.mode === "turn") {
    clock.turnRemainingMs = Math.max(0, clock.turnRemainingMs - deltaMs);
    return { expired: clock.turnRemainingMs <= 0, remainingMs: clock.turnRemainingMs };
  }
  // Modo ajedrez
  const currentBank = clock.remainingByPlayer[activePlayerId] ?? 0;
  if (currentBank > 0) {
    const nextBank = Math.max(0, currentBank - deltaMs);
    clock.remainingByPlayer[activePlayerId] = nextBank;
    clock.turnRemainingMs = nextBank;
    return { expired: nextBank <= 0, remainingMs: nextBank };
  }
  // Cortesía de 15s cuando ya se agotó su bolsa
  clock.turnRemainingMs = Math.max(0, clock.turnRemainingMs - deltaMs);
  return { expired: clock.turnRemainingMs <= 0, remainingMs: clock.turnRemainingMs };
}

export function formatClockMs(ms) {
  if (ms === null || typeof ms !== "number" || !Number.isFinite(ms)) return "∞";
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function describeClockConfig(cfg = {}) {
  const norm = normalizeClockConfig(cfg);
  if (norm.mode === "none") return "Sin límite";
  if (norm.mode === "turn") return `Por turno (${norm.perTurnSec}s)`;
  const mins = Math.round(norm.initialSec / 60);
  return `Ajedrez (${mins} min)`;
}
