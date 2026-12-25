import { ownedCountries } from "../engine/rules.js";
import { ensureStateCompatibility } from "../engine/state.js";
import { EMBLEMS, getEmblem } from "../data/emblems.js";

const PROFILE_KEY = "territoria_profile";
const SLOTS_KEY = "territoria_slots";
const LEGACY_SAVE_KEY = "teg_save";
const MUTE_KEY = "teg_muted";
const TOKEN_KEY = "territoria_player_token";
const BACKUP_KEY = "territoria_client_backup";
const LAST_ROOM_KEY = "territoria_last_room";
const SETTINGS_KEY = "territoria_settings";

const DEFAULT_SETTINGS = {
  liteMode: false,
  musicEnabled: false,
  musicVolume: 0.4,
  ambientEnabled: false,
  ambientVolume: 0.55,
  sfxVolume: 0.85
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      liteMode: Boolean(parsed.liteMode),
      musicEnabled: Boolean(parsed.musicEnabled),
      musicVolume: typeof parsed.musicVolume === "number" ? Math.max(0, Math.min(1, parsed.musicVolume)) : DEFAULT_SETTINGS.musicVolume,
      ambientEnabled: Boolean(parsed.ambientEnabled),
      ambientVolume: typeof parsed.ambientVolume === "number" ? Math.max(0, Math.min(1, parsed.ambientVolume)) : DEFAULT_SETTINGS.ambientVolume,
      sfxVolume: typeof parsed.sfxVolume === "number" ? Math.max(0, Math.min(1, parsed.sfxVolume)) : DEFAULT_SETTINGS.sfxVolume
    };
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial) {
  const next = { ...loadSettings(), ...partial };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch (_) {}
  return next;
}

export function getOrCreatePlayerToken() {
  try {
    let tok = localStorage.getItem(TOKEN_KEY);
    if (!tok) {
      tok = (typeof crypto !== "undefined" && crypto.randomUUID)
        ? crypto.randomUUID()
        : `tok-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(TOKEN_KEY, tok);
    }
    return tok;
  } catch (_) {
    return `tok-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

const DEFAULT_PROFILE = {
  nickname: "Comandante",
  colorIdx: 0,
  emblemId: EMBLEMS[0].id
};

export function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw);
    return {
      nickname: (parsed.nickname || DEFAULT_PROFILE.nickname).slice(0, 18),
      colorIdx: typeof parsed.colorIdx === "number" ? Math.max(0, Math.min(5, parsed.colorIdx)) : 0,
      emblemId: getEmblem(parsed.emblemId).id
    };
  } catch (_) {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({
      nickname: (profile.nickname || DEFAULT_PROFILE.nickname).trim().slice(0, 18) || DEFAULT_PROFILE.nickname,
      colorIdx: profile.colorIdx ?? 0,
      emblemId: profile.emblemId || DEFAULT_PROFILE.emblemId
    }));
  } catch (_) {}
}

export function loadMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch (_) {
    return false;
  }
}

export function saveMuted(muted) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch (_) {}
}

function buildSlotSummary(st) {
  const active = st.players[st.currentIdx];
  return {
    phase: st.phase,
    activeName: active ? active.name : "",
    players: st.players.map((p) => ({
      name: p.name,
      colorHex: p.color.hex,
      emblemId: p.emblemId,
      countries: ownedCountries(st, p.id).length
    }))
  };
}

export function loadSlots() {
  try {
    const raw = localStorage.getItem(SLOTS_KEY);
    if (!raw) return [null, null, null];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [null, null, null];
    return [0, 1, 2].map((i) => {
      const slot = parsed[i];
      if (!slot || !slot.state) return null;
      slot.state = ensureStateCompatibility(slot.state);
      if (!slot.state) return null;
      return slot;
    });
  } catch (_) {
    return [null, null, null];
  }
}

function writeSlots(slots) {
  try {
    localStorage.setItem(SLOTS_KEY, JSON.stringify(slots));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.name || "StorageError" };
  }
}

export function saveToSlot(slotIdx, state, customName = null, opts = {}) {
  if (slotIdx < 0 || slotIdx > 2 || !state) return { ok: false, error: "InvalidSlot" };
  const slots = loadSlots();
  const prev = slots[slotIdx];
  const fallbackName = prev?.name || `Partida ${slotIdx + 1}`;
  const cleanName = (customName !== null ? customName : fallbackName).trim().slice(0, 28) || `Partida ${slotIdx + 1}`;
  const mode = opts.mode || (state.online ? "online" : "local");
  slots[slotIdx] = {
    name: cleanName,
    savedAt: Date.now(),
    mode,
    state: JSON.parse(JSON.stringify(state)),
    summary: buildSlotSummary(state)
  };
  const res = writeSlots(slots);
  return res.ok ? { ok: true, slot: slots[slotIdx] } : { ok: false, error: res.error };
}

export function saveClientBackup(roomCode, mySeatId, state) {
  try {
    if (!state) return;
    localStorage.setItem(BACKUP_KEY, JSON.stringify({
      roomCode,
      mySeatId,
      savedAt: Date.now(),
      state
    }));
  } catch (_) {}
}

export function loadClientBackup() {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

const SESSION_TTL_MS = 3 * 60 * 60 * 1000; // 3 horas

export function rememberActiveRoom(roomCode, autoRejoin = true) {
  try {
    if (!roomCode) return;
    const payload = JSON.stringify({
      code: roomCode,
      autoRejoin: Boolean(autoRejoin),
      savedAt: Date.now()
    });
    localStorage.setItem(LAST_ROOM_KEY, payload);
    sessionStorage.setItem(LAST_ROOM_KEY, roomCode);
  } catch (_) {}
}

export function getRememberedSession() {
  try {
    const raw = localStorage.getItem(LAST_ROOM_KEY);
    if (raw && raw.startsWith("{")) {
      const parsed = JSON.parse(raw);
      if (parsed?.code && Date.now() - (parsed.savedAt || 0) < SESSION_TTL_MS) {
        return { code: String(parsed.code), autoRejoin: Boolean(parsed.autoRejoin) };
      }
      localStorage.removeItem(LAST_ROOM_KEY);
      return null;
    }
    const legacy = sessionStorage.getItem(LAST_ROOM_KEY) || raw || "";
    return legacy ? { code: legacy, autoRejoin: false } : null;
  } catch (_) {
    return null;
  }
}

export function getRememberedRoom() {
  return getRememberedSession()?.code || "";
}

export function clearRememberedRoom() {
  try {
    localStorage.removeItem(LAST_ROOM_KEY);
    sessionStorage.removeItem(LAST_ROOM_KEY);
  } catch (_) {}
}

export function renameSlot(slotIdx, newName) {
  if (slotIdx < 0 || slotIdx > 2) return;
  const slots = loadSlots();
  if (!slots[slotIdx]) return;
  const clean = (newName || "").trim().slice(0, 28);
  if (!clean) return;
  slots[slotIdx].name = clean;
  writeSlots(slots);
}

export function deleteSlot(slotIdx) {
  if (slotIdx < 0 || slotIdx > 2) return;
  const slots = loadSlots();
  slots[slotIdx] = null;
  writeSlots(slots);
}

export function findFirstFreeSlot() {
  const slots = loadSlots();
  const idx = slots.findIndex((s) => s === null);
  return idx >= 0 ? idx : 0;
}

export function migrateLegacySaveIfNeeded() {
  try {
    const rawLegacy = localStorage.getItem(LEGACY_SAVE_KEY);
    if (!rawLegacy) return;
    const slots = loadSlots();
    if (slots.some((s) => s !== null)) return;
    const parsed = ensureStateCompatibility(JSON.parse(rawLegacy));
    if (!parsed || parsed.winnerId !== null) return;
    saveToSlot(0, parsed, "Partida anterior");
    localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch (_) {}
}
