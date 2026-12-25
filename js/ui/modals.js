import { emblemSvgHtml } from "../data/emblems.js";
import { objectiveText } from "../data/objectives.js";
import { describeClockConfig, formatClockMs, getActiveRemainingMs } from "../engine/clock.js";
import { ownedCountries, totalArmies } from "../engine/rules.js";
import { currentPlayer } from "../engine/state.js";
import { findFirstFreeSlot, loadSlots } from "../net/storage.js";

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
  ));
}

export function renderGameModals(state, ctx) {
  const {
    sessionMode = "local",
    pendingFortify,
    saveModalOpen,
    selectedSaveSlot,
    onSelectSaveSlot,
    onConfirmConquestMove,
    onUpdateFortifyPreview
  } = ctx;

  // 1. Overlay cambio de turno
  const handoff = document.getElementById("handoff-overlay");
  if (state.showHandoff && state.winnerId === null) {
    const p = currentPlayer(state);
    document.getElementById("handoff-emblem").innerHTML = emblemSvgHtml(p.emblemId, 52);
    document.getElementById("handoff-title").textContent = `Turno de ${p.name}`;
    document.getElementById("handoff-sub").textContent = "Tocá para continuar";
    document.getElementById("handoff-card").style.borderColor = p.color.hex;
    handoff.classList.remove("hidden");
  } else {
    handoff.classList.add("hidden");
  }

  // 2. Modal conquista
  const conquerModal = document.getElementById("conquer-modal");
  if (state.pendingConquest && state.winnerId === null) {
    const { from, to, minMove, maxMove } = state.pendingConquest;
    document.getElementById("conquer-target-name").textContent = to;
    document.getElementById("conquer-origin-name").textContent = `${from} (${state.map[from].armies} ejérc.)`;
    const rollBox = document.getElementById("conquer-last-roll");
    if (rollBox) {
      const lr = state.lastRollSummary;
      if (lr && lr.to === to && lr.attDice?.length) {
        const attHtml = lr.attDice.map((d, i) =>
          `<span class="die${lr.pairs[i] === "att" ? " win" : lr.pairs[i] === "def" ? " lose" : ""}">${d}</span>`
        ).join("");
        const defHtml = lr.defDice.map((d, i) =>
          `<span class="die${lr.pairs[i] === "def" ? " win" : lr.pairs[i] === "att" ? " lose" : ""}">${d}</span>`
        ).join("");
        rollBox.innerHTML = `
          <div class="conquer-roll-sides">
            <span><strong>${escapeHtml(lr.from)}</strong> ${attHtml}</span>
            <span style="color:var(--ink-muted)">vs</span>
            <span><strong>${escapeHtml(lr.to)}</strong> ${defHtml}</span>
          </div>
          <div style="text-align:center;color:var(--ink-muted);">Bajas: Atq -${lr.attLosses}, Def -${lr.defLosses}</div>
        `;
        rollBox.classList.remove("hidden");
      } else {
        rollBox.classList.add("hidden");
      }
    }
    const btns = document.getElementById("conquer-move-btns");
    btns.innerHTML = "";
    for (let i = minMove; i <= maxMove; i++) {
      const b = document.createElement("button");
      b.className = "btn-brass";
      b.textContent = String(i);
      b.addEventListener("click", () => onConfirmConquestMove(i));
      btns.appendChild(b);
    }
    conquerModal.classList.remove("hidden");
  } else {
    conquerModal.classList.add("hidden");
  }

  // 3. Modal reagrupar
  const fortifyModal = document.getElementById("fortify-modal");
  if (pendingFortify && state.phase === "fortify" && state.winnerId === null) {
    const { from, to, maxMove, amount } = pendingFortify;
    document.getElementById("fortify-desc").textContent = `De ${from} a ${to}`;
    const slider = document.getElementById("fortify-slider");
    slider.min = "1";
    slider.max = String(maxMove);
    slider.value = String(amount);
    document.getElementById("btn-fortify-max").textContent = `Máx (${maxMove})`;
    onUpdateFortifyPreview();
    fortifyModal.classList.remove("hidden");
  } else {
    fortifyModal.classList.add("hidden");
  }

  // 4. Modal Guardar / Menú (3 Slots)
  const saveModal = document.getElementById("save-slot-modal");
  if (saveModalOpen && state.winnerId === null) {
    const slots = loadSlots();
    const chosen = selectedSaveSlot ?? findFirstFreeSlot();
    const listEl = document.getElementById("save-slots-list");
    listEl.innerHTML = "";
    slots.forEach((slot, idx) => {
      const row = document.createElement("div");
      row.className = "save-slot-option" + (idx === chosen ? " active" : "");
      row.style.cursor = "pointer";
      const label = slot ? `${slot.name} (${slot.summary?.players?.length || 0} jug.)` : "Vacío";
      row.innerHTML = `
        <span><strong>Slot ${idx + 1}:</strong> ${escapeHtml(label)}</span>
        <span style="font-size:0.78rem;color:var(--ink-muted);">${idx === chosen ? "Seleccionado" : "Elegir"}</span>
      `;
      row.addEventListener("click", () => onSelectSaveSlot(idx));
      listEl.appendChild(row);
    });
    const nameInput = document.getElementById("save-slot-name");
    if (!nameInput.dataset.dirty) {
      nameInput.value = slots[chosen]?.name || `Partida ${chosen + 1}`;
    }
    saveModal.classList.remove("hidden");
  } else {
    saveModal.classList.add("hidden");
  }

  // 4b. Overlay Pausa global
  const pauseOverlay = document.getElementById("pause-overlay");
  if (pauseOverlay) {
    if (state.paused && state.winnerId === null) {
      document.getElementById("pause-by-text").textContent =
        state.pausedBy ? `Pausada por ${state.pausedBy}. El reloj está detenido.` : "La mesa está pausada.";
      const clkEl = document.getElementById("pause-clock-summary");
      if (state.clock && state.clock.mode !== "none") {
        const activeP = currentPlayer(state);
        const rem = getActiveRemainingMs(state.clock, activeP.id);
        clkEl.textContent = `${describeClockConfig(state.clock)} · Tiempo de ${activeP.name}: ${formatClockMs(rem)}`;
        clkEl.classList.remove("hidden");
      } else {
        clkEl.classList.add("hidden");
      }
      pauseOverlay.classList.remove("hidden");
    } else {
      pauseOverlay.classList.add("hidden");
    }
  }

  // 5. Modal victoria
  const victoryModal = document.getElementById("victory-modal");
  if (state.winnerId !== null) {
    const winner = state.players.find((pl) => pl.id === state.winnerId);
    document.getElementById("victory-title").textContent = `🏆 ¡Ganó ${winner.name}!`;
    let sub = "";
    if (state.winReason === "secret") {
      sub = `Cumplió su objetivo secreto: ${objectiveText(state, winner)}`;
    } else if (state.winReason === "common") {
      sub = `Conquistó ${ownedCountries(state, winner.id).length} países (objetivo común)`;
    } else if (state.winReason === "last") {
      sub = "Eliminó a todos los rivales";
    } else {
      sub = `Alcanzó ${ownedCountries(state, winner.id).length} países con ${totalArmies(state, winner.id)} ejércitos.`;
    }
    document.getElementById("victory-sub").textContent = sub;

    const objsList = document.getElementById("victory-objectives");
    objsList.innerHTML = "";
    if (state.secretObjectives) {
      objsList.classList.remove("hidden");
      for (const pl of state.players) {
        const li = document.createElement("li");
        li.innerHTML = `${emblemSvgHtml(pl.emblemId, 16)} <span class="mini-dot" style="background:${pl.color.hex}"></span><strong>${escapeHtml(pl.name)}:</strong> ${escapeHtml(objectiveText(state, pl))}`;
        objsList.appendChild(li);
      }
    } else {
      objsList.classList.add("hidden");
    }

    // Parte de guerra (estadísticas de fin de partida)
    const statsEl = document.getElementById("victory-stats");
    if (statsEl && state.stats) {
      const rows = [];
      const byP = state.stats.byPlayer || {};

      let topConq = null;
      let bestStreak = null;
      let worstStreak = null;
      for (const pl of state.players) {
        const s = byP[pl.id];
        if (!s) continue;
        if (s.conquests > 0 && (!topConq || s.conquests > topConq.val)) topConq = { pl, val: s.conquests };
        if (s.bestWinStreak > 0 && (!bestStreak || s.bestWinStreak > bestStreak.val)) bestStreak = { pl, val: s.bestWinStreak };
        if (s.worstLoseStreak > 0 && (!worstStreak || s.worstLoseStreak > worstStreak.val)) worstStreak = { pl, val: s.worstLoseStreak };
      }
      if (topConq) rows.push(["Más conquistador", `${escapeHtml(topConq.pl.name)} (${topConq.val})`]);

      let topDisputed = null;
      for (const [cName, cnt] of Object.entries(state.stats.countryChanges || {})) {
        if (cnt > 0 && (!topDisputed || cnt > topDisputed.val)) topDisputed = { cName, val: cnt };
      }
      if (topDisputed) rows.push(["País más disputado", `${escapeHtml(topDisputed.cName)} (${topDisputed.val} cambios)`]);

      let topUnlucky = null;
      for (const [cName, cnt] of Object.entries(state.stats.countryDefLosses || {})) {
        if (cnt > 0 && (!topUnlucky || cnt > topUnlucky.val)) topUnlucky = { cName, val: cnt };
      }
      if (topUnlucky) rows.push(["Más bajas en defensa", `${escapeHtml(topUnlucky.cName)} (-${topUnlucky.val})`]);

      const bb = state.stats.bloodiestBattle;
      if (bb && bb.totalLosses > 0) {
        rows.push(["Batalla más sangrienta", `${escapeHtml(bb.from)} vs ${escapeHtml(bb.to)} (${bb.totalLosses} bajas)`]);
      }
      if (bestStreak) rows.push(["Mejor racha de dados", `${escapeHtml(bestStreak.pl.name)} (${bestStreak.val})`]);
      if (worstStreak) rows.push(["Peor racha de dados", `${escapeHtml(worstStreak.pl.name)} (${worstStreak.val})`]);

      const lossesLine = state.players
        .map((pl) => `${escapeHtml(pl.name)}: -${byP[pl.id]?.armiesLost || 0}`)
        .join(" · ");

      if (rows.length > 0 || lossesLine) {
        statsEl.innerHTML = `
          <div class="victory-stats-title">Parte de guerra</div>
          ${rows.map(([k, v]) => `<div class="victory-stat-row"><span>${k}</span><strong>${v}</strong></div>`).join("")}
          <div class="victory-stat-losses">Pérdidas totales: ${lossesLine}</div>
        `;
        statsEl.classList.remove("hidden");
      } else {
        statsEl.classList.add("hidden");
      }
    }

    const btnRematch = document.getElementById("btn-victory-rematch");
    const btnNew = document.getElementById("btn-victory-new");
    const rematchNote = document.getElementById("victory-rematch-note");
    if (btnRematch && btnNew) {
      if (sessionMode === "online-host") {
        btnRematch.textContent = "🔄 Revancha en esta sala";
        btnRematch.classList.remove("hidden");
        btnNew.textContent = "Cerrar sala";
        rematchNote?.classList.add("hidden");
      } else if (sessionMode === "online-client") {
        btnRematch.classList.add("hidden");
        btnNew.textContent = "Salir al menú";
        if (rematchNote) {
          rematchNote.textContent = "Si el anfitrión toca Revancha, volvés directo a la sala con todos.";
          rematchNote.classList.remove("hidden");
        }
      } else {
        btnRematch.textContent = "🔄 Jugar revancha";
        btnRematch.classList.remove("hidden");
        btnNew.textContent = "Volver al menú";
        rematchNote?.classList.add("hidden");
      }
    }

    victoryModal.classList.remove("hidden");
  } else {
    victoryModal.classList.add("hidden");
  }
}
