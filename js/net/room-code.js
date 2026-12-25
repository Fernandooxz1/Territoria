const WORDS = [
  "AGUILA", "CONDOR", "BUNKER", "ESCUDO", "TROPA", "CANON",
  "GLOBO", "BARCO", "NORTE", "ACERO", "TORRE", "MAPA",
  "DADO", "FRENTE", "PACTO", "TIGRE", "HALCON", "BRAVO",
  "DELTA", "SIERRA", "TANGO", "ALFA", "ROCA", "FORTIN",
  "LANZA", "SABLE", "FLOTA", "CUMBRE", "VALLE", "PUERTO",
  "CAMPO", "GUARDIA", "LEGION", "ORDEN", "SELLO", "CORONA"
];

export function generateRoomCode(rng = Math.random) {
  const word = WORDS[Math.floor(rng() * WORDS.length)];
  const num = Math.floor(rng() * 90) + 10; // 10..99
  return `${word}${num}`;
}

export function normalizeRoomCode(raw) {
  return String(raw || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 14);
}

export function roomCodeToPeerId(code) {
  return `territoria-room-${normalizeRoomCode(code)}`;
}

export function buildInviteUrl(code) {
  const clean = normalizeRoomCode(code);
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("room", clean);
  return url.toString();
}
