import { CONTINENTS, COUNTRIES, COUNTRY_NAMES, BORDER_PAIRS, PLAYER_COLORS, isCoastal } from "./data/map-data.js";
import { MASTER_DECK, cardSymbol } from "./data/cards.js";
import { EMBLEMS, emblemSvgHtml } from "./data/emblems.js";
import {
  OCCUPY_OBJECTIVES,
  continentCount,
  dealObjectives,
  isObjectiveMet,
  objectiveProgress,
  objectiveText
} from "./data/objectives.js";
import {
  AIRLIFT_MAX_TROOPS,
  MAX_PORTS_PER_PLAYER,
  battleModifiers,
  canReceiveReinforcements,
  canTrade,
  checkWin,
  countPlayerPorts,
  findTradeTrio,
  ownedCountries,
  reinforcementsFor,
  rollBattle,
  rollDie,
  totalArmies,
  tradeOptions,
  tradeValueForCount
} from "./engine/rules.js";
import { applyGameAction } from "./engine/actions.js";
import { formatClockMs, getActiveRemainingMs, tickClock } from "./engine/clock.js";
import { computeBattleOdds } from "./engine/odds.js";
import {
  FORT_COST,
  MAX_FORTS_PER_PLAYER,
  countPlayerForts,
  createGameState,
  currentPlayer,
  movableArmiesForFortify,
  totalContinentPending,
  totalPendingArmies
} from "./engine/state.js";
import {
  clearRememberedRoom,
  deleteSlot,
  findFirstFreeSlot,
  getOrCreatePlayerToken,
  getRememberedRoom,
  getRememberedSession,
  loadClientBackup,
  loadProfile,
  loadSettings,
  loadSlots,
  migrateLegacySaveIfNeeded,
  rememberActiveRoom,
  saveClientBackup,
  saveToSlot
} from "./net/storage.js";
import { normalizeRoomCode } from "./net/room-code.js";
import { createPeerHost } from "./net/peer-host.js";
import { createPeerClient } from "./net/peer-client.js";
import {
  isAmbientRunning,
  isMusicRunning,
  isMuted,
  playSfx,
  setInGameAudio,
  toggleMute,
  updateMuteButton
} from "./ui/audio.js";
import {
  cardArtSvgHtml,
  hideCardDrawOverlay,
  showCardDrawAnimation,
  showInitialDealAnimation
} from "./ui/card-art.js";
import {
  askConfirm,
  closeConfirmModal,
  initFeedbackUI,
  isConfirmModalOpen,
  showToast
} from "./ui/feedback.js";
import { initLanding } from "./ui/landing.js";
import { initLobby } from "./ui/lobby.js";
import { initReactionsBar, showReactionBubble } from "./ui/reactions.js";
import { initSettingsModal } from "./ui/settings.js";
import {
  ICON_EXPAND_SVG,
  bindMapLeaveListener,
  clearAimOverlay,
  clearFxLayer,
  getMapCamera,
  renderAimOverlay,
  renderMap,
  resetMapCamera,
  spawnConquestFX,
  spawnCountryFlash,
  spawnFloatingText,
  triggerBounce,
  zoomMapBy
} from "./ui/map-renderer.js";
import { renderGameModals } from "./ui/modals.js";

const playerToken = getOrCreatePlayerToken();

let state = null;
let sessionMode = "local"; // "local" | "online-host" | "online-client"
let localPlayerId = null;
let peerHost = null;
let peerClient = null;
let currentLobby = null;
let activeSlotIdx = null;
let objectiveVisible = false;
let isRollingDice = false;
let lastDiceRollAt = 0;
let pendingFortify = null;
let fortBuildMode = false;
let tacticalPick = null; // { kind: "Cañón" | "Barco" } mientras se elige el país del canje táctico
let airMode = false;
let saveModalOpen = false;
let selectedSaveSlot = 0;
let rollTimerId = null;
let rollIntervalId = null;
let remoteAimState = null;
let localAimState = null;
let lastAimSentKey = "";
let lastAimSentAt = 0;
let clockLoopId = null;
let lastClockTickAt = 0;
let lastClockSyncAt = 0;
let lastWarnSec = null;
let hadActiveBattle = false;
let lastRenderedTurnId = null;

function setMobileTab(tabName) {
  const sidebar = document.getElementById("sidebar");
  if (!sidebar) return;
  sidebar.dataset.mobTab = tabName;
  document.querySelectorAll(".mob-tab-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
  ));
}

function isOnline() {
  return sessionMode === "online-host" || sessionMode === "online-client";
}

function isMyTurn() {
  if (!state) return false;
  if (!isOnline()) return true;
  return currentPlayer(state).id === localPlayerId;
}

function getPrivateViewPlayer() {
  if (!state) return null;
  if (!isOnline()) return currentPlayer(state);
  return state.players.find((pl) => pl.id === localPlayerId) || currentPlayer(state);
}

function clearDiceRollTimers() {
  if (rollIntervalId) { clearInterval(rollIntervalId); rollIntervalId = null; }
  if (rollTimerId) { clearTimeout(rollTimerId); rollTimerId = null; }
  isRollingDice = false;
}

function syncTransientUIWithState(nextState, prevState = null) {
  if (!nextState) return;
  if (isOnline() && nextState.showHandoff) {
    nextState.showHandoff = false;
  }
  const activeId = currentPlayer(nextState)?.id;
  const prevActiveId = prevState ? currentPlayer(prevState)?.id : activeId;
  const turnChanged = prevState && prevActiveId !== activeId;
  const myTurnNow = !isOnline() || activeId === localPlayerId;

  // Nunca dejar un modal de Reagrupar oculto bloqueando clics fuera de la fase fortify
  if (nextState.phase !== "fortify" || !myTurnNow || turnChanged) {
    pendingFortify = null;
  }
  // Nunca dejar isRollingDice colgado si ya no hay combate activo (ej. pestaña en 2do plano)
  if (nextState.phase !== "attack" || !nextState.battle) {
    clearDiceRollTimers();
  }
  // Limpiar modo Fuerte al cambiar de fase o de jugador activo
  if (nextState.phase !== "reinforce" || !myTurnNow || turnChanged) {
    fortBuildMode = false;
    tacticalPick = null;
  }
  if (nextState.phase !== "fortify" || !myTurnNow || turnChanged || !(nextState.tactical?.airCharges > 0)) {
    airMode = false;
  }
  if (nextState.winnerId !== null) {
    saveModalOpen = false;
  }
}

function clearTransientUI() {
  clearDiceRollTimers();
  if (clockLoopId) { clearInterval(clockLoopId); clockLoopId = null; }
  pendingFortify = null;
  fortBuildMode = false;
  tacticalPick = null;
  airMode = false;
  saveModalOpen = false;
  remoteAimState = null;
  localAimState = null;
  lastAimSentKey = "";
  lastWarnSec = null;
  hadActiveBattle = false;
  lastRenderedTurnId = null;
  document.body.classList.remove("mob-map-expanded");
  const expBtn = document.getElementById("btn-map-expand");
  if (expBtn) expBtn.innerHTML = ICON_EXPAND_SVG;
  document.getElementById("reactions-bar")?.classList.remove("mob-reactions-open");
  setMobileTab("actions");
  hideCardDrawOverlay();
  resetMapCamera();
  clearFxLayer();
}

function destroyNetwork() {
  if (peerHost) { peerHost.destroy(); peerHost = null; }
  if (peerClient) { peerClient.destroy(); peerClient = null; }
  currentLobby = null;
  localPlayerId = null;
  sessionMode = "local";
}

function renderClockBadge() {
  const badge = document.getElementById("clock-badge");
  const pauseBtn = document.getElementById("btn-pause");
  if (!badge || !state) return;
  if (pauseBtn) {
    pauseBtn.textContent = state.paused ? "▶" : "⏸";
    pauseBtn.title = state.paused ? "Reanudar partida" : "Pausar partida";
  }
  if (!state.clock || state.clock.mode === "none") {
    badge.classList.add("hidden");
    return;
  }
  const activeP = currentPlayer(state);
  const rem = getActiveRemainingMs(state.clock, activeP.id);
  const prefix = state.clock.mode === "chess" ? "♟" : "⏱";
  badge.textContent = `${prefix} ${activeP.name} ${formatClockMs(rem)}`;
  badge.style.borderColor = activeP.color?.hex || "var(--brass)";
  badge.classList.remove("hidden");
  badge.classList.toggle("paused", Boolean(state.paused));
  badge.classList.toggle("low", !state.paused && rem !== null && rem <= 15000 && rem > 0);

  // En modo ajedrez, actualizar también el reloj individual de cada jugador en la tabla
  if (state.clock.mode === "chess") {
    for (const pl of state.players) {
      const el = document.getElementById(`player-clock-${pl.id}`);
      if (!el) continue;
      const ms = pl.id === activeP.id
        ? getActiveRemainingMs(state.clock, pl.id)
        : (state.clock.remainingByPlayer?.[pl.id] ?? 0);
      el.textContent = formatClockMs(ms);
      el.classList.toggle("running", !state.paused && pl.id === activeP.id);
    }
  }
}

function startClockLoop() {
  if (clockLoopId) return;
  lastClockTickAt = performance.now();
  lastClockSyncAt = lastClockTickAt;
  clockLoopId = setInterval(() => {
    if (!state || state.winnerId !== null) return;
    const now = performance.now();
    const delta = Math.min(15000, Math.max(0, now - lastClockTickAt));
    lastClockTickAt = now;

    if (!state.clock || state.clock.mode === "none" || state.paused || state.showHandoff) {
      renderClockBadge();
      return;
    }

    const activeId = currentPlayer(state).id;
    let res;
    if (sessionMode === "online-host" && peerHost) {
      const authState = peerHost.getFullState();
      if (!authState || authState.paused || authState.winnerId !== null) return;
      res = tickClock(authState.clock, currentPlayer(authState).id, delta);
      state.clock = JSON.parse(JSON.stringify(authState.clock));
      if (now - lastClockSyncAt >= 950) {
        lastClockSyncAt = now;
        peerHost.broadcastClockSync();
      }
    } else if (sessionMode === "local") {
      res = tickClock(state.clock, activeId, delta);
    } else {
      // Online client: suavizado local entre sincronizaciones del Host
      res = tickClock(state.clock, activeId, delta);
    }

    renderClockBadge();

    if (res && res.remainingMs !== null && res.remainingMs <= 15000 && res.remainingMs > 0) {
      const sec = Math.ceil(res.remainingMs / 1000);
      if (sec !== lastWarnSec) {
        lastWarnSec = sec;
        if (isMyTurn()) playSfx("tick");
      }
    } else {
      lastWarnSec = null;
    }

    if (res && res.expired && (sessionMode === "local" || sessionMode === "online-host")) {
      lastWarnSec = null;
      dispatchAction({ type: "TIMEOUT_TURN" });
    }
  }, 250);
}

function buildTacticalAimPreview(from, to) {
  if (!state || !isMyTurn() || state.battle || !from || !to || from === to) return null;
  const attNode = state.map[from];
  const defNode = state.map[to];
  if (!attNode || !defNode) return null;

  if (state.phase === "attack") {
    if (typeof attNode.armies !== "number" || typeof defNode.armies !== "number") return null;
    if (attNode.armies < 2 || defNode.armies < 1) return null;
    const mods = battleModifiers(state, from, to);
    const tags = [];
    if (mods.cannon) tags.push("Cañón +1d");
    if (mods.pinza) tags.push("Pinza +1");
    if (mods.fortActive) tags.push("Fuerte +1d");
    if (mods.fortAnnulled) tags.push("Fuerte ✕");
    if (mods.defEncircled) tags.push("Cerco -1");
    if (mods.attEncircled) tags.push("Atq -1");

    if (state.showOdds !== false) {
      const odds = computeBattleOdds(attNode.armies, defNode.armies, mods);
      const toneColor = odds.winPct >= 65 ? "#86efac" : odds.winPct <= 35 ? "#fca5a5" : "#fde68a";
      return {
        lead: `${odds.winPct}%`,
        leadColor: toneColor,
        detail: tags.join(" · "),
        borderColor: toneColor
      };
    }
    if (tags.length === 0) return null;
    return {
      lead: "",
      leadColor: "#f6ecd5",
      detail: tags.join(" · "),
      borderColor: "#e5bf70"
    };
  }

  if (state.phase === "fortify") {
    const movable = movableArmiesForFortify(state, from);
    if (movable <= 0) return null;
    if (airMode && (state.tactical?.airCharges || 0) > 0) {
      const maxAir = Math.min(AIRLIFT_MAX_TROOPS, movable);
      return {
        lead: "Aéreo",
        leadColor: "#fde68a",
        detail: `hasta ${maxAir}`,
        borderColor: "#e5bf70"
      };
    }
    return {
      lead: "Mover",
      leadColor: "#f6ecd5",
      detail: `hasta ${movable}`,
      borderColor: currentPlayer(state)?.color?.hex || "#e5bf70"
    };
  }
  return null;
}

function refreshAimOverlay() {
  if (!state || state.paused || state.winnerId !== null) {
    clearAimOverlay();
    return;
  }
  // Si hay un combate abierto, siempre mostrar la flecha táctica entre atacante y defensor
  if (state.phase === "attack" && state.battle) {
    const activeP = currentPlayer(state);
    renderAimOverlay({
      from: state.battle.from,
      to: state.battle.to,
      phase: "attack",
      colorHex: activeP.color.hex,
      playerName: activeP.name,
      isRemote: !isMyTurn()
    });
    return;
  }
  if (!isMyTurn() && remoteAimState) {
    renderAimOverlay(remoteAimState);
    return;
  }
  if (isMyTurn() && localAimState) {
    localAimState.preview = buildTacticalAimPreview(localAimState.from, localAimState.to);
    renderAimOverlay(localAimState);
    return;
  }
  clearAimOverlay();
}

function sendAimToPeers(payload) {
  if (!isOnline() || !isMyTurn()) return;
  const key = payload ? `${payload.from || ""}>${payload.to || ""}` : "";
  const now = performance.now();
  if (key === lastAimSentKey) return;
  if (payload && now - lastAimSentAt < 85) return;
  lastAimSentKey = key;
  lastAimSentAt = now;
  if (sessionMode === "online-host") peerHost?.sendHostAim(payload);
  else if (sessionMode === "online-client") peerClient?.sendAim(payload);
}

function handleCountryHover(countryName) {
  if (!state || !isMyTurn() || state.paused || state.winnerId !== null || state.battle) return;
  if (state.phase !== "attack" && state.phase !== "fortify") {
    if (localAimState) {
      localAimState = null;
      sendAimToPeers(null);
      refreshAimOverlay();
    }
    return;
  }

  const activeP = currentPlayer(state);
  const from = state.selectedCountry;
  const isAirHover = state.phase === "fortify" && airMode && (state.tactical?.airCharges || 0) > 0;
  if (from && countryName && countryName !== from && (COUNTRIES[from]?.neighbors.includes(countryName) || isAirHover)) {
    const targetOwner = state.map[countryName]?.owner;
    const valid = (state.phase === "attack" && targetOwner !== activeP.id)
      || (state.phase === "fortify" && targetOwner === activeP.id);
    if (valid) {
      if (localAimState && localAimState.from === from && localAimState.to === countryName && localAimState.phase === state.phase) {
        return;
      }
      localAimState = {
        from,
        to: countryName,
        phase: state.phase,
        colorHex: activeP.color.hex,
        playerName: activeP.name,
        isRemote: false,
        preview: buildTacticalAimPreview(from, countryName)
      };
      sendAimToPeers({ from, to: countryName });
      refreshAimOverlay();
      return;
    }
  }

  if (localAimState) {
    localAimState = null;
    sendAimToPeers(null);
    refreshAimOverlay();
  }
}

function triggerRemoteDiceRollAnimation() {
  if (!state || !state.battle || isRollingDice) return;
  playSfx("dice");
  isRollingDice = true;
  renderSidebar();
  const attDiceEl = document.getElementById("battle-att-dice");
  const defDiceEl = document.getElementById("battle-def-dice");
  if (rollIntervalId) clearInterval(rollIntervalId);
  if (rollTimerId) clearTimeout(rollTimerId);
  rollIntervalId = setInterval(() => {
    attDiceEl.querySelectorAll(".die").forEach((el) => { el.textContent = String(rollDie()); });
    defDiceEl.querySelectorAll(".die").forEach((el) => { el.textContent = String(rollDie()); });
  }, 55);
  rollTimerId = setTimeout(() => {
    if (rollIntervalId) { clearInterval(rollIntervalId); rollIntervalId = null; }
    rollTimerId = null;
    isRollingDice = false;
    if (state) renderSidebar();
  }, 320);
}

function persistStateIfActiveSlot() {
  if (!state || sessionMode === "online-client") return;
  const authState = (sessionMode === "online-host" && peerHost) ? peerHost.getFullState() : state;
  if (!authState) return;
  if (authState.winnerId !== null) {
    if (activeSlotIdx !== null) {
      deleteSlot(activeSlotIdx);
      activeSlotIdx = null;
    }
    return;
  }
  if (activeSlotIdx !== null) {
    saveToSlot(activeSlotIdx, authState, null, {
      mode: sessionMode === "online-host" ? "online" : "local"
    });
  }
}

function playFxEvents(fxEvents = [], sfx = null) {
  for (const ev of fxEvents) {
    if (ev.type === "float") spawnFloatingText(ev.country, ev.text, ev.color);
    else if (ev.type === "flash") spawnCountryFlash(ev.country, ev.color, ev.durationMs || 380);
    else if (ev.type === "conquest") spawnConquestFX(ev.country, ev.color);
    else if (ev.type === "bounce") triggerBounce(ev.country);
    else if (ev.type === "dicePop") lastDiceRollAt = performance.now();
    else if (ev.type === "drawCard" && ev.card) {
      if (!isOnline() || ev.playerId === localPlayerId) {
        showCardDrawAnimation(ev.card, {
          playerName: ev.playerName,
          colorHex: ev.colorHex,
          emblemId: ev.emblemId
        });
        playSfx("dice");
      }
    }
  }
  if (sfx) playSfx(sfx);
}

function dispatchAction(action) {
  if (!state || !action) return;
  const allowOutOfTurn = action.type === "TOGGLE_PAUSE" || action.type === "TIMEOUT_TURN";
  if (sessionMode === "online-client") {
    if (!allowOutOfTurn && !isMyTurn()) return;
    peerClient?.sendAction(action);
    return;
  }
  if (sessionMode === "online-host") {
    if (!allowOutOfTurn && !isMyTurn()) return;
    peerHost?.sendHostAction(action);
    return;
  }
  // Modo Local Hot-seat
  const { changed, fxEvents, sfx } = applyGameAction(state, action);
  if (!changed) return;
  playFxEvents(fxEvents, sfx);
  persistStateIfActiveSlot();
  render();
}

function mustTradeBeforePlacing() {
  return state.phase === "reinforce" && currentPlayer(state).cards.length >= 5 && canTrade(currentPlayer(state).cards);
}

function renderDominanceBar() {
  const bar = document.getElementById("dominance-bar");
  if (!bar || !state) return;
  bar.innerHTML = "";
  const total = COUNTRY_NAMES.length;
  for (const pl of state.players) {
    const count = ownedCountries(state, pl.id).length;
    if (count === 0) continue;
    const pct = Math.round((count / total) * 100);
    const widthPct = (count / total) * 100;
    const seg = document.createElement("div");
    seg.className = "dom-seg";
    seg.style.width = `${widthPct}%`;
    seg.style.background = pl.color.hex;
    seg.style.color = pl.color.text;
    seg.title = `${pl.name}: ${count}/${total} países (${pct}%)`;
    const narrow = window.innerWidth <= 900;
    if (!narrow && pct >= 22) seg.textContent = `${pl.name} ${pct}%`;
    else if (pct >= (narrow ? 16 : 9)) seg.textContent = `${pct}%`;
    bar.appendChild(seg);
  }
}

function renderSidebar() {
  const activeP = currentPlayer(state);
  const myTurn = isMyTurn();
  const privateP = getPrivateViewPlayer();

  const badge = document.getElementById("current-player-badge");
  badge.innerHTML = `${emblemSvgHtml(activeP.emblemId, 18)}<span>${escapeHtml(activeP.name)}</span>`;
  badge.style.background = activeP.color.hex;
  badge.style.color = activeP.color.text;

  const phaseLabels = {
    setup1: "Inicio (1/2)",
    setup2: "Inicio (2/2)",
    reinforce: "Incorporar",
    attack: "Atacar",
    fortify: "Reagrupar"
  };
  document.getElementById("phase-pill").textContent = phaseLabels[state.phase] || state.phase;

  const statusEl = document.getElementById("status-line");
  const hintEl = document.getElementById("hint-line");
  const actionsEl = document.getElementById("phase-actions");
  actionsEl.innerHTML = "";
  const tacParts = [];
  if (state.tactical?.cannon) tacParts.push(`💣 Cañonero: ${state.tactical.cannon}`);
  if (state.tactical?.air) {
    tacParts.push((state.tactical.airCharges || 0) > 0 ? `🎈 Puente aéreo (${state.tactical.airCharges})` : "🎈 Puente aéreo usado");
  }
  const tacticalHint = tacParts.join(" · ");

  if (!myTurn) {
    statusEl.innerHTML = `Turno de <strong>${escapeHtml(activeP.name)}</strong>`;
    hintEl.textContent = currentLobby ? `Sala ${currentLobby.roomCode}` : "";
  } else {
    const mustTrade = mustTradeBeforePlacing();
    if (state.phase === "setup1" || state.phase === "setup2" || state.phase === "reinforce") {
      const remTotal = totalPendingArmies(state);
      const contEntries = Object.entries(state.continentPending || {}).filter(([, v]) => v > 0);
      if (state.phase === "reinforce" && tacticalPick) {
        fortBuildMode = false;
        statusEl.innerHTML = tacticalPick.kind === "Cañón"
          ? `Elegí un país tuyo para <strong>💣 Cañonero</strong>`
          : `Elegí un país con costa para <strong>⚓ Puerto</strong>`;
      } else if (mustTrade) {
        fortBuildMode = false;
        statusEl.innerHTML = `<strong style="color:var(--wax)">Canje obligatorio (5 cartas)</strong>`;
        hintEl.textContent = tacticalHint;
      } else if (state.phase === "reinforce" && fortBuildMode) {
        statusEl.innerHTML = `Elegí un país propio para <strong>🏰 Fuerte (-${FORT_COST})</strong>`;
        hintEl.textContent = tacticalHint;
      } else {
        let extraPills = "";
        if (contEntries.length > 0) {
          const pills = [];
          if (state.pendingArmies > 0) pills.push(`<span class="cont-pending-pill">Libres: ${state.pendingArmies}</span>`);
          for (const [cName, qty] of contEntries) {
            pills.push(`<span class="cont-pending-pill">${escapeHtml(cName)}: +${qty}</span>`);
          }
          extraPills = `<div class="cont-pending-pills">${pills.join("")}</div>`;
        }
        statusEl.innerHTML = `Ejércitos por colocar: <strong style="color:var(--wax);font-size:1.12rem;">${remTotal}</strong>${extraPills}`;
        hintEl.textContent = tacticalHint;
      }

      if (state.phase === "reinforce") {
        const fortsNow = countPlayerForts(state, activeP.id);
        const canFort = !mustTrade && !state.fortBuiltThisTurn && fortsNow < MAX_FORTS_PER_PLAYER && (state.pendingArmies || 0) >= FORT_COST;
        if (!canFort) fortBuildMode = false;
        const btnFort = document.createElement("button");
        btnFort.id = "btn-build-fort";
        btnFort.type = "button";
        btnFort.className = fortBuildMode ? "btn-brass btn-fort-active" : "btn-brass";
        btnFort.textContent = fortBuildMode ? "Cancelar Fuerte" : `🏰 Fuerte (-${FORT_COST})`;
        btnFort.title = `Fuertes activos: ${fortsNow}/${MAX_FORTS_PER_PLAYER} (máx. 1 por turno)`;
        btnFort.disabled = !canFort;
        btnFort.addEventListener("click", () => {
          fortBuildMode = !fortBuildMode;
          render();
        });
        actionsEl.appendChild(btnFort);
      } else {
        fortBuildMode = false;
      }

      const btnUndo = document.createElement("button");
      btnUndo.textContent = "Deshacer";
      btnUndo.disabled = state.undoStack.length === 0;
      btnUndo.addEventListener("click", () => {
        fortBuildMode = false;
        dispatchAction({ type: "UNDO_PLACE" });
      });
      actionsEl.appendChild(btnUndo);

      const btnNext = document.createElement("button");
      btnNext.className = "btn-olive";
      btnNext.textContent = (state.phase === "reinforce") ? "Ir a Atacar" : "Listo";
      btnNext.disabled = remTotal > 0 || mustTrade;
      btnNext.addEventListener("click", () => {
        pendingFortify = null;
        fortBuildMode = false;
        dispatchAction({ type: "FINISH_REINFORCE" });
      });
      actionsEl.appendChild(btnNext);
    } else if (state.phase === "attack") {
      statusEl.textContent = state.battle
        ? `Combate: ${state.battle.from} → ${state.battle.to}`
        : state.selectedCountry
          ? `${state.selectedCountry} (${state.map[state.selectedCountry].armies}) → elegí destino`
          : "Elegí país atacante";
      hintEl.textContent = tacticalHint;

      // Ocultar el botón de cerrar fase mientras hay un combate abierto para evitar toques accidentales
      if (!state.battle) {
        const btnEndAttack = document.createElement("button");
        btnEndAttack.className = "btn-navy";
        btnEndAttack.textContent = "Pasar a Reagrupar →";
        btnEndAttack.disabled = Boolean(state.pendingConquest) || isRollingDice;
        btnEndAttack.addEventListener("click", () => {
          if (isRollingDice) return;
          pendingFortify = null;
          dispatchAction({ type: "FINISH_ATTACK" });
        });
        actionsEl.appendChild(btnEndAttack);
      }
    } else if (state.phase === "fortify") {
      statusEl.textContent = airMode
        ? (state.selectedCountry
          ? `${state.selectedCountry} → elegí destino aéreo (hasta ${AIRLIFT_MAX_TROOPS})`
          : "Puente aéreo: elegí origen")
        : state.selectedCountry
          ? `${state.selectedCountry} (${state.map[state.selectedCountry].armies}) → elegí vecino`
          : "Reagrupar tropas";
      hintEl.textContent = tacticalHint;

      if ((state.tactical?.airCharges || 0) > 0) {
        const btnAir = document.createElement("button");
        btnAir.type = "button";
        btnAir.className = airMode ? "btn-brass btn-fort-active" : "btn-brass";
        btnAir.textContent = airMode ? "Cancelar aéreo" : `🎈 Puente aéreo (${AIRLIFT_MAX_TROOPS})`;
        btnAir.title = "Mové hasta 5 tropas a cualquier país tuyo, sin importar la distancia";
        btnAir.addEventListener("click", () => {
          airMode = !airMode;
          render();
        });
        actionsEl.appendChild(btnAir);
      } else {
        airMode = false;
      }

      const btnEndTurn = document.createElement("button");
      btnEndTurn.className = "btn-olive";
      btnEndTurn.textContent = "Terminar turno";
      btnEndTurn.addEventListener("click", () => {
        pendingFortify = null;
        dispatchAction({ type: "ADVANCE_TURN" });
      });
      actionsEl.appendChild(btnEndTurn);
    }
  }

  // Objetivo secreto (siempre del jugador local en Online, o del turno actual en Local)
  const objBox = document.getElementById("objective-box");
  if (state.secretObjectives && privateP && privateP.objective) {
    objBox.classList.remove("hidden");
    document.getElementById("btn-toggle-objective").textContent = objectiveVisible ? "Ocultar" : "Mostrar";
    const objBody = document.getElementById("objective-body");
    objBody.innerHTML = "";
    if (!objectiveVisible) {
      const hiddenDiv = document.createElement("div");
      hiddenDiv.className = "obj-hidden";
      hiddenDiv.textContent = "Oculto";
      objBody.appendChild(hiddenDiv);
    } else {
      const txtDiv = document.createElement("div");
      txtDiv.className = "obj-text";
      txtDiv.textContent = objectiveText(state, privateP);
      objBody.appendChild(txtDiv);

      const progWrap = document.createElement("div");
      progWrap.className = "obj-progress";
      for (const row of objectiveProgress(state, privateP)) {
        const chip = document.createElement("span");
        if ("have" in row) {
          const ok = row.have >= row.need;
          chip.className = "obj-chip" + (ok ? " done" : "");
          chip.textContent = `${ok ? "✔ " : ""}${row.cont} ${row.have}/${row.need}`;
        } else {
          chip.className = "obj-chip" + (row.done ? " done" : "");
          chip.textContent = row.done ? "✔ Eliminado" : "Pendiente";
        }
        progWrap.appendChild(chip);
      }
      objBody.appendChild(progWrap);
    }
  } else {
    objBox.classList.add("hidden");
  }

  // Panel de combate (activo o resumen de la última tirada al conquistar/quedar con 1 tropa)
  const battleBox = document.getElementById("battle-box");
  if (state.phase === "attack" && (state.battle || state.lastRollSummary)) {
    battleBox.classList.remove("hidden");
    const isActiveBattle = Boolean(state.battle);
    const from = isActiveBattle ? state.battle.from : state.lastRollSummary.from;
    const to = isActiveBattle ? state.battle.to : state.lastRollSummary.to;
    const lastRoll = isActiveBattle ? state.battle.lastRoll : state.lastRollSummary;
    const attNode = state.map[from];
    const defNode = state.map[to];
    const liveMods = isActiveBattle ? battleModifiers(state, from, to) : (lastRoll?.mods || {});
    const modTag = (txt, title) => `<span class="fort-battle-tag" title="${title}">${txt}</span>`;
    const attTags = [];
    if (liveMods.cannon) attTags.push(modTag("💣 +1 dado", "Cañonero: tira un dado extra y anula el Fuerte"));
    if (liveMods.pinza) attTags.push(modTag("Pinza +1", "Pinza: +1 al dado más alto"));
    if (liveMods.attEncircled) attTags.push(modTag("Cerco -1", "Cercado: -1 al dado más alto"));
    const defTags = [];
    if (liveMods.fortActive) defTags.push(modTag("🏰 +1 dado", "Fuerte: dado extra de defensa"));
    if (liveMods.fortAnnulled) defTags.push(modTag("🏰 anulado", "El Cañonero anula el Fuerte"));
    if (liveMods.defEncircled) defTags.push(modTag("Cerco -1", "Cercado: -1 al dado más alto"));
    document.getElementById("battle-att-name").innerHTML = escapeHtml(from) + attTags.join("");
    document.getElementById("battle-def-name").innerHTML = escapeHtml(to) + defTags.join("");
    document.getElementById("battle-att-armies").textContent = `${attNode.armies} ejérc.`;
    document.getElementById("battle-def-armies").textContent = `${defNode.armies} ejérc.`;

    const attDiceEl = document.getElementById("battle-att-dice");
    const defDiceEl = document.getElementById("battle-def-dice");
    attDiceEl.innerHTML = "";
    defDiceEl.innerHTML = "";
    const resMsg = document.getElementById("battle-result-msg");
    if (isActiveBattle && isRollingDice) {
      const attCount = Math.min(3, attNode.armies - 1);
      const defCount = Math.min(3, defNode.armies);
      for (let i = 0; i < attCount; i++) {
        const span = document.createElement("span");
        span.className = "die rolling";
        span.textContent = String(rollDie());
        attDiceEl.appendChild(span);
      }
      for (let i = 0; i < defCount; i++) {
        const span = document.createElement("span");
        span.className = "die rolling";
        span.textContent = String(rollDie());
        defDiceEl.appendChild(span);
      }
      resMsg.textContent = "Tirando dados...";
    } else if (lastRoll) {
      const popCls = (performance.now() - lastDiceRollAt < 320) ? " pop" : "";
      lastRoll.attDice.forEach((d, idx) => {
        const span = document.createElement("span");
        span.className = "die" + (lastRoll.pairs[idx] === "att" ? " win" : lastRoll.pairs[idx] === "def" ? " lose" : "") + popCls;
        span.textContent = d;
        attDiceEl.appendChild(span);
      });
      lastRoll.defDice.forEach((d, idx) => {
        const span = document.createElement("span");
        span.className = "die" + (lastRoll.pairs[idx] === "def" ? " win" : lastRoll.pairs[idx] === "att" ? " lose" : "") + popCls;
        span.textContent = d;
        defDiceEl.appendChild(span);
      });
      const prefix = (!isActiveBattle && lastRoll.conquered) ? "¡Conquistado! · " : "Última tirada: ";
      resMsg.textContent = `${prefix}Atq -${lastRoll.attLosses}, Def -${lastRoll.defLosses}`;
    } else {
      resMsg.textContent = "";
    }

    const oddsEl = document.getElementById("battle-odds");
    if (oddsEl) {
      if (isActiveBattle && state.showOdds !== false && attNode.armies >= 2 && defNode.armies >= 1) {
        const odds = computeBattleOdds(attNode.armies, defNode.armies, battleModifiers(state, from, to));
        const tone = odds.winPct >= 65 ? "good" : odds.winPct <= 35 ? "bad" : "mid";
        oddsEl.innerHTML = `<span class="odds-pct ${tone}">Conquista: ${odds.winPct}%</span> <span class="odds-exp">· Tirada: Atq -${odds.expAttLoss} / Def -${odds.expDefLoss}</span>`;
        oddsEl.classList.remove("hidden");
      } else {
        oddsEl.classList.add("hidden");
      }
    }

    const canRoll = isActiveBattle && myTurn && !isRollingDice && attNode.armies >= 2 && defNode.armies >= 1;
    document.getElementById("btn-roll-dice").disabled = !canRoll;
    document.getElementById("btn-attack-all").disabled = !canRoll;
    document.getElementById("btn-cancel-attack").disabled = !myTurn || isRollingDice;
  } else {
    battleBox.classList.add("hidden");
  }

  // Cartas (propias en Online, del turno en Local)
  const myCards = privateP ? privateP.cards : [];
  document.getElementById("cards-count").textContent = myCards.length;
  const cardsList = document.getElementById("cards-list");
  cardsList.innerHTML = "";
  if (myCards.length === 0) {
    const empty = document.createElement("span");
    empty.style.cssText = "font-size:0.8rem;color:var(--ink-muted)";
    empty.textContent = "Sin cartas";
    cardsList.appendChild(empty);
  } else {
    for (const c of myCards) {
      const sym = cardSymbol(c);
      const chip = document.createElement("span");
      chip.className = "card-chip with-art";
      const labelTxt = (c && typeof c === "object" && c.country)
        ? `${c.country}`
        : sym;
      chip.title = (c && typeof c === "object" && c.country) ? `${c.country} · ${sym}` : sym;
      chip.innerHTML = `${cardArtSvgHtml(sym, 26)}<span>${escapeHtml(labelTxt)}</span>`;

      if (
        c && typeof c === "object" && c.country &&
        myTurn && state.phase === "reinforce" &&
        !c.bonusClaimed &&
        state.map[c.country]?.owner === privateP.id
      ) {
        const btnB = document.createElement("button");
        btnB.type = "button";
        btnB.className = "btn-olive card-bonus-btn";
        btnB.textContent = "+2";
        btnB.title = `Cobrar +2 ejércitos en ${c.country}`;
        btnB.addEventListener("click", () => dispatchAction({ type: "CLAIM_CARD_BONUS", cardId: c.id }));
        chip.appendChild(btnB);
      } else if (c && typeof c === "object" && c.bonusClaimed) {
        const mark = document.createElement("span");
        mark.style.cssText = "margin-left:3px;font-size:0.72rem;color:var(--olive);font-weight:800;";
        mark.textContent = "✓";
        mark.title = "Bono +2 cobrado";
        chip.appendChild(mark);
      }
      cardsList.appendChild(chip);
    }
  }
  const nextVal = tradeValueForCount(privateP ? privateP.tradesDone : 0);
  document.getElementById("trade-info").textContent = `Próx. canje: +${nextVal}`;
  const tOpts = (myTurn && state.phase === "reinforce") ? tradeOptions(myCards) : [];
  const canTradeNow = tOpts.length > 0;
  const tradeBox = document.getElementById("trade-options");
  tradeBox.innerHTML = "";
  const TRADE_LABELS = {
    "Cañón": ["💣 Asedio", "3 Cañones: un país tuyo ataca con +1 dado y anula Fuertes este turno"],
    "Barco": ["⚓ Puerto", "3 Barcos: un país con costa pasa a Puerto (+1 tropa por turno, máx. 2)"],
    "Globo": ["🎈 Aéreo", "3 Globos: mové hasta 5 tropas a cualquier país tuyo y reforzá países cercados"],
    "Mixto": ["🎴 +2", "3 distintas: +2 tropas extra"]
  };
  if (tacticalPick) {
    const btnCancelPick = document.createElement("button");
    btnCancelPick.type = "button";
    btnCancelPick.textContent = "Cancelar";
    btnCancelPick.addEventListener("click", () => { tacticalPick = null; render(); });
    tradeBox.appendChild(btnCancelPick);
  } else if (tOpts.length === 0) {
    const btnNone = document.createElement("button");
    btnNone.type = "button";
    btnNone.className = "btn-navy";
    btnNone.textContent = "Canjear";
    btnNone.disabled = true;
    tradeBox.appendChild(btnNone);
  } else {
    for (const o of tOpts) {
      const [label, tip] = TRADE_LABELS[o.kind] || [o.kind, ""];
      const btnT = document.createElement("button");
      btnT.type = "button";
      btnT.className = "btn-navy";
      btnT.textContent = label;
      btnT.title = tip;
      btnT.addEventListener("click", () => {
        if (!isMyTurn()) return;
        const needsPick = o.kind === "Cañón" ||
          (o.kind === "Barco" && countPlayerPorts(state, privateP.id) < MAX_PORTS_PER_PLAYER);
        if (needsPick) {
          tacticalPick = { kind: o.kind };
          fortBuildMode = false;
          render();
        } else {
          dispatchAction({ type: "TRADE_CARDS", kind: o.kind });
        }
      });
      tradeBox.appendChild(btnT);
    }
  }

  // Actualizar pestaña móvil de Cartas y estado de canje obligatorio
  const sidebarEl = document.getElementById("sidebar");
  const mustTradeActive = myTurn && mustTradeBeforePlacing();
  if (sidebarEl) sidebarEl.classList.toggle("has-must-trade", mustTradeActive);
  const mobCardsTab = document.getElementById("mob-tab-cards");
  if (mobCardsTab) {
    mobCardsTab.textContent = myCards.length > 0 ? `🃏 Cartas (${myCards.length})` : "🃏 Cartas";
    const hasBonusReady = Boolean(
      myTurn && state.phase === "reinforce" &&
      myCards.some((c) => c && typeof c === "object" && c.country && !c.bonusClaimed && state.map[c.country]?.owner === privateP?.id)
    );
    mobCardsTab.classList.toggle("has-alert", canTradeNow || hasBonusReady);
  }

  // En móvil: cambiar automáticamente a la pestaña Turno al abrirse un combate o al empezar tu turno
  const nowHasBattle = Boolean(state.phase === "attack" && state.battle);
  if ((nowHasBattle && !hadActiveBattle) || (myTurn && lastRenderedTurnId !== activeP.id)) {
    setMobileTab("actions");
    if (nowHasBattle && sidebarEl) {
      requestAnimationFrame(() => { sidebarEl.scrollTop = 0; });
    }
  }
  hadActiveBattle = nowHasBattle;
  lastRenderedTurnId = activeP.id;

  // Tabla de jugadores
  const viewerId = isOnline() ? localPlayerId : activeP.id;
  const fogActive = Boolean(state.fogOfWar && state.winnerId === null);
  const tbody = document.getElementById("players-tbody");
  tbody.innerHTML = "";
  for (const pl of state.players) {
    const tr = document.createElement("tr");
    if (pl.id === activeP.id) tr.classList.add("active-row");
    if (pl.eliminated) tr.classList.add("dead-row");
    const cCount = ownedCountries(state, pl.id).length;
    const hideArmies = fogActive && viewerId !== null && pl.id !== viewerId;
    const aCount = hideArmies ? "?" : totalArmies(state, pl.id);
    const meMark = isOnline() && pl.id === localPlayerId ? " (Vos)" : "";
    const seatInfo = isOnline() && currentLobby
      ? currentLobby.seats.find((s) => s.seatId === pl.id)
      : null;
    const offlineHtml = seatInfo && !seatInfo.connected
      ? `<span class="seat-offline-tag">${seatInfo.claimable ? "🔓 Libre" : "🔴 Desc."}</span>`
      : "";
    const chessClockHtml = (state.clock && state.clock.mode === "chess")
      ? ` <span id="player-clock-${pl.id}" class="player-chess-clock${!state.paused && pl.id === activeP.id ? " running" : ""}">${formatClockMs(pl.id === activeP.id ? getActiveRemainingMs(state.clock, pl.id) : (state.clock.remainingByPlayer?.[pl.id] ?? 0))}</span>`
      : "";
    tr.innerHTML = `
      <td class="player-name-cell">${emblemSvgHtml(pl.emblemId, 15)} <span class="mini-dot" style="background:${pl.color.hex}"></span>${escapeHtml(pl.name)}${meMark}${chessClockHtml}${offlineHtml}</td>
      <td>${cCount}</td>
      <td>${aCount}</td>
      <td>${pl.cards.length}</td>
    `;
    if (sessionMode === "online-host" && seatInfo && !seatInfo.isHost && !seatInfo.connected) {
      const btnRel = document.createElement("button");
      btnRel.type = "button";
      btnRel.className = "btn-brass btn-release-seat";
      btnRel.textContent = seatInfo.claimable ? "🔒" : "🔓";
      btnRel.title = seatInfo.claimable
        ? "Bloquear asiento nuevamente"
        : "Liberar asiento para que el jugador entre desde otro dispositivo (ej. celular)";
      btnRel.addEventListener("click", () => peerHost?.releaseSeat(seatInfo.seatId));
      tr.querySelector(".player-name-cell").appendChild(btnRel);
    }
    tbody.appendChild(tr);
  }

  // Log
  const logList = document.getElementById("log-list");
  logList.innerHTML = "";
  for (const entry of state.log.slice(0, 15)) {
    const li = document.createElement("li");
    li.textContent = entry;
    logList.appendChild(li);
  }

  const slotTag = (sessionMode !== "online-client" && activeSlotIdx !== null) ? ` · Slot ${activeSlotIdx + 1}` : "";
  const fogTag = state.fogOfWar ? " · 🌫 Niebla" : "";
  const extraTag = isOnline()
    ? `${currentLobby ? ` · Sala ${currentLobby.roomCode}` : " · Online"}${slotTag}${fogTag}`
    : `${slotTag}${fogTag}`;
  document.getElementById("goal-tag").textContent = `Meta: ${state.winTarget} países${extraTag}`;
  document.getElementById("btn-save-menu").textContent = sessionMode === "online-client" ? "Salir de sala" : "Guardar / Menú";
}

function updateFortifyPreview() {
  if (!pendingFortify || !state) return;
  const { from, to, amount } = pendingFortify;
  const fromAfter = state.map[from].armies - amount;
  const toAfter = state.map[to].armies + amount;
  document.getElementById("fortify-val").textContent = String(amount);
  document.getElementById("fortify-preview").textContent =
    `${from} queda con ${fromAfter} · ${to} pasa a ${toAfter}`;
}

function updateDocumentTitle() {
  if (state && state.winnerId === null && isOnline() && isMyTurn()) {
    document.title = "⚔ Tu turno · Territoria";
  } else {
    document.title = "Territoria";
  }
}

function render() {
  if (!state) return;
  syncTransientUIWithState(state);
  document.body.classList.add("in-game");
  const wasHidden = document.getElementById("game-screen").classList.contains("hidden");
  document.getElementById("landing-screen").classList.add("hidden");
  document.getElementById("lobby-screen").classList.add("hidden");
  document.getElementById("game-screen").classList.remove("hidden");
  if (wasHidden) {
    requestAnimationFrame(() => resetMapCamera());
  }
  setInGameAudio(true);
  updateDocumentTitle();
  renderDominanceBar();
  renderClockBadge();
  updateMuteButton();
  const viewerId = isOnline() ? localPlayerId : currentPlayer(state).id;
  renderMap(state, handleCountryClick, handleCountryHover, {
    viewerId,
    onCountryRightClick: handleCountryRightClick,
    fortBuildMode: isMyTurn() && fortBuildMode,
    tacticalPick: isMyTurn() ? tacticalPick : null,
    airMode: isMyTurn() && airMode,
    isMyTurn: isMyTurn()
  });
  refreshAimOverlay();
  renderSidebar();
  renderGameModals(state, {
    sessionMode,
    pendingFortify: isMyTurn() ? pendingFortify : null,
    saveModalOpen: sessionMode !== "online-client" && saveModalOpen,
    selectedSaveSlot,
    onSelectSaveSlot: (idx) => {
      selectedSaveSlot = idx;
      const slots = loadSlots();
      const nameInput = document.getElementById("save-slot-name");
      delete nameInput.dataset.dirty;
      nameInput.value = slots[idx]?.name || `Partida ${idx + 1}`;
      render();
    },
    onConfirmConquestMove: (amount) => {
      if (!isMyTurn()) return;
      dispatchAction({ type: "CONFIRM_CONQUEST", amount });
    },
    onUpdateFortifyPreview: updateFortifyPreview
  });
  startClockLoop();
}

function handleRollDiceClick() {
  if (!isMyTurn() || isRollingDice || !state || state.paused || !state.battle || state.pendingConquest) return;
  const { from, to } = state.battle;
  const attCount = Math.min(3, state.map[from].armies - 1);
  const defCount = Math.min(3, state.map[to].armies);
  if (attCount <= 0 || defCount <= 0) return;

  if (sessionMode === "online-host") peerHost?.sendHostDiceRolling({ from, to, attCount, defCount });
  else if (sessionMode === "online-client") peerClient?.sendDiceRolling({ from, to, attCount, defCount });

  playSfx("dice");
  isRollingDice = true;
  renderSidebar();

  const attDiceEl = document.getElementById("battle-att-dice");
  const defDiceEl = document.getElementById("battle-def-dice");
  const tickFaces = () => {
    attDiceEl.querySelectorAll(".die").forEach((el) => { el.textContent = String(rollDie()); });
    defDiceEl.querySelectorAll(".die").forEach((el) => { el.textContent = String(rollDie()); });
  };
  rollIntervalId = setInterval(tickFaces, 55);
  rollTimerId = setTimeout(() => {
    if (rollIntervalId) { clearInterval(rollIntervalId); rollIntervalId = null; }
    rollTimerId = null;
    isRollingDice = false;
    lastDiceRollAt = performance.now();
    dispatchAction({ type: "ROLL_ONCE" });
  }, 240);
}

function handleCountryClick(countryName, shiftKey) {
  if (!state || !isMyTurn() || state.paused || state.winnerId !== null || state.showHandoff || state.pendingConquest || saveModalOpen) return;
  if (state.phase === "fortify" && pendingFortify) return;
  if (state.phase === "attack" && state.battle && isRollingDice) return;

  const p = currentPlayer(state);
  const node = state.map[countryName];
  if (!node) return;

  if (state.phase === "setup1" || state.phase === "setup2" || state.phase === "reinforce") {
    if (state.phase === "reinforce" && tacticalPick) {
      if (node.owner !== p.id) return;
      const kind = tacticalPick.kind;
      if (kind === "Barco") {
        if (!isCoastal(countryName)) { showToast(`${countryName} no tiene costa`, "warn"); return; }
        if (node.port) { showToast(`${countryName} ya es Puerto`, "warn"); return; }
        if (node.fort) { showToast(`${countryName} tiene un Fuerte`, "warn"); return; }
      }
      tacticalPick = null;
      dispatchAction({ type: "TRADE_CARDS", kind, country: countryName });
      return;
    }
    if (node.owner === p.id) {
      if (mustTradeBeforePlacing()) {
        showToast("Tenés 5 cartas: tocá Canjear antes de colocar tropas", "warn");
        return;
      }
      if (state.phase === "reinforce" && fortBuildMode) {
        if (node.fort) {
          showToast(`${countryName} ya tiene un Fuerte`, "warn");
          return;
        }
        if (node.port) {
          showToast(`${countryName} es un Puerto`, "warn");
          return;
        }
        fortBuildMode = false;
        dispatchAction({ type: "BUILD_FORT", country: countryName });
        return;
      }
      // Si solo quedan ejércitos obligatorios de continente, avisar si toca un país de otro continente
      const cont = COUNTRIES[countryName]?.continent;
      const contAvail = (cont && state.continentPending?.[cont]) || 0;
      const freeAvail = state.pendingArmies || 0;
      if (freeAvail <= 0 && contAvail <= 0) {
        const pendingConts = Object.entries(state.continentPending || {})
          .filter(([, qty]) => qty > 0)
          .map(([cName, qty]) => `${cName} (+${qty})`);
        if (pendingConts.length > 0) {
          showToast(`Bono obligatorio pendiente en ${pendingConts.join(", ")}`, "warn");
        }
        return;
      }
      if (!canReceiveReinforcements(state, countryName)) {
        showToast("País cercado: no recibe refuerzos", "warn");
        return;
      }
      dispatchAction({ type: "PLACE_ARMY", country: countryName, amount: shiftKey ? 5 : 1 });
    }
    return;
  }

  if (state.phase === "attack") {
    if (node.owner === p.id) {
      if (state.selectedCountry === countryName) {
        dispatchAction({ type: "SELECT_COUNTRY", country: null });
      } else if (node.armies >= 2) {
        dispatchAction({ type: "SELECT_COUNTRY", country: countryName });
      } else if (state.selectedCountry) {
        dispatchAction({ type: "SELECT_COUNTRY", country: null });
      }
      return;
    }
    if (state.selectedCountry && COUNTRIES[state.selectedCountry].neighbors.includes(countryName)) {
      if (state.map[state.selectedCountry].armies >= 2) {
        dispatchAction({ type: "START_BATTLE", from: state.selectedCountry, to: countryName });
      }
    }
    return;
  }

  if (state.phase === "fortify") {
    if (node.owner !== p.id) return;
    if (!state.selectedCountry) {
      if (movableArmiesForFortify(state, countryName) >= 1) dispatchAction({ type: "SELECT_COUNTRY", country: countryName });
      return;
    }
    if (state.selectedCountry === countryName) {
      dispatchAction({ type: "SELECT_COUNTRY", country: null });
      return;
    }
    if (airMode && (state.tactical?.airCharges || 0) > 0) {
      const maxAir = Math.min(AIRLIFT_MAX_TROOPS, movableArmiesForFortify(state, state.selectedCountry));
      if (maxAir <= 0) return;
      if (maxAir === 1) {
        airMode = false;
        dispatchAction({ type: "FORTIFY_MOVE", from: state.selectedCountry, to: countryName, amount: 1, air: true });
        return;
      }
      pendingFortify = { from: state.selectedCountry, to: countryName, maxMove: maxAir, amount: maxAir, air: true };
      render();
      return;
    }
    if (COUNTRIES[state.selectedCountry].neighbors.includes(countryName)) {
      const maxMove = movableArmiesForFortify(state, state.selectedCountry);
      if (maxMove <= 0) return;
      if (shiftKey) {
        dispatchAction({ type: "FORTIFY_MOVE", from: state.selectedCountry, to: countryName, amount: Math.min(5, maxMove) });
        return;
      }
      if (maxMove === 1) {
        dispatchAction({ type: "FORTIFY_MOVE", from: state.selectedCountry, to: countryName, amount: 1 });
        return;
      }
      pendingFortify = { from: state.selectedCountry, to: countryName, maxMove, amount: 1 };
      render();
      return;
    }
    if (movableArmiesForFortify(state, countryName) >= 1) dispatchAction({ type: "SELECT_COUNTRY", country: countryName });
  }
}

function handleCountryRightClick(countryName, shiftKey) {
  if (!state || !isMyTurn() || state.paused || state.winnerId !== null || state.showHandoff || state.pendingConquest || saveModalOpen) return;
  if (state.phase === "fortify" && pendingFortify) return;
  if (state.phase === "attack" && state.battle && isRollingDice) return;
  const p = currentPlayer(state);

  if (state.phase === "setup1" || state.phase === "setup2" || state.phase === "reinforce") {
    if (tacticalPick) {
      tacticalPick = null;
      render();
      return;
    }
    if (fortBuildMode) {
      fortBuildMode = false;
      render();
      return;
    }
    if (countryName && state.map[countryName]?.owner === p.id) {
      dispatchAction({ type: "REMOVE_PLACED_ARMY", country: countryName, amount: shiftKey ? 5 : 1 });
    }
    return;
  }

  if (state.phase === "attack") {
    if (state.battle) {
      dispatchAction({ type: "CANCEL_BATTLE" });
    } else if (state.selectedCountry) {
      dispatchAction({ type: "SELECT_COUNTRY", country: null });
    }
    return;
  }

  if (state.phase === "fortify") {
    if (airMode) {
      airMode = false;
      render();
      return;
    }
    if (state.selectedCountry) {
      dispatchAction({ type: "SELECT_COUNTRY", country: null });
    }
  }
}

// ==================== ARRANQUE, LOBBY Y EVENTOS ====================

migrateLegacySaveIfNeeded();
bindMapLeaveListener();
updateMuteButton();
initSettingsModal();
initFeedbackUI();

function returnToLanding(alertTitle = null, alertMsg = null, clearRoomMemory = true) {
  setInGameAudio(false);
  clearTransientUI();
  destroyNetwork();
  if (clearRoomMemory) clearRememberedRoom();
  closeConfirmModal(false);
  document.getElementById("reconnect-overlay")?.classList.add("hidden");
  document.getElementById("handoff-overlay").classList.add("hidden");
  document.getElementById("conquer-modal").classList.add("hidden");
  document.getElementById("fortify-modal").classList.add("hidden");
  document.getElementById("save-slot-modal").classList.add("hidden");
  document.getElementById("pause-overlay").classList.add("hidden");
  document.getElementById("victory-modal").classList.add("hidden");
  state = null;
  activeSlotIdx = null;
  updateDocumentTitle();
  landing.show();
  if (alertTitle && alertMsg) landing.showNetAlert(alertTitle, alertMsg);
}

function transitionMatchToLobby(lob, isHost) {
  setInGameAudio(false);
  clearTransientUI();
  if (activeSlotIdx !== null) {
    deleteSlot(activeSlotIdx);
    activeSlotIdx = null;
  }
  closeConfirmModal(false);
  document.getElementById("reconnect-overlay")?.classList.add("hidden");
  document.getElementById("handoff-overlay").classList.add("hidden");
  document.getElementById("conquer-modal").classList.add("hidden");
  document.getElementById("fortify-modal").classList.add("hidden");
  document.getElementById("save-slot-modal").classList.add("hidden");
  document.getElementById("pause-overlay").classList.add("hidden");
  document.getElementById("victory-modal").classList.add("hidden");
  state = null;
  currentLobby = lob;
  updateDocumentTitle();
  lobbyUI.show();
  lobbyUI.render(lob, { isHost, mySeatId: localPlayerId });
  showToast("Sala lista para la revancha", "ok");
}

function startOnlineHost(profile, resumeState = null, slotIdx = null) {
  clearTransientUI();
  destroyNetwork();
  sessionMode = "online-host";
  activeSlotIdx = slotIdx;
  objectiveVisible = true;
  lobbyUI.show();

  peerHost = createPeerHost({
    profile,
    token: playerToken,
    resumeState,
    onStatus: (kind, text) => lobbyUI.setStatus(kind, text),
    onLobbyChange: (lob) => {
      currentLobby = lob;
      localPlayerId = peerHost ? peerHost.getHostSeatId() : 0;
      if (!state) lobbyUI.render(lob, { isHost: true, mySeatId: localPlayerId });
      else renderSidebar();
    },
    onGameState: (filteredState, fxEvents, sfx) => {
      const prevState = state;
      const isFirst = !state;
      state = filteredState;
      localPlayerId = peerHost ? peerHost.getHostSeatId() : 0;
      syncTransientUIWithState(state, prevState);
      if (isFirst) objectiveVisible = true;
      remoteAimState = null;
      localAimState = null;
      persistStateIfActiveSlot();
      playFxEvents(fxEvents, sfx);
      render();
      if (isFirst && filteredState.phase === "setup1" && filteredState.setupStepCount === 0) {
        showInitialDealAnimation(filteredState);
      }
    },
    onReturnToLobby: (lob) => {
      transitionMatchToLobby(lob, true);
    },
    onAimUpdate: (aim) => {
      remoteAimState = aim ? { ...aim, isRemote: true } : null;
      refreshAimOverlay();
    },
    onDiceRolling: () => {
      triggerRemoteDiceRollAnimation();
    },
    onReaction: (payload) => {
      if (payload) {
        showReactionBubble(payload);
        if (payload.playerId !== localPlayerId) playSfx("reaction");
      }
    },
    onError: (msg) => returnToLanding("Error al crear sala", msg)
  });
  if (peerHost) localPlayerId = peerHost.getHostSeatId();
}

const lobbyUI = initLobby({
  onLeave: () => returnToLanding(),
  onUpdateRules: (partial) => peerHost?.updateRules(partial),
  onUpdateMySeat: (partial) => {
    if (sessionMode === "online-host") peerHost?.updateHostSeat(partial);
    else if (sessionMode === "online-client") peerClient?.updateSeat(partial);
  },
  onKickSeat: (seatId) => peerHost?.kickSeat(seatId),
  onStartGame: () => peerHost?.startGame()
});

const landing = initLanding({
  onStartLocal: (playerConfigs, winTarget, useSecret, localOpts = {}) => {
    clearTransientUI();
    destroyNetwork();
    sessionMode = "local";
    localPlayerId = null;
    activeSlotIdx = null;
    objectiveVisible = false;
    state = createGameState(playerConfigs, winTarget, useSecret, {
      online: false,
      clock: localOpts.clock || null,
      fortifyMode: localOpts.fortifyMode || "free",
      continentBonusMode: localOpts.continentBonusMode || "free",
      showOdds: localOpts.showOdds !== false,
      fogOfWar: Boolean(localOpts.fogOfWar)
    });
    render();
    showInitialDealAnimation(state);
  },
  onLoadSlot: (slotIdx) => {
    const slots = loadSlots();
    const slot = slots[slotIdx];
    if (!slot || !slot.state) return;
    clearTransientUI();
    destroyNetwork();
    sessionMode = "local";
    localPlayerId = null;
    activeSlotIdx = slotIdx;
    objectiveVisible = false;
    state = slot.state;
    state.online = false;
    render();
  },
  onHostSlot: (slotIdx) => {
    const slots = loadSlots();
    const slot = slots[slotIdx];
    if (!slot || !slot.state) return;
    startOnlineHost(loadProfile(), slot.state, slotIdx);
  },
  onCreateOnline: (profile) => {
    startOnlineHost(profile, null, null);
  },
  onJoinOnline: (rawCode, profile) => joinOnlineRoom(rawCode, profile)
});

function joinOnlineRoom(rawCode, profile) {
  const code = normalizeRoomCode(rawCode);
  if (!code) return;
  clearTransientUI();
  destroyNetwork();
  sessionMode = "online-client";
  objectiveVisible = true;
  lobbyUI.show();
  document.getElementById("lobby-room-code").textContent = code;

  peerClient = createPeerClient({
    roomCode: code,
    profile,
    token: playerToken,
    onStatus: (kind, text) => lobbyUI.setStatus(kind, text),
    onWelcome: (seatId, lob) => {
      localPlayerId = seatId;
      currentLobby = lob;
      rememberActiveRoom(code, true);
      if (!state) lobbyUI.render(lob, { isHost: false, mySeatId: seatId });
    },
    onLobbyChange: (lob) => {
      currentLobby = lob;
      if (!state) lobbyUI.render(lob, { isHost: false, mySeatId: localPlayerId });
      else renderSidebar();
    },
    onReturnToLobby: (lob) => {
      transitionMatchToLobby(lob, false);
    },
    onGameState: (filteredState, fxEvents, sfx) => {
      const prevState = state;
      const isFirst = !state;
      state = filteredState;
      syncTransientUIWithState(state, prevState);
      if (isFirst) objectiveVisible = true;
      remoteAimState = null;
      localAimState = null;
      if (filteredState.winnerId !== null) {
        // Si terminó la partida y recarga la pestaña después, no forzar reconexión automática
        rememberActiveRoom(code, false);
      } else {
        rememberActiveRoom(code, true);
      }
      saveClientBackup(code, localPlayerId, filteredState);
      playFxEvents(fxEvents, sfx);
      render();
      if (isFirst && filteredState.phase === "setup1" && filteredState.setupStepCount === 0) {
        showInitialDealAnimation(filteredState);
      }
    },
    onAimUpdate: (aim) => {
      remoteAimState = aim ? { ...aim, isRemote: true } : null;
      refreshAimOverlay();
    },
    onDiceRolling: () => {
      triggerRemoteDiceRollAnimation();
    },
    onClockSync: (clockSnap) => {
      if (!state || !clockSnap) return;
      state.clock = clockSnap;
      renderClockBadge();
    },
    onReaction: (payload) => {
      if (payload) {
        showReactionBubble(payload);
        if (payload.playerId !== localPlayerId) playSfx("reaction");
      }
    },
    onReconnecting: (attempt, maxAttempts) => {
      const ov = document.getElementById("reconnect-overlay");
      const title = document.getElementById("reconnect-title");
      const txt = document.getElementById("reconnect-status-text");
      if (title) title.textContent = "Reconectando...";
      if (txt) txt.textContent = `Restableciendo conexión con la sala ${code} (${attempt}/${maxAttempts})...`;
      ov?.classList.remove("hidden");
    },
    onReconnected: () => {
      document.getElementById("reconnect-overlay")?.classList.add("hidden");
      showToast("Conexión restablecida", "ok");
    },
    onReconnectExhausted: (msg) => {
      const ov = document.getElementById("reconnect-overlay");
      const title = document.getElementById("reconnect-title");
      const txt = document.getElementById("reconnect-status-text");
      if (title) title.textContent = "Conexión en espera";
      if (txt) txt.textContent = `${msg} Tocá "Reintentar ahora" para volver a tu asiento sin perder la partida.`;
      ov?.classList.remove("hidden");
    },
    onRejected: (msg) => returnToLanding("No se pudo entrar a la sala", msg, true),
    onDisconnected: (msg) => returnToLanding(
      "Desconectado de la sala",
      `${msg} Se guardó una copia de respaldo local en tu navegador por si necesitás reconectar.`,
      false
    )
  });
}

document.getElementById("handoff-overlay").addEventListener("click", () => {
  if (!state) return;
  objectiveVisible = false;
  dispatchAction({ type: "DISMISS_HANDOFF" });
});

document.getElementById("btn-mute").addEventListener("click", toggleMute);
document.getElementById("btn-pause").addEventListener("click", () => {
  if (!state || state.winnerId !== null) return;
  dispatchAction({ type: "TOGGLE_PAUSE" });
});
document.getElementById("btn-pause-resume").addEventListener("click", () => {
  if (!state || !state.paused) return;
  dispatchAction({ type: "TOGGLE_PAUSE" });
});

document.getElementById("btn-toggle-objective").addEventListener("click", () => {
  if (!state) return;
  objectiveVisible = !objectiveVisible;
  renderSidebar();
});

document.getElementById("btn-cards-help")?.addEventListener("click", () => {
  document.getElementById("cards-help-box")?.classList.toggle("hidden");
});

// Pestañas móviles del panel lateral y toggle de reacciones en horizontal
document.querySelectorAll(".mob-tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.dataset.tab) setMobileTab(btn.dataset.tab);
  });
});

document.getElementById("btn-mob-reactions")?.addEventListener("click", () => {
  document.getElementById("reactions-bar")?.classList.toggle("mob-reactions-open");
});

document.getElementById("card-draw-overlay")?.addEventListener("click", () => {
  hideCardDrawOverlay();
});

initReactionsBar((reactionId) => {
  if (!state || state.winnerId !== null) return;
  if (sessionMode === "online-host") {
    peerHost?.sendHostReaction(reactionId);
  } else if (sessionMode === "online-client") {
    peerClient?.sendReaction(reactionId);
  } else {
    const p = currentPlayer(state);
    showReactionBubble({
      reactionId,
      playerName: p.name,
      colorHex: p.color.hex,
      emblemId: p.emblemId
    });
  }
});

document.getElementById("btn-roll-dice").addEventListener("click", handleRollDiceClick);
document.getElementById("btn-attack-all").addEventListener("click", () => {
  if (!isMyTurn() || isRollingDice || !state?.battle || state?.pendingConquest) return;
  playSfx("dice");
  dispatchAction({ type: "ATTACK_ALL" });
});
document.getElementById("btn-cancel-attack").addEventListener("click", () => {
  if (!isMyTurn() || isRollingDice) return;
  dispatchAction({ type: "CANCEL_BATTLE" });
});

document.getElementById("fortify-slider").addEventListener("input", (e) => {
  if (!pendingFortify) return;
  pendingFortify.amount = Number(e.target.value) || 1;
  updateFortifyPreview();
});

function setFortifyAmount(val) {
  if (!pendingFortify) return;
  const clamped = Math.max(1, Math.min(pendingFortify.maxMove, val));
  pendingFortify.amount = clamped;
  document.getElementById("fortify-slider").value = String(clamped);
  updateFortifyPreview();
}

document.getElementById("btn-fortify-one").addEventListener("click", () => setFortifyAmount(1));
document.getElementById("btn-fortify-half").addEventListener("click", () => {
  if (pendingFortify) setFortifyAmount(Math.max(1, Math.floor(pendingFortify.maxMove / 2)));
});
document.getElementById("btn-fortify-max").addEventListener("click", () => {
  if (pendingFortify) setFortifyAmount(pendingFortify.maxMove);
});
document.getElementById("btn-fortify-cancel").addEventListener("click", () => {
  pendingFortify = null;
  render();
});
document.getElementById("btn-fortify-confirm").addEventListener("click", () => {
  if (!pendingFortify) return;
  const { from, to, amount, air } = pendingFortify;
  pendingFortify = null;
  if (air) airMode = false;
  dispatchAction({ type: "FORTIFY_MOVE", from, to, amount, air: Boolean(air) });
});



// Guardar / Menú (Local y Host Online) o Salir de sala (Invitado Online)
document.getElementById("btn-save-menu").addEventListener("click", async () => {
  if (!state || isRollingDice) return;
  if (sessionMode === "online-client") {
    const ok = await askConfirm({
      title: "Salir de la sala",
      message: "¿Salir de la sala online? Podés volver a entrar con el mismo código para recuperar tu asiento.",
      confirmText: "Salir",
      confirmClass: "btn-wax"
    });
    if (ok) returnToLanding();
    return;
  }
  selectedSaveSlot = activeSlotIdx !== null ? activeSlotIdx : findFirstFreeSlot();
  const nameInput = document.getElementById("save-slot-name");
  delete nameInput.dataset.dirty;
  saveModalOpen = true;
  render();
});

document.getElementById("save-slot-name").addEventListener("input", (e) => {
  e.target.dataset.dirty = "1";
});

function getSaveableState() {
  if (sessionMode === "online-host" && peerHost) {
    return peerHost.getFullState() || state;
  }
  return state;
}

document.getElementById("btn-save-stay").addEventListener("click", () => {
  const toSave = getSaveableState();
  if (!toSave) return;
  const customName = document.getElementById("save-slot-name").value;
  const res = saveToSlot(selectedSaveSlot, toSave, customName, {
    mode: sessionMode === "online-host" ? "online" : "local"
  });
  if (!res?.ok) {
    landing.showNetAlert("Espacio lleno", "No se pudo guardar en el navegador. Borrá un slot viejo e intentá de nuevo.");
    return;
  }
  activeSlotIdx = selectedSaveSlot;
  saveModalOpen = false;
  playSfx("place");
  showToast(`Guardado en Slot ${selectedSaveSlot + 1}`, "ok");
  render();
});

document.getElementById("btn-save-exit").addEventListener("click", () => {
  const toSave = getSaveableState();
  if (!toSave) return;
  const customName = document.getElementById("save-slot-name").value;
  const res = saveToSlot(selectedSaveSlot, toSave, customName, {
    mode: sessionMode === "online-host" ? "online" : "local"
  });
  if (!res?.ok) {
    landing.showNetAlert("Espacio lleno", "No se pudo guardar en el navegador. Borrá un slot viejo e intentá de nuevo.");
    return;
  }
  showToast(`Guardado en Slot ${selectedSaveSlot + 1}`, "ok");
  returnToLanding();
});

document.getElementById("btn-exit-nosave").addEventListener("click", async () => {
  const isHost = sessionMode === "online-host";
  const ok = await askConfirm({
    title: isHost ? "Cerrar sala online" : "Salir sin guardar",
    message: isHost
      ? "Se cerrará la sala para todos los jugadores sin guardar en un slot."
      : "Los cambios que no estén guardados en un slot se perderán.",
    confirmText: isHost ? "Cerrar sala" : "Salir",
    confirmClass: "btn-wax"
  });
  if (ok) {
    returnToLanding();
  }
});

document.getElementById("btn-save-cancel").addEventListener("click", () => {
  saveModalOpen = false;
  render();
});

document.getElementById("btn-victory-rematch")?.addEventListener("click", () => {
  if (!state || state.winnerId === null) return;
  if (sessionMode === "online-host") {
    peerHost?.returnToLobby();
    return;
  }
  if (sessionMode === "local") {
    const configs = state.players.map((pl, idx) => {
      const cIdx = PLAYER_COLORS.findIndex((c) => c.hex.toLowerCase() === String(pl.color?.hex || "").toLowerCase());
      return {
        name: pl.name,
        colorIdx: cIdx >= 0 ? cIdx : (idx % PLAYER_COLORS.length),
        emblemId: pl.emblemId
      };
    });
    const prevRules = {
      winTarget: state.winTarget,
      useSecret: state.secretObjectives,
      opts: {
        online: false,
        clock: state.clock ? {
          mode: state.clock.mode,
          perTurnSec: state.clock.perTurnSec,
          initialSec: state.clock.initialSec
        } : null,
        fortifyMode: state.fortifyMode,
        continentBonusMode: state.continentBonusMode,
        showOdds: state.showOdds,
        fogOfWar: state.fogOfWar
      }
    };
    if (activeSlotIdx !== null) {
      deleteSlot(activeSlotIdx);
      activeSlotIdx = null;
    }
    clearTransientUI();
    document.getElementById("victory-modal").classList.add("hidden");
    objectiveVisible = false;
    state = createGameState(configs, prevRules.winTarget, prevRules.useSecret, prevRules.opts);
    render();
    showInitialDealAnimation(state);
  }
});
document.getElementById("btn-victory-new").addEventListener("click", () => returnToLanding());
document.getElementById("btn-reconnect-retry")?.addEventListener("click", () => {
  peerClient?.retryNow();
});
document.getElementById("btn-reconnect-cancel")?.addEventListener("click", () => returnToLanding());

// Botón Pantalla Completa (con soporte Safari WebKit y ocultamiento automático en iPhone donde iOS lo deshabilita)
const ICON_FS_ENTER = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>`;
const ICON_FS_EXIT = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/></svg>`;
const btnFullscreen = document.getElementById("btn-fullscreen");
const fsSupported = Boolean(
  document.fullscreenEnabled ||
  document.webkitFullscreenEnabled ||
  document.documentElement.requestFullscreen ||
  document.documentElement.webkitRequestFullscreen
);
if (btnFullscreen && !fsSupported) {
  btnFullscreen.classList.add("hidden");
}
function getFullscreenEl() {
  return document.fullscreenElement || document.webkitFullscreenElement || null;
}
function syncFullscreenBtn() {
  if (!btnFullscreen) return;
  const active = Boolean(getFullscreenEl());
  btnFullscreen.innerHTML = active ? ICON_FS_EXIT : ICON_FS_ENTER;
  btnFullscreen.title = active ? "Salir de pantalla completa" : "Pantalla completa";
}
btnFullscreen?.addEventListener("click", () => {
  if (getFullscreenEl()) {
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
  } else {
    const root = document.documentElement;
    if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
    else if (root.webkitRequestFullscreen) root.webkitRequestFullscreen();
  }
});
document.addEventListener("fullscreenchange", syncFullscreenBtn);
document.addEventListener("webkitfullscreenchange", syncFullscreenBtn);

// Atajos de teclado fluidos (Esc, Espacio, Enter, +, -, 0)
window.addEventListener("keydown", (e) => {
  const tag = e.target?.tagName;
  const isTyping = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable;

  if (e.key === "Escape") {
    if (isConfirmModalOpen()) {
      e.preventDefault();
      closeConfirmModal(false);
      return;
    }
    const qrModal = document.getElementById("qr-modal");
    if (qrModal && !qrModal.classList.contains("hidden")) {
      e.preventDefault();
      qrModal.classList.add("hidden");
      return;
    }
    const netAlert = document.getElementById("online-soon-modal");
    if (netAlert && !netAlert.classList.contains("hidden")) {
      e.preventDefault();
      netAlert.classList.add("hidden");
      return;
    }
    const settingsModal = document.getElementById("settings-modal");
    if (settingsModal && !settingsModal.classList.contains("hidden")) {
      e.preventDefault();
      document.getElementById("btn-settings-close")?.click();
      return;
    }
    const localModal = document.getElementById("local-setup-modal");
    if (localModal && !localModal.classList.contains("hidden")) {
      e.preventDefault();
      localModal.classList.add("hidden");
      return;
    }
    const cardOverlay = document.getElementById("card-draw-overlay");
    if (cardOverlay && !cardOverlay.classList.contains("hidden")) {
      e.preventDefault();
      hideCardDrawOverlay();
      return;
    }
    if (saveModalOpen) {
      e.preventDefault();
      saveModalOpen = false;
      render();
      return;
    }
    if (pendingFortify) {
      e.preventDefault();
      pendingFortify = null;
      render();
      return;
    }
    if (state && isMyTurn() && !state.paused && state.winnerId === null && !state.showHandoff) {
      if (tacticalPick) {
        e.preventDefault();
        tacticalPick = null;
        render();
      } else if (fortBuildMode) {
        e.preventDefault();
        fortBuildMode = false;
        render();
      } else if (airMode) {
        e.preventDefault();
        airMode = false;
        render();
      } else if (state.battle && !isRollingDice) {
        e.preventDefault();
        dispatchAction({ type: "CANCEL_BATTLE" });
      } else if (state.selectedCountry) {
        e.preventDefault();
        dispatchAction({ type: "SELECT_COUNTRY", country: null });
      }
    }
    return;
  }

  if (isTyping || e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === "Enter") {
    if (isConfirmModalOpen()) {
      e.preventDefault();
      document.getElementById("btn-confirm-ok")?.click();
      return;
    }
    if (pendingFortify && isMyTurn()) {
      e.preventDefault();
      document.getElementById("btn-fortify-confirm")?.click();
      return;
    }
    if (state?.pendingConquest && isMyTurn() && state.winnerId === null) {
      e.preventDefault();
      dispatchAction({ type: "CONFIRM_CONQUEST", amount: state.pendingConquest.maxMove });
      return;
    }
    return;
  }

  if (e.code === "Space") {
    const cardOverlay = document.getElementById("card-draw-overlay");
    if (cardOverlay && !cardOverlay.classList.contains("hidden")) {
      e.preventDefault();
      hideCardDrawOverlay();
      return;
    }
    if (!state || state.winnerId !== null || saveModalOpen || isConfirmModalOpen()) return;
    if (state.showHandoff) {
      e.preventDefault();
      objectiveVisible = false;
      dispatchAction({ type: "DISMISS_HANDOFF" });
      return;
    }
    if (isMyTurn() && !state.paused && state.phase === "attack" && state.battle && !state.pendingConquest && !isRollingDice) {
      e.preventDefault();
      handleRollDiceClick();
    }
    return;
  }

  if (!state || saveModalOpen || pendingFortify || isConfirmModalOpen()) return;
  if (e.key === "+" || e.key === "=") {
    e.preventDefault();
    zoomMapBy(1.25);
  } else if (e.key === "-" || e.key === "_") {
    e.preventDefault();
    zoomMapBy(1 / 1.25);
  } else if (e.key === "0") {
    e.preventDefault();
    resetMapCamera();
  }
});

// Evitar cierre o F5 accidental cuando hay una partida activa o una sala online con jugadores
window.addEventListener("beforeunload", (e) => {
  const hasActiveMatch = Boolean(state && state.winnerId === null);
  const hasActiveLobby = Boolean(isOnline() && currentLobby && (currentLobby.seats?.length || 0) > 1);
  if (hasActiveMatch || hasActiveLobby) {
    e.preventDefault();
    e.returnValue = "";
  }
});

landing.show();

// Detectar enlace de invitación ?room=CODIGO o retomar automáticamente si iOS/Android recargó la pestaña al volver de WhatsApp
const urlInvite = normalizeRoomCode(new URLSearchParams(window.location.search).get("room") || "");
const savedSession = getRememberedSession();
if (urlInvite) {
  if (savedSession?.autoRejoin && normalizeRoomCode(savedSession.code) === urlInvite) {
    joinOnlineRoom(urlInvite, loadProfile());
  } else {
    landing.prefillInviteCode(urlInvite);
  }
} else if (savedSession?.autoRejoin && normalizeRoomCode(savedSession.code)) {
  joinOnlineRoom(normalizeRoomCode(savedSession.code), loadProfile());
} else {
  const remembered = normalizeRoomCode(getRememberedRoom());
  if (remembered) {
    landing.prefillInviteCode(
      remembered,
      `¿Se cortó la conexión? Tocá "Unirse" para retomar tu asiento en la sala ${remembered}.`
    );
  }
}

// Exponer para testeo
window.__teg = {
  getState: () => state,
  getLobby: () => currentLobby,
  getSessionMode: () => sessionMode,
  getLocalPlayerId: () => localPlayerId,
  loadClientBackup,
  COUNTRIES,
  CONTINENTS,
  COUNTRY_NAMES,
  BORDER_PAIRS,
  OCCUPY_OBJECTIVES,
  MASTER_DECK,
  cardSymbol,
  movableArmiesForFortify,
  totalPendingArmies,
  totalContinentPending,
  EMBLEMS,
  reinforcementsFor,
  rollBattle,
  computeBattleOdds,
  canTrade,
  tradeOptions,
  findTradeTrio,
  tradeValueForCount,
  continentCount,
  objectiveProgress,
  isObjectiveMet,
  objectiveText,
  dealObjectives: (players) => dealObjectives(players, (a) => a),
  checkWin,
  ownedCountries,
  applyFortifyMove: (from, to, amount) => dispatchAction({ type: "FORTIFY_MOVE", from, to, amount }),
  isMuted,
  isAmbientRunning,
  isMusicRunning,
  getMapCamera,
  loadSettings,
  loadProfile,
  loadSlots,
  render
};
