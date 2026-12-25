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

export function canTrade(cards) {
  return findTradeTrio(cards) !== null;
}

export function rollDie(rng = Math.random) {
  return Math.floor(rng() * 6) + 1;
}

export function rollBattle(attArmies, defArmies, rng = Math.random, opts = {}) {
  const attCount = Math.min(3, attArmies - 1);
  const defCount = Math.min(3, defArmies);
  if (attCount <= 0 || defCount <= 0) {
    return { attDice: [], defDice: [], attLosses: 0, defLosses: 0, pairs: [] };
  }
  const attDice = Array.from({ length: attCount }, () => rollDie(rng)).sort((a, b) => b - a);
  const defDice = Array.from({ length: defCount }, () => rollDie(rng)).sort((a, b) => b - a);
  const defBonus = Math.max(0, Number(opts?.defBonus) || 0);
  if (defBonus > 0 && defDice.length > 0) {
    defDice[0] = Math.min(6, defDice[0] + defBonus);
  }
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
  return { attDice, defDice, attLosses, defLosses, pairs, defBonus };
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
