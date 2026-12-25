import { COUNTRIES, COUNTRY_NAMES } from "./map-data.js";

// 10 objetivos territoriales oficiales + hasta 5 objetivos de destrucción = 15 objetivos oficiales del TEG
export const OCCUPY_OBJECTIVES = [
  { id: "o1", minPlayers: 2, text: "Ocupar África, 5 países de América del Norte y 4 de Europa.", req: { "África": "all", "América del Norte": 5, "Europa": 4 } },
  { id: "o2", minPlayers: 2, text: "Ocupar América del Sur, 7 países de Europa y 3 de Asia.", req: { "América del Sur": "all", "Europa": 7, "Asia": 3 } },
  { id: "o3", minPlayers: 2, text: "Ocupar Asia y 2 países de América del Sur.", req: { "Asia": "all", "América del Sur": 2 } },
  { id: "o4", minPlayers: 2, text: "Ocupar Europa, 4 países de Asia y 2 de América del Sur.", req: { "Europa": "all", "Asia": 4, "América del Sur": 2 } },
  { id: "o5", minPlayers: 2, text: "Ocupar América del Norte, 2 países de Oceanía y 4 de Asia.", req: { "América del Norte": "all", "Oceanía": 2, "Asia": 4 } },
  { id: "o6", minPlayers: 3, text: "Ocupar 2 países de Oceanía, 2 de África, 2 de América del Sur, 3 de Europa, 4 de América del Norte y 3 de Asia.", req: { "Oceanía": 2, "África": 2, "América del Sur": 2, "Europa": 3, "América del Norte": 4, "Asia": 3 } },
  { id: "o7", minPlayers: 2, text: "Ocupar Oceanía, América del Norte y 2 países de Europa.", req: { "Oceanía": "all", "América del Norte": "all", "Europa": 2 } },
  { id: "o8", minPlayers: 2, text: "Ocupar América del Sur, África y 4 países de Asia.", req: { "América del Sur": "all", "África": "all", "Asia": 4 } },
  { id: "o9", minPlayers: 2, text: "Ocupar Oceanía, África y 5 países de América del Norte.", req: { "Oceanía": "all", "África": "all", "América del Norte": 5 } },
  { id: "o10", minPlayers: 2, text: "Ocupar América del Sur, Oceanía y 6 países de Asia.", req: { "América del Sur": "all", "Oceanía": "all", "Asia": 6 } }
];

export const TOTAL_OFFICIAL_OBJECTIVES = 15;

export function continentCount(st, playerId, cont) {
  let n = 0;
  for (const name of COUNTRY_NAMES) {
    if (COUNTRIES[name].continent === cont && st.map[name].owner === playerId) n++;
  }
  return n;
}

export function continentTotal(cont) {
  let n = 0;
  for (const name of COUNTRY_NAMES) {
    if (COUNTRIES[name].continent === cont) n++;
  }
  return n;
}

export function objectiveProgress(st, player) {
  if (!player || !player.objective) return [];
  const obj = player.objective;
  if (obj.type === "occupy") {
    return Object.entries(obj.req).map(([cont, reqVal]) => ({
      cont,
      have: continentCount(st, player.id, cont),
      need: reqVal === "all" ? continentTotal(cont) : reqVal
    }));
  }
  if (obj.type === "destroy") {
    return [{ label: "Ejército objetivo eliminado", done: Boolean(obj.done) }];
  }
  return [];
}

export function isObjectiveMet(st, player) {
  if (!player || !player.objective) return false;
  if (player.objective.type === "occupy") {
    return objectiveProgress(st, player).every((r) => r.have >= r.need);
  }
  if (player.objective.type === "destroy") {
    return player.objective.done === true;
  }
  return false;
}

export function objectiveText(st, player) {
  if (!player || !player.objective) return "";
  const obj = player.objective;
  if (obj.type === "occupy") return obj.text;
  if (obj.type === "destroy") {
    const target = st.players.find((pl) => pl.id === obj.targetId);
    if (!target) return "Destruir al ejército objetivo.";
    return `Destruir al ejército ${target.color.name} (${target.name}).`;
  }
  return "";
}

// Balanceo automático según cantidad de jugadores (2 a 6):
// - En 2 jugadores: solo objetivos de ocupación balanceados (sin destrucción ni o6 que se cumple fácil al inicio).
// - En 3 a 6 jugadores: los 10 objetivos territoriales + objetivos de destrucción (hasta 5) para rivales activos.
export function dealObjectives(players, shuffleFn, rng = Math.random) {
  const count = players.length;
  const pool = OCCUPY_OBJECTIVES
    .filter((o) => count >= (o.minPlayers || 2))
    .map((o) => ({
      type: "occupy",
      id: o.id,
      text: o.text,
      req: { ...o.req }
    }));

  if (count >= 3) {
    const destroyTargets = shuffleFn(players.slice(), rng).slice(0, Math.min(5, count));
    for (const p of destroyTargets) {
      pool.push({ type: "destroy", targetId: p.id, done: false });
    }
  }

  const shuffled = shuffleFn(pool, rng);
  return players.map((p) => {
    const idx = shuffled.findIndex((o) => !(o.type === "destroy" && o.targetId === p.id));
    return shuffled.splice(idx >= 0 ? idx : 0, 1)[0];
  });
}
