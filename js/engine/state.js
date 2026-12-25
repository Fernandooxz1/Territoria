import { COUNTRIES, COUNTRY_NAMES, PLAYER_COLORS } from "../data/map-data.js";
import { createShuffledDeck, normalizeCard } from "../data/cards.js";
import { EMBLEMS, getEmblem } from "../data/emblems.js";
import { dealObjectives } from "../data/objectives.js";
import { createClockState, ensureClockCompatibility } from "./clock.js";
import { reinforcementsFor, shuffle } from "./rules.js";

export function createEmptyStats(players) {
  const byPlayer = {};
  for (const pl of (players || [])) {
    byPlayer[pl.id] = {
      conquests: 0,
      armiesLost: 0,
      armiesKilled: 0,
      curWinStreak: 0,
      bestWinStreak: 0,
      curLoseStreak: 0,
      worstLoseStreak: 0
    };
  }
  return {
    byPlayer,
    countryChanges: {},
    countryDefLosses: {},
    bloodiestBattle: null
  };
}

export function createGameState(playerConfigs, winTarget, useSecret = true, opts = {}) {
  const {
    online = false,
    clock = null,
    fortifyMode = "free",
    continentBonusMode = "free",
    showOdds = true,
    fogOfWar = false
  } = opts;
  const normalized = playerConfigs.map((cfg, idx) => {
    const colorIdx = typeof cfg.colorIdx === "number" ? cfg.colorIdx : idx % PLAYER_COLORS.length;
    const emblemId = cfg.emblemId || EMBLEMS[idx % EMBLEMS.length].id;
    const id = typeof cfg.seatId === "number" ? cfg.seatId : idx;
    return {
      id,
      token: cfg.token || null,
      name: (cfg.name || "").trim() || `Jugador ${idx + 1}`,
      color: PLAYER_COLORS[colorIdx] || PLAYER_COLORS[idx % PLAYER_COLORS.length],
      emblemId,
      cards: [],
      tradesDone: 0,
      eliminated: false,
      objective: null
    };
  });

  const order = shuffle(normalized);
  if (useSecret) {
    const dealt = dealObjectives(order, shuffle);
    order.forEach((p, i) => { p.objective = dealt[i]; });
  }

  const map = {};
  const deckCountries = shuffle(COUNTRY_NAMES);
  deckCountries.forEach((cName, idx) => {
    const owner = order[idx % order.length].id;
    map[cName] = { owner, armies: 1, fort: false, port: false };
  });

  const target = Math.max(10, Math.min(50, Number(winTarget) || 30));
  const clockState = createClockState(order, clock || { mode: "none" });
  return {
    online: Boolean(online),
    players: order,
    map,
    winTarget: target,
    secretObjectives: Boolean(useSecret),
    showOdds: Boolean(showOdds),
    fogOfWar: Boolean(fogOfWar),
    fortifyMode: fortifyMode === "strict" ? "strict" : "free",
    continentBonusMode: continentBonusMode === "mandatory" ? "mandatory" : "free",
    deck: createShuffledDeck(shuffle),
    discard: [],
    tactical: { cannon: null, air: false, airCharges: 0 },
    stats: createEmptyStats(order),
    winReason: null,
    currentIdx: 0,
    phase: "setup1",
    setupStepCount: 0,
    pendingArmies: 5,
    continentPending: {},
    fortifyLocked: {},
    fortBuiltThisTurn: false,
    undoStack: [],
    selectedCountry: null,
    battle: null,
    lastRollSummary: null,
    pendingConquest: null,
    conqueredThisTurn: false,
    winnerId: null,
    showHandoff: !online,
    clock: clockState,
    paused: false,
    pausedBy: null,
    log: [`Inicio de partida · Meta: ${target} países${useSecret ? " · Objetivos secretos" : ""}.`]
  };
}

export function ensureStateCompatibility(st) {
  if (!st || !Array.isArray(st.players) || !st.map) return null;
  st.players.forEach((p, idx) => {
    p.emblemId = getEmblem(p.emblemId || EMBLEMS[idx % EMBLEMS.length].id).id;
    if (!Array.isArray(p.cards)) p.cards = [];
    else p.cards = p.cards.map((c, ci) => normalizeCard(c, ci));
    if (typeof p.tradesDone !== "number") p.tradesDone = 0;
    if (typeof p.eliminated !== "boolean") p.eliminated = false;
  });
  if (typeof st.online === "undefined") st.online = false;
  if (typeof st.secretObjectives === "undefined") st.secretObjectives = false;
  if (typeof st.showOdds !== "boolean") st.showOdds = true;
  if (typeof st.fogOfWar !== "boolean") st.fogOfWar = false;
  if (!st.stats || typeof st.stats !== "object") {
    st.stats = createEmptyStats(st.players);
  } else {
    if (!st.stats.byPlayer) st.stats.byPlayer = {};
    for (const pl of st.players) {
      if (!st.stats.byPlayer[pl.id]) {
        st.stats.byPlayer[pl.id] = {
          conquests: 0, armiesLost: 0, armiesKilled: 0,
          curWinStreak: 0, bestWinStreak: 0, curLoseStreak: 0, worstLoseStreak: 0
        };
      }
    }
    if (!st.stats.countryChanges) st.stats.countryChanges = {};
    if (!st.stats.countryDefLosses) st.stats.countryDefLosses = {};
  }
  if (st.fortifyMode !== "strict") st.fortifyMode = "free";
  if (st.continentBonusMode !== "mandatory") st.continentBonusMode = "free";
  if (!Array.isArray(st.deck)) st.deck = createShuffledDeck(shuffle);
  if (!Array.isArray(st.discard)) st.discard = [];
  if (!st.continentPending || typeof st.continentPending !== "object") st.continentPending = {};
  if (!st.fortifyLocked || typeof st.fortifyLocked !== "object") st.fortifyLocked = {};
  if (typeof st.fortBuiltThisTurn !== "boolean") st.fortBuiltThisTurn = false;
  for (const name of COUNTRY_NAMES) {
    if (st.map[name] && typeof st.map[name].fort !== "boolean") st.map[name].fort = false;
    if (st.map[name] && typeof st.map[name].port !== "boolean") st.map[name].port = false;
  }
  if (!st.tactical || typeof st.tactical !== "object") st.tactical = { cannon: null, air: false, airCharges: 0 };
  if (typeof st.tactical.airCharges !== "number") st.tactical.airCharges = 0;
  if (typeof st.winReason === "undefined") st.winReason = null;
  if (typeof st.lastRollSummary === "undefined") st.lastRollSummary = null;
  if (!Array.isArray(st.log)) st.log = [];
  if (!Array.isArray(st.undoStack)) st.undoStack = [];
  ensureClockCompatibility(st);
  return st;
}

export function visibleCountriesFor(st, viewerId) {
  const vis = new Set();
  if (!st || !st.map) return vis;
  if (!st.fogOfWar || st.winnerId !== null || viewerId === null || typeof viewerId === "undefined") {
    for (const c of COUNTRY_NAMES) vis.add(c);
    return vis;
  }
  for (const c of COUNTRY_NAMES) {
    if (st.map[c]?.owner === viewerId) {
      vis.add(c);
      for (const nb of (COUNTRIES[c]?.neighbors || [])) {
        vis.add(nb);
      }
    }
  }
  return vis;
}

export function isCountryVisibleTo(st, countryName, viewerId) {
  if (!st || !st.fogOfWar || st.winnerId !== null || viewerId === null || typeof viewerId === "undefined") return true;
  if (st.map[countryName]?.owner === viewerId) return true;
  for (const nb of (COUNTRIES[countryName]?.neighbors || [])) {
    if (st.map[nb]?.owner === viewerId) return true;
  }
  return false;
}

export function buildFilteredState(fullState, recipientId) {
  const clone = JSON.parse(JSON.stringify(fullState));
  if (clone.winnerId !== null) return clone;
  clone.deck = [];
  clone.discard = [];
  if (clone.fogOfWar) {
    const vis = visibleCountriesFor(fullState, recipientId);
    for (const c of COUNTRY_NAMES) {
      if (!vis.has(c) && clone.map[c]) {
        clone.map[c].armies = null;
        clone.map[c].fort = false;
        clone.map[c].port = false;
        if (clone.tactical?.cannon === c) clone.tactical.cannon = null;
      }
    }
  }
  clone.players = clone.players.map((pl) => {
    if (pl.id === recipientId) return pl;
    return {
      ...pl,
      token: null,
      objective: null,
      cards: pl.cards.map((_, idx) => ({ id: `hidden-${idx}`, country: null, symbol: "Oculta", bonusClaimed: false }))
    };
  });
  return clone;
}

export function currentPlayer(st) {
  return st.players[st.currentIdx];
}

export function addLog(st, msg) {
  st.log.unshift(msg);
  if (st.log.length > 20) st.log.length = 20;
}

export function nextAliveIdx(st, fromIdx) {
  const n = st.players.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (fromIdx + offset) % n;
    if (!st.players[idx].eliminated) return idx;
  }
  return fromIdx;
}

export function totalContinentPending(st) {
  if (!st || !st.continentPending) return 0;
  let sum = 0;
  for (const v of Object.values(st.continentPending)) sum += Math.max(0, Number(v) || 0);
  return sum;
}

export function totalPendingArmies(st) {
  if (!st) return 0;
  return (st.pendingArmies || 0) + totalContinentPending(st);
}

export function movableArmiesForFortify(st, country) {
  if (!st || !st.map[country]) return 0;
  const locked = st.fortifyMode === "strict" ? (st.fortifyLocked?.[country] || 0) : 0;
  return Math.max(0, st.map[country].armies - 1 - locked);
}

export const FORT_COST = 3;
export const MAX_FORTS_PER_PLAYER = 2;

export function countPlayerForts(st, playerId) {
  if (!st || !st.map) return 0;
  let n = 0;
  for (const name of COUNTRY_NAMES) {
    if (st.map[name]?.owner === playerId && st.map[name]?.fort) n++;
  }
  return n;
}

export function startReinforcePhaseForCurrent(st) {
  const p = currentPlayer(st);
  const reinf = reinforcementsFor(st, p.id);
  st.phase = "reinforce";
  st.continentPending = {};
  st.fortifyLocked = {};
  st.fortBuiltThisTurn = false;
  st.tactical = { cannon: null, air: false, airCharges: 0 };
  if (st.continentBonusMode === "mandatory" && reinf.won.length > 0) {
    st.pendingArmies = reinf.base;
    for (const w of reinf.won) {
      st.continentPending[w.name] = w.bonus;
    }
  } else {
    st.pendingArmies = reinf.total;
  }
  st.undoStack = [];
  st.selectedCountry = null;
  st.battle = null;
  st.pendingConquest = null;
  st.conqueredThisTurn = false;
  const bonusTxt = reinf.won.length
    ? ` (+${reinf.contBonus} por ${reinf.won.map((w) => w.name).join(", ")})`
    : "";
  addLog(st, `${p.name} incorpora ${reinf.total} ejércitos${bonusTxt}.`);
}
