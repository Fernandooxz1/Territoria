import { CONTINENTS, COUNTRIES, COUNTRY_NAMES, SEA_EDGES, WRAP_ROUTES } from "../data/map-data.js";
import { continentCount, continentTotal } from "../data/objectives.js";
import { emblemSvgHtml } from "../data/emblems.js";
import { currentPlayer, isCountryVisibleTo, movableArmiesForFortify } from "../engine/state.js";
import { isCoastal } from "../data/map-data.js";
import { isEncircled } from "../engine/rules.js";

const svgNS = "http://www.w3.org/2000/svg";
const xlinkNS = "http://www.w3.org/1999/xlink";

export const ICON_EXPAND_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
export const ICON_COLLAPSE_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;
let hoveredContinent = null;
const lastBounced = {};
let latestStateRef = null;
let latestViewerId = null;
let clickHandlerRef = null;
let rightClickHandlerRef = null;
let hoverHandlerRef = null;

// Referencias a capas estáticas y dinámicas (construidas una sola vez)
let scaffoldBuilt = false;
let countryPathEls = {};
let countryTitleEls = {};
let highlightGroupEl = null;
let tokensGroupEl = null;
let contPillsGroupEl = null;

export function svgEl(tag, attrs = {}, textContent = null) {
  const el = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
    if (k === "href" && tag === "image") {
      el.setAttributeNS(xlinkNS, "xlink:href", v);
    }
  }
  if (textContent !== null) el.textContent = textContent;
  return el;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
  ));
}

export function tokenTier(armies) {
  if (armies >= 10) return "fortress";
  if (armies >= 5) return "shield";
  return "round";
}

function buildOctagramPoints(cx, cy, outerR, innerR) {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 8) * i - Math.PI / 2;
    pts.push(`${(cx + Math.cos(angle) * r).toFixed(1)},${(cy + Math.sin(angle) * r).toFixed(1)}`);
  }
  return pts.join(" ");
}

export function triggerBounce(countryName) {
  lastBounced[countryName] = performance.now();
}

export function clearAimOverlay() {
  const aim = document.getElementById("aim-svg");
  if (aim) aim.innerHTML = "";
}

export function renderAimOverlay(aimState) {
  const aim = document.getElementById("aim-svg");
  if (!aim) return;
  aim.innerHTML = "";
  if (!aimState) return;

  const { from, to, colorHex = "#f5d78e", playerName = "", phase = "attack", isRemote = false } = aimState;
  const fromC = from && COUNTRIES[from] ? COUNTRIES[from] : null;
  const toC = to && COUNTRIES[to] ? COUNTRIES[to] : null;
  if (!fromC && !toC) return;

  const defs = svgEl("defs");
  const marker = svgEl("marker", {
    id: "aim-arrowhead",
    viewBox: "0 0 10 10",
    refX: "8",
    refY: "5",
    markerWidth: "7",
    markerHeight: "7",
    orient: "auto-start-reverse"
  });
  marker.appendChild(svgEl("path", { d: "M 0 1 L 10 5 L 0 9 z", fill: colorHex, stroke: "#18100a", "stroke-width": "0.8" }));
  defs.appendChild(marker);
  aim.appendChild(defs);

  if (fromC && toC && from !== to) {
    const dx = toC.x - fromC.x;
    const dy = toC.y - fromC.y;
    const dist = Math.hypot(dx, dy) || 1;
    const padStart = Math.min(16, dist * 0.2);
    const padEnd = Math.min(20, dist * 0.25);
    const x1 = fromC.x + (dx / dist) * padStart;
    const y1 = fromC.y + (dy / dist) * padStart;
    const x2 = toC.x - (dx / dist) * padEnd;
    const y2 = toC.y - (dy / dist) * padEnd;

    const midX = (x1 + x2) / 2;
    const midY = (y1 + y2) / 2;
    const curveLift = Math.min(48, Math.max(18, dist * 0.18));
    const nx = -dy / dist;
    const ny = dx / dist;
    const cx = midX + nx * (ny < 0 ? curveLift : -curveLift);
    const cy = midY + ny * (ny < 0 ? curveLift : -curveLift);
    const d = `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;

    aim.appendChild(svgEl("path", { d, class: "aim-line-shadow" }));
    aim.appendChild(svgEl("path", {
      d,
      class: "aim-line",
      stroke: colorHex,
      "marker-end": "url(#aim-arrowhead)"
    }));

    const reticle = svgEl("g", { class: "aim-reticle", transform: `translate(${toC.x}, ${toC.y})` });
    reticle.appendChild(svgEl("circle", { cx: 0, cy: 0, r: 19, stroke: colorHex, class: "aim-reticle-ring" }));
    reticle.appendChild(svgEl("line", { x1: -24, y1: 0, x2: -14, y2: 0, stroke: colorHex, "stroke-width": 2.2 }));
    reticle.appendChild(svgEl("line", { x1: 14, y1: 0, x2: 24, y2: 0, stroke: colorHex, "stroke-width": 2.2 }));
    reticle.appendChild(svgEl("line", { x1: 0, y1: -24, x2: 0, y2: -14, stroke: colorHex, "stroke-width": 2.2 }));
    reticle.appendChild(svgEl("line", { x1: 0, y1: 14, x2: 0, y2: 24, stroke: colorHex, "stroke-width": 2.2 }));
    aim.appendChild(reticle);

    if (isRemote && playerName) {
      const verb = phase === "fortify" ? "reagrupa →" : "apunta a";
      const labelTxt = `${playerName} ${verb} ${to}`;
      const pillW = Math.min(260, Math.max(120, labelTxt.length * 6.9 + 20));
      const pillX = Math.max(16, Math.min(1184 - pillW, cx - pillW / 2));
      const pillY = Math.max(18, Math.min(672, cy - 12));
      const pill = svgEl("g", { class: "aim-pill-group" });
      pill.appendChild(svgEl("rect", {
        x: pillX, y: pillY - 12, width: pillW, height: 22, rx: 11,
        fill: "rgba(24, 16, 10, 0.9)", stroke: colorHex, "stroke-width": 1.4
      }));
      pill.appendChild(svgEl("text", {
        x: pillX + pillW / 2, y: pillY + 3,
        class: "aim-pill-text"
      }, labelTxt));
      aim.appendChild(pill);
    } else if (!isRemote && aimState.preview) {
      const { lead = "", leadColor = "#fde68a", detail = "", borderColor = colorHex } = aimState.preview;
      const fullTxt = lead && detail ? `${lead} · ${detail}` : (lead || detail);
      if (fullTxt) {
        const pillW = Math.min(290, Math.max(52, Math.round(fullTxt.length * 5.45 + 22)));
        const pillX = Math.max(12, Math.min(1188 - pillW, toC.x - pillW / 2));
        const pillY = toC.y < 68 ? Math.min(674, toC.y + 37) : Math.max(20, toC.y - 33);
        const pill = svgEl("g", { class: "aim-pill-group aim-preview-pill" });
        pill.appendChild(svgEl("rect", {
          x: pillX, y: pillY - 12.5, width: pillW, height: 23, rx: 11.5,
          fill: "rgba(20, 13, 8, 0.94)", stroke: borderColor, "stroke-width": 1.6
        }));
        const txtEl = svgEl("text", {
          x: pillX + pillW / 2, y: pillY + 3,
          class: "aim-pill-text"
        });
        if (lead) {
          txtEl.appendChild(svgEl("tspan", { fill: leadColor, "font-weight": "900" }, lead));
        }
        if (detail) {
          txtEl.appendChild(svgEl("tspan", {
            fill: "#f6ecd5",
            "font-weight": "700"
          }, lead ? ` · ${detail}` : detail));
        }
        pill.appendChild(txtEl);
        aim.appendChild(pill);
      }
    }
    return;
  }

  const solo = toC || fromC;
  const ring = svgEl("circle", {
    cx: solo.x, cy: solo.y, r: 17,
    fill: "none", stroke: colorHex, "stroke-width": 2.4, "stroke-dasharray": "5 4",
    class: "aim-reticle-ring"
  });
  aim.appendChild(ring);
}

export function clearFxLayer() {
  setContinentHighlight(null, null);
  clearAimOverlay();
  const fx = document.getElementById("fx-svg");
  if (fx) fx.innerHTML = "";
}

export function spawnFloatingText(countryName, text, color = "#fde047", dyOffset = -14) {
  const fx = document.getElementById("fx-svg");
  const c = COUNTRIES[countryName];
  if (!fx || !c) return;
  const outer = svgEl("g", { transform: `translate(${c.x}, ${c.y + dyOffset})` });
  const inner = svgEl("g", { class: "fx-float-group" });
  inner.appendChild(svgEl("text", { class: "fx-float-text", fill: color }, text));
  outer.appendChild(inner);
  fx.appendChild(outer);
  setTimeout(() => outer.remove(), 700);
}

export function spawnCountryFlash(countryName, color, durationMs = 420) {
  const fx = document.getElementById("fx-svg");
  const c = COUNTRIES[countryName];
  if (!fx || !c) return;
  let maskDef = fx.querySelector("#fx-land-mask");
  if (!maskDef) {
    const defs = svgEl("defs");
    maskDef = svgEl("mask", { id: "fx-land-mask", maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 1200, height: 700 });
    maskDef.appendChild(svgEl("image", {
      href: "assets/map-landmask.png",
      x: 0, y: 0, width: 1200, height: 700,
      preserveAspectRatio: "none"
    }));
    defs.appendChild(maskDef);
    fx.appendChild(defs);
  }
  const pathEl = svgEl("path", {
    d: c.path,
    fill: color,
    stroke: "#ffffff",
    "stroke-width": 2.5,
    "stroke-linejoin": "round",
    mask: "url(#fx-land-mask)",
    style: `animation: countryFlash ${durationMs}ms ease-out forwards;`
  });
  fx.appendChild(pathEl);
  setTimeout(() => pathEl.remove(), durationMs + 40);
}

export function spawnConquestFX(countryName, hexColor) {
  spawnCountryFlash(countryName, hexColor, 650);
  const fx = document.getElementById("fx-svg");
  const c = COUNTRIES[countryName];
  if (fx && c) {
    const ring = svgEl("circle", {
      cx: c.x, cy: c.y, r: 16,
      fill: "none",
      stroke: hexColor,
      "stroke-width": 3.5,
      class: "fx-shockwave"
    });
    fx.appendChild(ring);
    setTimeout(() => ring.remove(), 660);
  }
  spawnFloatingText(countryName, "🏳️ ¡Conquistado!", "#ffffff", -18);
}

export function applyContinentHighlightDOM() {
  const svg = document.getElementById("map-svg");
  if (!svg) return;
  svg.classList.toggle("has-continent-focus", Boolean(hoveredContinent));
  svg.querySelectorAll("[data-continent]").forEach((el) => {
    el.classList.toggle("cont-focus", el.getAttribute("data-continent") === hoveredContinent);
  });
}

function renderContinentPopover(contName, pillEl) {
  const pop = document.getElementById("continent-popover");
  const stage = document.getElementById("map-canvas-frame") || document.getElementById("board-stage");
  const st = latestStateRef;
  if (!pop || !stage || !contName || !st || !CONTINENTS[contName]) {
    if (pop) pop.classList.add("hidden");
    return;
  }

  const info = CONTINENTS[contName];
  const total = continentTotal(contName);
  const fogActive = Boolean(st.fogOfWar && st.winnerId === null);
  const rows = st.players
    .filter((pl) => !pl.eliminated)
    .map((pl) => {
      let have = 0;
      let armies = 0;
      for (const cName of COUNTRY_NAMES) {
        if (COUNTRIES[cName].continent === contName && st.map[cName].owner === pl.id) {
          have++;
          armies += Number(st.map[cName].armies) || 0;
        }
      }
      const hideArmies = fogActive && latestViewerId !== null && pl.id !== latestViewerId;
      return { pl, have, armies, hideArmies };
    })
    .sort((a, b) => (b.have - a.have) || (b.armies - a.armies));

  const dom = rows.find((r) => r.have === total);
  pop.innerHTML = `
    <div class="cont-pop-title" style="color:${info.labelColor}">${escapeHtml(contName)}</div>
    <div class="cont-pop-sub">${total} países · Bono +${info.bonus} ejércitos</div>
    ${dom ? `<div class="cont-pop-dom">✔ Dominado por ${escapeHtml(dom.pl.name)}</div>` : ""}
    ${rows.map((r) => `
      <div class="cont-pop-row">
        <span>${emblemSvgHtml(r.pl.emblemId, 15)} <span class="mini-dot" style="background:${r.pl.color.hex}"></span>${escapeHtml(r.pl.name)}</span>
        <span style="color:${r.have > 0 ? "#f6ecd5" : "var(--cream-muted)"};font-weight:700">${r.have}/${total} · ${r.hideArmies ? "?" : r.armies} ej.</span>
      </div>
    `).join("")}
  `;
  pop.classList.remove("hidden");

  if (pillEl) {
    const stageRect = stage.getBoundingClientRect();
    const pillRect = pillEl.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const pillCenterY = pillRect.top - stageRect.top + pillRect.height / 2;
    let top = (pillCenterY < stageRect.height / 2)
      ? (pillRect.bottom - stageRect.top + 6)
      : (pillRect.top - stageRect.top - popRect.height - 6);
    let left = pillRect.left - stageRect.left;
    left = Math.max(6, Math.min(left, Math.max(6, stageRect.width - popRect.width - 6)));
    top = Math.max(6, Math.min(top, Math.max(6, stageRect.height - popRect.height - 6)));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }
}

export function setContinentHighlight(contName, pillEl) {
  hoveredContinent = contName || null;
  applyContinentHighlightDOM();
  renderContinentPopover(hoveredContinent, pillEl);
}

// Cámara SVG sincronizada (zoom y paneo para #map-svg, #aim-svg y #fx-svg)
const BASE_W = 1200;
const BASE_H = 700;
const BASE_ASPECT = BASE_W / BASE_H;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3.2;
const DRAG_THRESHOLD_PX = 6;

const cam = { x: 0, y: 0, w: BASE_W, h: BASE_H };
let suppressNextClickUntil = 0;
let lastPortraitMode = null;

function getEffectiveFrameAspect() {
  const frame = document.getElementById("map-canvas-frame");
  if (!frame) return BASE_ASPECT;
  const r = frame.getBoundingClientRect();
  if (r.width > 24 && r.height > 24) {
    return Math.min(BASE_ASPECT, r.width / r.height);
  }
  return BASE_ASPECT;
}

function isPortraitViewport() {
  return window.innerWidth <= 900 && window.innerHeight > window.innerWidth;
}

function getZoomLevel() {
  return BASE_W / cam.w;
}

function canPanCamera() {
  return cam.w < BASE_W - 2 || cam.h < BASE_H - 2;
}

function isAtDefaultCamera() {
  const effAspect = getEffectiveFrameAspect();
  if (effAspect < BASE_ASPECT - 0.05) {
    const defW = Math.round(BASE_H * effAspect);
    const defX = Math.round((BASE_W - defW) / 2);
    return Math.abs(cam.w - defW) <= 6 && Math.abs(cam.h - BASE_H) <= 6 && Math.abs(cam.x - defX) <= 10;
  }
  return cam.w >= BASE_W - 2 && cam.h >= BASE_H - 2;
}

function clampCamera() {
  const effAspect = getEffectiveFrameAspect();
  cam.w = Math.max(BASE_W / MAX_ZOOM, Math.min(BASE_W / MIN_ZOOM, cam.w));
  if (effAspect < BASE_ASPECT - 0.03) {
    // En móvil vertical: ajustar alto del viewBox al contenedor para ocupar el 100% del alto sin bandas vacías
    cam.h = Math.min(BASE_H, cam.w / effAspect);
  } else {
    cam.h = (cam.w * BASE_H) / BASE_W;
  }
  cam.x = Math.max(0, Math.min(BASE_W - cam.w, cam.x));
  cam.y = Math.max(0, Math.min(BASE_H - cam.h, cam.y));
}

function applyCameraViewBox() {
  clampCamera();
  const vb = `${cam.x.toFixed(2)} ${cam.y.toFixed(2)} ${cam.w.toFixed(2)} ${cam.h.toFixed(2)}`;
  for (const id of ["map-svg", "aim-svg", "fx-svg"]) {
    const el = document.getElementById(id);
    if (el) el.setAttribute("viewBox", vb);
  }
  const mapEl = document.getElementById("map-svg");
  if (mapEl) mapEl.classList.toggle("is-zoomed", canPanCamera());
  const resetBtn = document.getElementById("btn-zoom-reset");
  if (resetBtn) resetBtn.disabled = isAtDefaultCamera();
}

export function resetMapCamera() {
  const effAspect = getEffectiveFrameAspect();
  if (effAspect < BASE_ASPECT - 0.05) {
    // Móvil vertical: vista táctica a altura completa (países ~75% más grandes + paneo horizontal inmediato)
    cam.h = BASE_H;
    cam.w = Math.min(BASE_W, Math.round(BASE_H * effAspect));
    cam.x = Math.round((BASE_W - cam.w) / 2);
    cam.y = 0;
  } else {
    cam.x = 0;
    cam.y = 0;
    cam.w = BASE_W;
    cam.h = BASE_H;
  }
  suppressNextClickUntil = 0;
  lastPortraitMode = isPortraitViewport();
  applyCameraViewBox();
}

export function zoomMapBy(factor, clientX = null, clientY = null) {
  const svg = document.getElementById("map-svg");
  if (!svg) return;
  const rect = svg.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  // Punto focal en coordenadas SVG actuales (por defecto centro del viewport)
  const fx = clientX !== null ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0.5;
  const fy = clientY !== null ? Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)) : 0.5;
  const anchorX = cam.x + fx * cam.w;
  const anchorY = cam.y + fy * cam.h;

  const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, getZoomLevel() * factor));
  cam.w = BASE_W / nextZoom;
  cam.h = BASE_H / nextZoom;
  cam.x = anchorX - fx * cam.w;
  cam.y = anchorY - fy * cam.h;
  applyCameraViewBox();
}

export function getMapCamera() {
  return { ...cam, zoom: Number(getZoomLevel().toFixed(2)) };
}

export function bindMapLeaveListener() {
  const svg = document.getElementById("map-svg");
  if (!svg || svg.dataset.leaveBound) return;
  svg.dataset.leaveBound = "1";
  svg.addEventListener("mouseleave", () => {
    if (hoveredContinent) setContinentHighlight(null, null);
  });

  // Clic derecho sobre el mapa: quitar tropas colocadas en el turno o deseleccionar país
  svg.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const shape = e.target?.closest?.("[data-country]");
    const countryName = shape ? shape.getAttribute("data-country") : null;
    rightClickHandlerRef?.(countryName, e.shiftKey);
  });

  // Rueda del mouse: zoom centrado en el cursor
  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    zoomMapBy(factor, e.clientX, e.clientY);
  }, { passive: false });

  // Arrastre con mouse (paneo cuando hay zoom, umbral 6px para no romper clics)
  let dragActive = false;
  let dragMoved = false;
  let startX = 0;
  let startY = 0;
  let startCamX = 0;
  let startCamY = 0;

  svg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch" || e.button !== 0) return;
    if (!canPanCamera()) return;
    dragActive = true;
    dragMoved = false;
    startX = e.clientX;
    startY = e.clientY;
    startCamX = cam.x;
    startCamY = cam.y;
  });

  window.addEventListener("pointermove", (e) => {
    if (!dragActive || e.pointerType === "touch") return;
    const dxPx = e.clientX - startX;
    const dyPx = e.clientY - startY;
    if (!dragMoved && Math.hypot(dxPx, dyPx) < DRAG_THRESHOLD_PX) return;
    dragMoved = true;
    svg.classList.add("is-panning");
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    cam.x = startCamX - (dxPx / rect.width) * cam.w;
    cam.y = startCamY - (dyPx / rect.height) * cam.h;
    applyCameraViewBox();
  });

  const finishMouseDrag = (fromPointerUp = false) => {
    if (!dragActive) return;
    if (fromPointerUp && dragMoved) suppressNextClickUntil = performance.now() + 140;
    dragActive = false;
    dragMoved = false;
    svg.classList.remove("is-panning");
  };

  window.addEventListener("pointerup", () => finishMouseDrag(true));
  window.addEventListener("pointercancel", () => finishMouseDrag(false));
  window.addEventListener("blur", () => {
    finishMouseDrag(false);
    touchMode = "none";
    tMoved = false;
  });

  // Gestos táctiles en celular: 1 dedo paneo + 2 dedos pinch-to-zoom
  let touchMode = "none"; // "pan" | "pinch"
  let tStartX = 0;
  let tStartY = 0;
  let tStartCamX = 0;
  let tStartCamY = 0;
  let tMoved = false;
  let pinchStartDist = 0;
  let pinchStartZoom = 1;

  svg.addEventListener("touchstart", (e) => {
    if (e.touches.length === 2) {
      e.preventDefault();
      touchMode = "pinch";
      tMoved = true;
      const [a, b] = [e.touches[0], e.touches[1]];
      pinchStartDist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) || 1;
      pinchStartZoom = getZoomLevel();
    } else if (e.touches.length === 1 && canPanCamera()) {
      touchMode = "pan";
      tMoved = false;
      tStartX = e.touches[0].clientX;
      tStartY = e.touches[0].clientY;
      tStartCamX = cam.x;
      tStartCamY = cam.y;
    } else {
      touchMode = "none";
    }
  }, { passive: false });

  svg.addEventListener("touchmove", (e) => {
    if (touchMode === "pinch" && e.touches.length === 2) {
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY) || 1;
      const midX = (a.clientX + b.clientX) / 2;
      const midY = (a.clientY + b.clientY) / 2;
      const targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinchStartZoom * (dist / pinchStartDist)));
      const factor = targetZoom / getZoomLevel();
      if (Math.abs(factor - 1) > 0.005) zoomMapBy(factor, midX, midY);
    } else if (touchMode === "pan" && e.touches.length === 1) {
      const dxPx = e.touches[0].clientX - tStartX;
      const dyPx = e.touches[0].clientY - tStartY;
      if (!tMoved && Math.hypot(dxPx, dyPx) < DRAG_THRESHOLD_PX) return;
      e.preventDefault();
      tMoved = true;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      cam.x = tStartCamX - (dxPx / rect.width) * cam.w;
      cam.y = tStartCamY - (dyPx / rect.height) * cam.h;
      applyCameraViewBox();
    }
  }, { passive: false });

  svg.addEventListener("touchend", () => {
    if (tMoved) suppressNextClickUntil = performance.now() + 180;
    touchMode = "none";
    tMoved = false;
  });
  svg.addEventListener("touchcancel", () => {
    touchMode = "none";
    tMoved = false;
  });

  // Botones flotantes Ampliar (móvil vertical) / + / − / Centrar
  const expandBtn = document.getElementById("btn-map-expand");
  expandBtn?.addEventListener("click", () => {
    const centerX = cam.x + cam.w / 2;
    const expanded = document.body.classList.toggle("mob-map-expanded");
    expandBtn.innerHTML = expanded ? ICON_COLLAPSE_SVG : ICON_EXPAND_SVG;
    requestAnimationFrame(() => {
      const effAspect = getEffectiveFrameAspect();
      cam.h = BASE_H;
      cam.w = Math.min(BASE_W, Math.round(BASE_H * effAspect));
      cam.x = Math.round(centerX - cam.w / 2);
      cam.y = 0;
      applyCameraViewBox();
    });
  });
  document.getElementById("btn-zoom-in")?.addEventListener("click", () => zoomMapBy(1.3));
  document.getElementById("btn-zoom-out")?.addEventListener("click", () => zoomMapBy(1 / 1.3));
  document.getElementById("btn-zoom-reset")?.addEventListener("click", () => resetMapCamera());

  // Re-encuadrar automáticamente al girar el celular entre vertical y horizontal
  window.addEventListener("resize", () => {
    if (!document.body.classList.contains("in-game")) return;
    const nowPortrait = isPortraitViewport();
    if (lastPortraitMode !== nowPortrait) {
      lastPortraitMode = nowPortrait;
      requestAnimationFrame(() => resetMapCamera());
    } else {
      applyCameraViewBox();
    }
  });

  applyCameraViewBox();
}

function ensureMapScaffold(svg) {
  if (scaffoldBuilt && svg.querySelector("#layer-countries")) return;
  svg.innerHTML = "";
  countryPathEls = {};
  countryTitleEls = {};

  // 0. Definiciones: máscara costera pixel-exacta + filtro sutil de trazo a tinta para fronteras internas
  const defs = svgEl("defs");
  const landMask = svgEl("mask", {
    id: "land-mask",
    maskUnits: "userSpaceOnUse",
    x: 0,
    y: 0,
    width: 1200,
    height: 700
  });
  landMask.appendChild(svgEl("image", {
    href: "assets/map-landmask.png",
    x: 0,
    y: 0,
    width: 1200,
    height: 700,
    preserveAspectRatio: "none"
  }));
  defs.appendChild(landMask);

  const inkFilter = svgEl("filter", {
    id: "ink-roughen",
    x: "-2%",
    y: "-2%",
    width: "104%",
    height: "104%"
  });
  inkFilter.appendChild(svgEl("feTurbulence", {
    type: "fractalNoise",
    baseFrequency: "0.032",
    numOctaves: "2",
    seed: "7",
    result: "noise"
  }));
  inkFilter.appendChild(svgEl("feDisplacementMap", {
    in: "SourceGraphic",
    in2: "noise",
    scale: "1.5",
    xChannelSelector: "R",
    yChannelSelector: "G"
  }));
  defs.appendChild(inkFilter);
  svg.appendChild(defs);

  // 1. Capa estática base: ilustración medieval en pergamino SIN fronteras internas (Opción B)
  const bgGroup = svgEl("g", { id: "layer-bg", "pointer-events": "none" });
  bgGroup.appendChild(svgEl("rect", { x: 0, y: 0, width: 1200, height: 700, fill: "#e6d5b2" }));
  bgGroup.appendChild(svgEl("image", {
    href: "assets/map-parchment-clean.jpg",
    x: 0,
    y: 0,
    width: 1200,
    height: 700,
    preserveAspectRatio: "none"
  }));
  svg.appendChild(bgGroup);

  // 2. Capa estática: rutas marítimas en tinta sepia punteada
  const seaGroup = svgEl("g", { id: "layer-sea", "pointer-events": "none" });
  for (const edge of SEA_EDGES) {
    seaGroup.appendChild(svgEl("path", { d: edge.d, class: "sea-route" }));
  }
  for (const wr of WRAP_ROUTES) {
    seaGroup.appendChild(svgEl("path", { d: wr.d, class: "sea-route" }));
  }
  svg.appendChild(seaGroup);

  // 3. Capa interactiva de los 50 países recortada al 100% sobre las costas reales del pergamino
  const countriesMaskWrap = svgEl("g", { id: "layer-countries-mask", mask: "url(#land-mask)" });
  const countriesGroup = svgEl("g", { id: "layer-countries", class: "countries-ink-layer" });
  for (const name of COUNTRY_NAMES) {
    const c = COUNTRIES[name];
    const pathEl = svgEl("path", {
      d: c.path,
      fill: "#8b7355",
      class: "country-shape country-watercolor",
      "data-country": name,
      "data-continent": c.continent
    });
    const titleEl = svgEl("title", {}, name);
    pathEl.appendChild(titleEl);
    pathEl.addEventListener("click", (e) => {
      if (performance.now() < suppressNextClickUntil) return;
      clickHandlerRef?.(name, e.shiftKey);
    });
    pathEl.addEventListener("mouseenter", () => hoverHandlerRef?.(name));
    pathEl.addEventListener("mouseleave", () => hoverHandlerRef?.(null));
    countriesGroup.appendChild(pathEl);
    countryPathEls[name] = pathEl;
    countryTitleEls[name] = titleEl;
  }
  countriesMaskWrap.appendChild(countriesGroup);
  svg.appendChild(countriesMaskWrap);

  // 4. Capas dinámicas (resaltados recortados a costas reales, fichas de bronce y cartelas de continentes)
  highlightGroupEl = svgEl("g", { id: "layer-highlight", mask: "url(#land-mask)", "pointer-events": "none" });
  svg.appendChild(highlightGroupEl);

  tokensGroupEl = svgEl("g", { id: "layer-tokens", "pointer-events": "none" });
  svg.appendChild(tokensGroupEl);

  const wrapLabelsGroup = svgEl("g", { id: "layer-wrap-labels", "pointer-events": "none" });
  for (const wr of WRAP_ROUTES) {
    wrapLabelsGroup.appendChild(svgEl("text", {
      x: wr.tx, y: wr.ty, "text-anchor": wr.anchor, class: "sea-wrap-label"
    }, wr.label));
  }
  svg.appendChild(wrapLabelsGroup);

  contPillsGroupEl = svgEl("g", { id: "layer-continents" });
  svg.appendChild(contPillsGroupEl);

  scaffoldBuilt = true;
}

export function renderMap(state, onCountryClick, onCountryHover = null, opts = {}) {
  latestStateRef = state;
  latestViewerId = (typeof opts.viewerId === "number") ? opts.viewerId : null;
  clickHandlerRef = onCountryClick;
  rightClickHandlerRef = opts.onCountryRightClick || null;
  hoverHandlerRef = onCountryHover;
  const svg = document.getElementById("map-svg");
  if (!svg) return;

  ensureMapScaffold(svg);

  // Actualizar colores, niebla y tooltips de los 50 países sin recrear nodos
  for (const name of COUNTRY_NAMES) {
    const cell = state.map[name];
    const owner = state.players.find((pl) => pl.id === cell.owner);
    const fogged = cell.armies === null || !isCountryVisibleTo(state, name, latestViewerId);
    const pEl = countryPathEls[name];
    if (pEl && owner) {
      pEl.setAttribute("fill", owner.color.hex);
      pEl.classList.toggle("country-fogged", fogged);
    }
    if (countryTitleEls[name] && owner) {
      countryTitleEls[name].textContent = fogged
        ? `${name} (${owner.name}: ?)`
        : `${name} (${owner.name}: ${cell.armies}${cell.fort ? " · Fuerte" : ""}${cell.port ? " · Puerto" : ""}${isEncircled(state, name) ? " · Cercado" : ""})`;
    }
  }

  // Capa de resaltado superior
  highlightGroupEl.innerHTML = "";
  const p = currentPlayer(state);

  // Resaltado contextual en Incorporar: países elegibles para Fuerte o continentes con bono obligatorio pendiente
  if (state.phase === "reinforce" && opts.isMyTurn !== false) {
    if (opts.tacticalPick) {
      const kind = opts.tacticalPick.kind;
      for (const name of COUNTRY_NAMES) {
        const cell = state.map[name];
        if (cell.owner !== p.id) continue;
        if (kind === "Barco" && (!isCoastal(name) || cell.port || cell.fort)) continue;
        highlightGroupEl.appendChild(svgEl("path", {
          d: COUNTRIES[name].path,
          class: "country-fort-eligible"
        }));
      }
    } else if (opts.fortBuildMode) {
      for (const name of COUNTRY_NAMES) {
        if (state.map[name].owner === p.id && !state.map[name].fort && !state.map[name].port) {
          highlightGroupEl.appendChild(svgEl("path", {
            d: COUNTRIES[name].path,
            class: "country-fort-eligible"
          }));
        }
      }
    } else if (state.continentPending) {
      const pendingConts = new Set(
        Object.entries(state.continentPending).filter(([, qty]) => qty > 0).map(([c]) => c)
      );
      if (pendingConts.size > 0) {
        for (const name of COUNTRY_NAMES) {
          if (state.map[name].owner === p.id && pendingConts.has(COUNTRIES[name].continent)) {
            highlightGroupEl.appendChild(svgEl("path", {
              d: COUNTRIES[name].path,
              class: "country-cont-mandatory"
            }));
          }
        }
      }
    }
  }

  const validTargets = new Set();
  if (state.selectedCountry) {
    const canFrom = state.phase === "attack"
      ? state.map[state.selectedCountry].armies >= 2
      : state.phase === "fortify"
        ? movableArmiesForFortify(state, state.selectedCountry) >= 1
        : false;
    if (canFrom) {
      for (const nb of COUNTRIES[state.selectedCountry].neighbors) {
        if (state.phase === "attack" && state.map[nb].owner !== p.id) validTargets.add(nb);
        if (state.phase === "fortify" && !opts.airMode && state.map[nb].owner === p.id) validTargets.add(nb);
      }
      if (state.phase === "fortify" && opts.airMode) {
        for (const name of COUNTRY_NAMES) {
          if (name !== state.selectedCountry && state.map[name].owner === p.id) validTargets.add(name);
        }
      }
    }
  }
  for (const targetName of validTargets) {
    highlightGroupEl.appendChild(svgEl("path", {
      d: COUNTRIES[targetName].path,
      class: "country-target-path"
    }));
  }
  if (state.selectedCountry && COUNTRIES[state.selectedCountry]) {
    highlightGroupEl.appendChild(svgEl("path", {
      d: COUNTRIES[state.selectedCountry].path,
      class: "country-selected-path"
    }));
  }
  if (state.battle && COUNTRIES[state.battle.to]) {
    highlightGroupEl.appendChild(svgEl("path", {
      d: COUNTRIES[state.battle.to].path,
      class: "country-battle-target"
    }));
  }

  // Fichas por rango de tropas (1–4 redonda, 5–9 escudo doble aro, 10+ fortaleza dorada, o ? en Niebla)
  tokensGroupEl.innerHTML = "";
  const now = performance.now();
  for (const name of COUNTRY_NAMES) {
    const c = COUNTRIES[name];
    const cell = state.map[name];
    const fogged = cell.armies === null || !isCountryVisibleTo(state, name, latestViewerId);
    const tier = fogged ? "fog" : tokenTier(cell.armies);
    const bouncing = !fogged && (now - (lastBounced[name] || 0) < 280);

    const badgeGroup = svgEl("g", {
      style: `transform-origin:${c.x}px ${c.y}px`,
      class: `badge-group token-${tier}${bouncing ? " badge-pop" : ""} country-label-item`,
      "data-continent": c.continent,
      "data-tier": tier
    });

    if (fogged) {
      badgeGroup.appendChild(svgEl("circle", {
        cx: c.x, cy: c.y, r: 10.8, class: "country-badge-fog"
      }));
      badgeGroup.appendChild(svgEl("text", {
        x: c.x, y: c.y, class: "country-armies armies-fog"
      }, "?"));
    } else {
      if (tier === "fortress") {
        badgeGroup.appendChild(svgEl("polygon", {
          points: buildOctagramPoints(c.x, c.y, 16, 12.2),
          class: "country-badge-fortress-outer"
        }));
        badgeGroup.appendChild(svgEl("circle", {
          cx: c.x, cy: c.y, r: 11, class: "country-badge-fortress-inner"
        }));
      } else if (tier === "shield") {
        badgeGroup.appendChild(svgEl("circle", {
          cx: c.x, cy: c.y, r: 13.4, class: "country-badge-shield-outer"
        }));
        badgeGroup.appendChild(svgEl("circle", {
          cx: c.x, cy: c.y, r: 10.4, class: "country-badge-shield-inner"
        }));
      } else {
        badgeGroup.appendChild(svgEl("circle", {
          cx: c.x, cy: c.y, r: 11.2, class: "country-badge"
        }));
      }

      badgeGroup.appendChild(svgEl("text", {
        x: c.x, y: c.y, class: tier === "fortress" ? "country-armies armies-fortress" : "country-armies"
      }, String(cell.armies)));

      if (cell.fort) {
        const fy = c.y - (tier === "fortress" ? 19 : tier === "shield" ? 17 : 15);
        const fortG = svgEl("g", { class: "fort-crest", transform: `translate(${c.x}, ${fy})` });
        fortG.appendChild(svgEl("path", {
          d: "M -7 4 L -7 -4 L -4 -4 L -4 -1 L -1.5 -1 L -1.5 -4 L 1.5 -4 L 1.5 -1 L 4 -1 L 4 -4 L 7 -4 L 7 4 Z",
          fill: "#facc15",
          stroke: "#1c1108",
          "stroke-width": "1.3",
          "stroke-linejoin": "round"
        }));
        badgeGroup.appendChild(fortG);
      }
      if (cell.port) {
        const portG = svgEl("g", { class: "port-crest", transform: `translate(${c.x + 17}, ${c.y - 10})` });
        portG.appendChild(svgEl("circle", { cx: 0, cy: 0, r: 7.6, class: "port-crest-bg" }));
        portG.appendChild(svgEl("circle", { cx: 0, cy: -3.6, r: 1.5, class: "port-crest-anchor" }));
        portG.appendChild(svgEl("path", {
          d: "M 0 -2 V 4.6 M -2.8 0 H 2.8 M -4.4 2 Q -4 4.8 0 4.8 Q 4 4.8 4.4 2",
          class: "port-crest-anchor"
        }));
        badgeGroup.appendChild(portG);
      }
      if (state.tactical?.cannon === name) {
        const canG = svgEl("g", { class: "cannon-crest", transform: `translate(${c.x - 17}, ${c.y - 10})` });
        canG.appendChild(svgEl("circle", { cx: 0, cy: 0, r: 7.6, class: "cannon-crest-bg" }));
        canG.appendChild(svgEl("rect", {
          x: -5, y: -2, width: 10, height: 4, rx: 1.4,
          transform: "rotate(-28)", class: "cannon-crest-metal"
        }));
        canG.appendChild(svgEl("circle", { cx: -1.6, cy: 3, r: 2.4, class: "cannon-crest-metal" }));
        badgeGroup.appendChild(canG);
      }
      if (isEncircled(state, name)) {
        tokensGroupEl.appendChild(svgEl("circle", {
          cx: c.x, cy: c.y, r: tier === "fortress" ? 19.5 : tier === "shield" ? 17 : 14.8,
          class: "encircled-ring"
        }));
      }
    }

    tokensGroupEl.appendChild(badgeGroup);

    tokensGroupEl.appendChild(svgEl("text", {
      x: c.x, y: c.y + (tier === "fortress" ? 23 : 20),
      class: "country-name country-label-item",
      "data-continent": c.continent
    }, name));
  }

  // Píldoras interactivas de continentes
  contPillsGroupEl.innerHTML = "";
  for (const [contName, info] of Object.entries(CONTINENTS)) {
    const total = continentTotal(contName);
    const dominated = state.players.some((pl) => !pl.eliminated && continentCount(state, pl.id, contName) === total);
    const labelText = `${contName} (+${info.bonus})${dominated ? " ★" : ""}`;
    const pillW = Math.round(labelText.length * 7.2 + 18);
    const pillH = 22;
    const pillX = info.labelX - 9;
    const pillY = info.labelY - 15;

    const pillGroup = svgEl("g", {
      class: "continent-pill",
      "data-continent": contName
    });
    pillGroup.appendChild(svgEl("rect", {
      x: pillX, y: pillY, width: pillW, height: pillH, rx: 7,
      stroke: info.coastStroke,
      class: "continent-pill-bg"
    }));
    pillGroup.appendChild(svgEl("text", {
      x: info.labelX, y: info.labelY,
      fill: info.labelColor,
      class: "continent-label"
    }, labelText));
    pillGroup.addEventListener("mouseenter", () => setContinentHighlight(contName, pillGroup));
    pillGroup.addEventListener("mouseleave", () => setContinentHighlight(null, null));
    contPillsGroupEl.appendChild(pillGroup);
  }

  applyContinentHighlightDOM();
  if (hoveredContinent) {
    const activePill = contPillsGroupEl.querySelector(`.continent-pill[data-continent="${hoveredContinent}"]`);
    renderContinentPopover(hoveredContinent, activePill);
  }
}
