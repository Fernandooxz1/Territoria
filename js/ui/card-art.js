import { COUNTRY_NAMES } from "../data/map-data.js";
import { emblemSvgHtml } from "../data/emblems.js";
import { spawnCountryFlash } from "./map-renderer.js";

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
  ));
}

// Ilustraciones SVG estilo grabado naval/pergamino para las 4 cartas del TEG
const CARD_ART_INNER = {
  "Cañón": `
    <g stroke="#2a1b10" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <line x1="12" y1="54" x2="68" y2="54" stroke-width="1.6" stroke-dasharray="3 2" opacity="0.65"/>
      <path d="M18 33 L58 22 L60 30 L21 40 Z" fill="#433223" stroke-width="2"/>
      <ellipse cx="59" cy="26" rx="2.4" ry="4.2" transform="rotate(-15 59 26)" fill="#1c130c" stroke-width="1.4"/>
      <circle cx="17" cy="36.5" r="3.4" fill="#c59540" stroke-width="1.6"/>
      <path d="M22 40 L48 40 L52 50 L18 50 Z" fill="#8b5a2b" stroke-width="1.8"/>
      <circle cx="38" cy="46" r="10" fill="#efe3c6" stroke-width="2.2"/>
      <circle cx="38" cy="46" r="3.2" fill="#c59540" stroke-width="1.6"/>
      <line x1="38" y1="36" x2="38" y2="56" stroke-width="1.4"/>
      <line x1="28" y1="46" x2="48" y2="46" stroke-width="1.4"/>
      <line x1="31" y1="39" x2="45" y2="53" stroke-width="1.2"/>
      <line x1="45" y1="39" x2="31" y2="53" stroke-width="1.2"/>
      <circle cx="57" cy="51" r="3.2" fill="#2a1b10"/>
      <circle cx="63" cy="51" r="3.2" fill="#2a1b10"/>
      <circle cx="60" cy="46" r="3.1" fill="#2a1b10"/>
    </g>
  `,
  "Globo": `
    <g stroke="#2a1b10" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <path d="M40 10 C25 10 18 22 21 34 C23 41 31 46 34 50 L46 50 C49 46 57 41 59 34 C62 22 55 10 40 10 Z" fill="#b84232" stroke-width="2"/>
      <path d="M40 10 C32 14 29 24 31 35 C32 41 35 46 36.5 50 L43.5 50 C45 46 48 41 49 35 C51 24 48 14 40 10 Z" fill="#e5bf70" stroke-width="1.5"/>
      <path d="M22 29 Q40 34 58 29" stroke-width="1.4" opacity="0.8"/>
      <line x1="40" y1="10" x2="40" y2="50" stroke-width="1.3"/>
      <line x1="35" y1="50" x2="36" y2="56" stroke-width="1.4"/>
      <line x1="45" y1="50" x2="44" y2="56" stroke-width="1.4"/>
      <rect x="34" y="56" width="12" height="7" rx="1.5" fill="#8b5a2b" stroke-width="1.8"/>
      <path d="M13 21 Q17 18 21 21" stroke-width="1.3" opacity="0.55"/>
      <path d="M58 17 Q62 14 66 17" stroke-width="1.3" opacity="0.55"/>
    </g>
  `,
  "Barco": `
    <g stroke="#2a1b10" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <line x1="40" y1="12" x2="40" y2="43" stroke-width="2.2"/>
      <line x1="27" y1="18" x2="27" y2="43" stroke-width="1.8"/>
      <path d="M40 14 L57 32 L40 36 Z" fill="#f6ecd5" stroke-width="1.8"/>
      <path d="M27 20 L39 34 L27 37 Z" fill="#e5d3ae" stroke-width="1.6"/>
      <path d="M40 12 L48 15 L40 18 Z" fill="#8f2222" stroke-width="1.2"/>
      <path d="M15 41 L65 41 L57 52 L22 52 Z" fill="#3b5370" stroke-width="2"/>
      <line x1="19" y1="45.5" x2="61" y2="45.5" stroke="#e5bf70" stroke-width="1.6"/>
      <circle cx="30" cy="48.5" r="1.4" fill="#e5bf70"/>
      <circle cx="40" cy="48.5" r="1.4" fill="#e5bf70"/>
      <circle cx="50" cy="48.5" r="1.4" fill="#e5bf70"/>
      <path d="M10 56 Q18 52 26 56 T42 56 T58 56 T70 56" stroke="#24426b" stroke-width="2"/>
    </g>
  `,
  "Comodín": `
    <g stroke="#2a1b10" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <circle cx="40" cy="34" r="21" fill="#e5bf70" stroke-width="2"/>
      <circle cx="40" cy="34" r="16" fill="#efe3c6" stroke-width="1.3" stroke-dasharray="3 2"/>
      <path d="M40 15 L44.5 29.5 L59 34 L44.5 38.5 L40 53 L35.5 38.5 L21 34 L35.5 29.5 Z" fill="#8f2222" stroke-width="1.8"/>
      <path d="M28 22 L38 32 L40 34 L32 38 L28 46 L36 38 L52 46 L42 36 L52 22 L42 30 Z" fill="#c59540" opacity="0.5" stroke="none"/>
      <circle cx="40" cy="34" r="4.2" fill="#f6ecd5" stroke-width="1.6"/>
    </g>
  `
};

export function cardArtSvgHtml(symbol, size = 34) {
  const inner = CARD_ART_INNER[symbol] || CARD_ART_INNER["Comodín"];
  return `<svg class="card-art-svg" width="${size}" height="${Math.round(size * 0.85)}" viewBox="0 0 80 68" aria-hidden="true">${inner}</svg>`;
}

let drawDismissTimer = null;

export function hideCardDrawOverlay() {
  if (drawDismissTimer) {
    clearTimeout(drawDismissTimer);
    drawDismissTimer = null;
  }
  const ov = document.getElementById("card-draw-overlay");
  if (ov) ov.classList.add("hidden");
}

export function showCardDrawAnimation(card, ownerInfo = null) {
  if (!card) return;
  const ov = document.getElementById("card-draw-overlay");
  const ownerEl = document.getElementById("card-draw-owner");
  const deckEl = document.getElementById("card-draw-deck");
  const flipWrap = document.getElementById("card-draw-flip-wrap");
  const flipCard = document.getElementById("card-draw-flip-card");
  const frontEl = document.getElementById("card-draw-front");
  if (!ov || !deckEl || !flipWrap || !flipCard || !frontEl) return;

  if (drawDismissTimer) { clearTimeout(drawDismissTimer); drawDismissTimer = null; }

  if (ownerEl) {
    if (ownerInfo && ownerInfo.playerName) {
      ownerEl.innerHTML = `
        <span class="card-draw-owner-dot" style="background:${ownerInfo.colorHex || "var(--brass)"}">
          ${ownerInfo.emblemId ? emblemSvgHtml(ownerInfo.emblemId, 16) : ""}
        </span>
        <span>Carta para <strong>${escapeHtml(ownerInfo.playerName)}</strong></span>
      `;
      ownerEl.style.borderColor = ownerInfo.colorHex || "var(--brass)";
      ownerEl.classList.remove("hidden");
    } else {
      ownerEl.classList.add("hidden");
    }
  }

  const sym = typeof card === "string" ? card : card.symbol;
  const country = (card && typeof card === "object" && card.country) ? card.country : "Comodín";

  frontEl.innerHTML = `
    <div class="tarot-frame">
      <div class="tarot-country">${escapeHtml(country)}</div>
      <div class="tarot-art">${cardArtSvgHtml(sym, 118)}</div>
      <div class="tarot-symbol">${escapeHtml(sym)}</div>
    </div>
  `;

  deckEl.classList.remove("hidden");
  flipWrap.classList.add("hidden");
  flipCard.classList.remove("flipped");
  ov.classList.remove("hidden");

  // Fase 1: mazo mezclando (~620ms) -> Fase 2: giro 3D revelando la carta
  drawDismissTimer = setTimeout(() => {
    deckEl.classList.add("hidden");
    flipWrap.classList.remove("hidden");
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        flipCard.classList.add("flipped");
      });
    });
    drawDismissTimer = setTimeout(() => {
      hideCardDrawOverlay();
    }, 2600);
  }, 620);
}

let dealBannerTimer = null;

export function showInitialDealAnimation(state) {
  if (!state || !state.map) return;
  const banner = document.getElementById("deal-banner");
  if (dealBannerTimer) { clearTimeout(dealBannerTimer); dealBannerTimer = null; }

  if (banner) {
    banner.textContent = "Repartiendo territorios...";
    banner.classList.remove("hidden");
  }

  // Olas rápidas sobre el mapa sin bloquear la interacción
  const sample = COUNTRY_NAMES.filter((_, i) => i % 2 === 0);
  sample.forEach((cName, idx) => {
    setTimeout(() => {
      const node = state.map[cName];
      if (!node) return;
      const owner = state.players.find((p) => p.id === node.owner);
      spawnCountryFlash(cName, owner ? owner.color.hex : "#e5bf70", 260);
    }, idx * 24);
  });

  dealBannerTimer = setTimeout(() => {
    if (banner) {
      banner.textContent = state.secretObjectives ? "Objetivos entregados" : "Mesa lista";
      dealBannerTimer = setTimeout(() => {
        banner.classList.add("hidden");
        dealBannerTimer = null;
      }, 750);
    }
  }, 650);
}
