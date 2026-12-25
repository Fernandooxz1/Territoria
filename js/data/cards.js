import { COUNTRY_NAMES } from "./map-data.js";

export const CARD_SYMBOLS = ["Globo", "Cañón", "Barco"];

export const CARD_ICONS = {
  "Globo": "🎈",
  "Cañón": "💣",
  "Barco": "⛵",
  "Comodín": "🃏",
  "Oculta": "🂠"
};

// Mazo oficial de 50 cartas de país (17 Globo, 17 Cañón, 16 Barco) + 2 Comodines
export const MASTER_DECK = [
  ...COUNTRY_NAMES.map((country, idx) => ({
    id: `c-${idx + 1}`,
    country,
    symbol: CARD_SYMBOLS[idx % CARD_SYMBOLS.length]
  })),
  { id: "w-1", country: null, symbol: "Comodín" },
  { id: "w-2", country: null, symbol: "Comodín" }
];

export function createShuffledDeck(shuffleFn, rng = Math.random) {
  return shuffleFn(
    MASTER_DECK.map((c) => ({ ...c, bonusClaimed: false })),
    rng
  );
}

export function cardSymbol(card) {
  if (!card) return "";
  return typeof card === "string" ? card : card.symbol;
}

export function normalizeCard(card, fallbackIdx = 0) {
  if (card && typeof card === "object" && card.symbol) {
    return {
      id: card.id || `norm-${fallbackIdx}`,
      country: card.country || null,
      symbol: card.symbol,
      bonusClaimed: Boolean(card.bonusClaimed)
    };
  }
  const sym = typeof card === "string" ? card : "Globo";
  return {
    id: `legacy-${fallbackIdx}-${sym}`,
    country: null,
    symbol: sym,
    bonusClaimed: false
  };
}

export function drawCardFromDeck(st, shuffleFn, rng = Math.random) {
  if (!Array.isArray(st.deck)) st.deck = createShuffledDeck(shuffleFn, rng);
  if (!Array.isArray(st.discard)) st.discard = [];
  if (st.deck.length === 0 && st.discard.length > 0) {
    st.deck = shuffleFn(
      st.discard.map((c) => ({ ...c, bonusClaimed: false })),
      rng
    );
    st.discard = [];
  }
  if (st.deck.length === 0) {
    // Fallback extremo si las 52 cartas estuvieran en manos de jugadores
    const sym = CARD_SYMBOLS[Math.floor(rng() * CARD_SYMBOLS.length)];
    return { id: `extra-${Date.now()}`, country: null, symbol: sym, bonusClaimed: false };
  }
  return st.deck.pop();
}
