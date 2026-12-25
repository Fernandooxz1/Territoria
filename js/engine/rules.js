import { CONTINENTS, COUNTRIES, COUNTRY_NAMES } from "../data/map-data.js";
import { CARD_ICONS, CARD_SYMBOLS, cardSymbol } from "../data/cards.js";
import { isObjectiveMet } from "../data/objectives.js";

export const CARD_TYPES = CARD_SYMBOLS;
export { CARD_ICONS };

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function ownedCountries(st, playerId) {
  return COUNTRY_NAMES.filter((n) => st.map[n].owner === playerId);
}

export function totalArmies(st, playerId) {
  let sum = 0;
  for (const n of COUNTRY_NAMES) {
    if (st.map[n].owner === playerId) sum += st.map[n].armies;
  }
  return sum;
}

export function continentBonusesFor(st, playerId) {
  const won = [];
  let total = 0;
  for (const [contName, info] of Object.entries(CONTINENTS)) {
    const members = COUNTRY_NAMES.filter((n) => COUNTRIES[n].continent === contName);
    if (members.every((n) => st.map[n].owner === playerId)) {
      total += info.bonus;
      won.push({ name: contName, bonus: info.bonus });
    }
  }
  return { total, won };
}

export function reinforcementsFor(st, playerId) {
  const count = ownedCountries(st, playerId).length;
  const base = Math.max(3, Math.floor(count / 2));
  const { total: contBonus, won } = continentBonusesFor(st, playerId);
  return { base, contBonus, won, total: base + contBonus };
}

export function tradeValueForCount(tradesDone) {
  if (tradesDone === 0) return 4;
  if (tradesDone === 1) return 7;
  if (tradesDone === 2) return 10;
  return 10 + (tradesDone - 2) * 5;
}

export function findTradeTrio(cards) {
  if (!cards || cards.length < 3) return null;

  const byType = { "Globo": [], "Cañón": [], "Barco": [], "Comodín": [] };
  cards.forEach((c, idx) => {
    const sym = cardSymbol(c);
    if (byType[sym]) byType[sym].push(idx);
  });

  // 1) 3 iguales sin comodín
  for (const t of CARD_TYPES) {
    if (byType[t].length >= 3) return byType[t].slice(0, 3);
  }
  // 2) 3 distintas sin comodín
  if (byType["Globo"].length >= 1 && byType["Cañón"].length >= 1 && byType["Barco"].length >= 1) {
    return [byType["Globo"][0], byType["Cañón"][0], byType["Barco"][0]];
  }
  // 3) Usando comodines (menor cantidad posible)
  const wilds = byType["Comodín"];
  if (wilds.length === 0) return null;

  for (const t of CARD_TYPES) {
    if (byType[t].length >= 2) return [byType[t][0], byType[t][1], wilds[0]];
  }
  const presentTypes = CARD_TYPES.filter((t) => byType[t].length >= 1);
  if (presentTypes.length >= 2) {
    return [byType[presentTypes[0]][0], byType[presentTypes[1]][0], wilds[0]];
  }
  if (presentTypes.length === 1 && wilds.length >= 2) {
    return [byType[presentTypes[0]][0], wilds[0], wilds[1]];
  }
  if (wilds.length >= 3) {
    return wilds.slice(0, 3);
  }
  return null;
}

// Opciones de canje disponibles: 3 iguales (Globo / Cañón / Barco) o 3 distintas (Mixto), con Comodín como relleno
export function tradeOptions(cards) {
  const opts = [];
  if (!cards || cards.length < 3) return opts;
  const by = { "Globo": [], "Cañón": [], "Barco": [], "Comodín": [] };
  cards.forEach((c, idx) => {
    const sym = cardSymbol(c);
    if (by[sym]) by[sym].push(idx);
  });
  const wilds = by["Comodín"];
  for (const t of CARD_TYPES) {
    const have = by[t];
    if (have.length >= 1 && have.length + wilds.length >= 3) {
      const real = have.slice(0, 3);
      opts.push({ kind: t, idxs: [...real, ...wilds.slice(0, 3 - real.length)] });
    }
  }
  const present = CARD_TYPES.filter((t) => by[t].length > 0);
  if (present.length === 3) {
    opts.push({ kind: "Mixto", idxs: present.map((t) => by[t][0]) });
  } else if (present.length === 2 && wilds.length >= 1) {
    opts.push({ kind: "Mixto", idxs: [...present.map((t) => by[t][0]), wilds[0]] });
  }
  if (opts.length === 0 && wilds.length >= 3) {
    opts.push({ kind: "Mixto", idxs: wilds.slice(0, 3) });
  }
  return opts;
}

export function canTrade(cards) {
  return tradeOptions(cards).length > 0;
}

// ==================== REGLAS TÁCTICAS ====================
export const MAX_PORTS_PER_PLAYER = 2;
export const AIRLIFT_MAX_TROOPS = 5;
export const MIXED_TRADE_BONUS = 2;

export function countPlayerPorts(st, playerId) {
  if (!st || !st.map) return 0;
  let n = 0;
  for (const name of COUNTRY_NAMES) {
    if (st.map[name]?.owner === playerId && st.map[name]?.port) n++;
  }
  return n;
}

// Cerco: ningún país limítrofe es del mismo dueño (arranca recién al terminar la preparación inicial)
export function isEncircled(st, name) {
  if (!st || !st.map || st.phase === "setup1" || st.phase === "setup2") return false;
  const node = st.map[name];
  if (!node) return false;
  const nbs = COUNTRIES[name].neighbors;
  return nbs.length > 0 && nbs.every((nb) => st.map[nb]?.owner !== node.owner);
}

export function canReceiveReinforcements(st, name) {
  if (!isEncircled(st, name)) return true;
  if (st.tactical?.air) return true;
  const pid = st.map[name].owner;
  return COUNTRY_NAMES.filter((n) => st.map[n].owner === pid).every((n) => isEncircled(st, n));
}

// Modificadores de un ataque from -> to (Cañonero, Fuerte, Pinza, Cerco)
export function battleModifiers(st, from, to) {
  const att = st.map[from];
  const def = st.map[to];
  const cannon = st.tactical?.cannon === from;
  const fort = Boolean(def.fort);
  let flankers = 0;
  for (const nb of COUNTRIES[to].neighbors) {
    const n = st.map[nb];
    if (n && n.owner === att.owner && (Number(n.armies) || 0) >= 2) flankers++;
  }
  const pinza = flankers >= 2;
  const attEncircled = isEncircled(st, from);
  const defEncircled = isEncircled(st, to);
  return {
    attExtra: cannon,
    defExtra: fort && !cannon,
    attPlus: pinza,
    attMinus: attEncircled,
    defMinus: defEncircled,
    cannon,
    fort,
    fortActive: fort && !cannon,
    fortAnnulled: fort && cannon,
    pinza,
    attEncircled,
    defEncircled
  };
}

export function rollDie(rng = Math.random) {
  return Math.floor(rng() * 6) + 1;
}

function adjustHighest(dice, delta) {
  if (!delta || dice.length === 0) return dice;
  const d = dice.slice();
  d[0] = Math.max(1, Math.min(6, d[0] + delta));
  return d.sort((a, b) => b - a);
}

// opts: attExtra (+1 dado atq, se queda con los mejores), defExtra (+1 dado def), attPlus (+1 al mayor atq),
// attMinus (-1 al mayor atq), defMinus (-1 al mayor def)
export function rollBattle(attArmies, defArmies, rng = Math.random, opts = {}) {
  const attCount = Math.min(3, attArmies - 1);
  const defCount = Math.min(3, defArmies);
  if (attCount <= 0 || defCount <= 0) {
    return { attDice: [], defDice: [], attLosses: 0, defLosses: 0, pairs: [] };
  }
  const roll = (n, extra, keep) => Array.from({ length: n + (extra ? 1 : 0) }, () => rollDie(rng))
    .sort((a, b) => b - a)
    .slice(0, keep);
  let attDice = roll(attCount, opts.attExtra, attCount);
  let defDice = roll(defCount, opts.defExtra, defCount);
  attDice = adjustHighest(attDice, (opts.attPlus ? 1 : 0) - (opts.attMinus ? 1 : 0));
  defDice = adjustHighest(defDice, opts.defMinus ? -1 : 0);
  const comps = Math.min(attDice.length, defDice.length);
  let attLosses = 0;
  let defLosses = 0;
  const pairs = [];
  for (let i = 0; i < comps; i++) {
    if (attDice[i] > defDice[i]) {
      defLosses++;
      pairs.push("att");
    } else {
      attLosses++;
      pairs.push("def");
    }
  }
  return { attDice, defDice, attLosses, defLosses, pairs };
}

export function checkWin(st) {
  const alive = st.players.filter((p) => !p.eliminated && ownedCountries(st, p.id).length > 0);
  if (alive.length === 1) return { player: alive[0], reason: "last" };
  if (st.secretObjectives) {
    for (const p of alive) {
      if (isObjectiveMet(st, p)) return { player: p, reason: "secret" };
    }
  }
  for (const p of alive) {
    if (ownedCountries(st, p.id).length >= st.winTarget) return { player: p, reason: "common" };
  }
  return null;
}
