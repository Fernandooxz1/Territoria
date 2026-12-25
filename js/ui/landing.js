import { PLAYER_COLORS } from "../data/map-data.js";
import { EMBLEMS, emblemSvgHtml, getEmblem } from "../data/emblems.js";
import {
  deleteSlot,
  loadProfile,
  loadSlots,
  renameSlot,
  saveProfile
} from "../net/storage.js";
import { askConfirm, showToast } from "./feedback.js";

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
  ));
}

const PHASE_NAMES = {
  setup1: "Inicio (1/2)",
  setup2: "Inicio (2/2)",
  reinforce: "Incorporar",
  attack: "Atacar",
  fortify: "Reagrupar"
};

export function initLanding({ onStartLocal, onLoadSlot, onHostSlot, onCreateOnline, onJoinOnline }) {
  let profile = loadProfile();
  let renamingSlotIdx = null;

  const nickInput = document.getElementById("profile-nickname");
  const swatchesEl = document.getElementById("profile-colors");
  const emblemsEl = document.getElementById("profile-emblems");
  const previewEl = document.getElementById("profile-preview");

  function renderProfileUI() {
    nickInput.value = profile.nickname;
    const color = PLAYER_COLORS[profile.colorIdx] || PLAYER_COLORS[0];
    const emb = getEmblem(profile.emblemId);

    previewEl.innerHTML = `
      <span class="profile-preview-badge" style="background:${color.hex}">${emblemSvgHtml(emb.id, 28)}</span>
      <div>
        <div style="font-weight:800;font-size:0.98rem;">${escapeHtml(profile.nickname || "Comandante")}</div>
        <div style="font-size:0.76rem;color:var(--ink-muted);">${color.name} · ${emb.name}</div>
      </div>
    `;

    swatchesEl.innerHTML = "";
    PLAYER_COLORS.forEach((c, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "color-swatch-btn" + (idx === profile.colorIdx ? " active" : "");
      btn.style.background = c.hex;
      btn.title = c.name;
      btn.addEventListener("click", () => {
        profile.colorIdx = idx;
        saveProfile(profile);
        renderProfileUI();
      });
      swatchesEl.appendChild(btn);
    });

    emblemsEl.innerHTML = "";
    EMBLEMS.forEach((e) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "emblem-btn" + (e.id === profile.emblemId ? " active" : "");
      btn.dataset.emblem = e.id;
      btn.title = e.desc;
      btn.innerHTML = `${emblemSvgHtml(e.id, 24)}<span>${e.name}</span>`;
      btn.addEventListener("click", () => {
        profile.emblemId = e.id;
        saveProfile(profile);
        renderProfileUI();
      });
      emblemsEl.appendChild(btn);
    });
  }

  nickInput.addEventListener("input", () => {
    profile.nickname = nickInput.value.slice(0, 18);
    saveProfile(profile);
    renderProfileUI();
  });

  // Botones Online P2P (Fase 2)
  const alertModal = document.getElementById("online-soon-modal");
  const alertTitle = document.getElementById("online-soon-title");
  const alertText = document.getElementById("online-soon-text");

  function showNetAlert(title, msg) {
    alertTitle.textContent = title;
    alertText.textContent = msg;
    alertModal.classList.remove("hidden");
  }

  document.getElementById("btn-create-online").addEventListener("click", () => {
    onCreateOnline?.(profile);
  });

  const joinInput = document.getElementById("join-code-input");
  function triggerJoin() {
    const code = (joinInput.value || "").trim().toUpperCase();
    if (!code) {
      showNetAlert("Falta el código de sala", "Ingresá el código que te pasó el anfitrión (por ejemplo AGUILA44).");
      return;
    }
    onJoinOnline?.(code, profile);
  }

  document.getElementById("btn-join-online").addEventListener("click", triggerJoin);
  joinInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") triggerJoin();
  });

  document.getElementById("btn-online-soon-close").addEventListener("click", () => {
    alertModal.classList.add("hidden");
  });

  // Configurador de partida local
  const localModal = document.getElementById("local-setup-modal");
  const countSelect = document.getElementById("player-count");
  const playersBox = document.getElementById("players-inputs");

  function renderLocalPlayersInputs() {
    const count = Number(countSelect.value);
    const prevRows = Array.from(playersBox.querySelectorAll(".player-input-row")).map((row) => ({
      name: row.querySelector("input")?.value || "",
      colorIdx: Number(row.dataset.colorIdx),
      emblemId: row.querySelector(".local-emblem-select")?.value || ""
    }));

    // Asignar colores distintos conservando selecciones previas
    const usedColors = new Set();
    const chosenColors = [];
    const defaultOrder = [profile.colorIdx];
    for (let i = 0; i < PLAYER_COLORS.length; i++) {
      if (i !== profile.colorIdx) defaultOrder.push(i);
    }
    for (let i = 0; i < count; i++) {
      const prevC = prevRows[i]?.colorIdx;
      let cIdx = (typeof prevC === "number" && !Number.isNaN(prevC) && prevC >= 0 && prevC < PLAYER_COLORS.length && !usedColors.has(prevC))
        ? prevC
        : defaultOrder.find((c) => !usedColors.has(c)) ?? (i % PLAYER_COLORS.length);
      usedColors.add(cIdx);
      chosenColors.push(cIdx);
    }
    const embOrder = [profile.emblemId, ...EMBLEMS.map((e) => e.id).filter((id) => id !== profile.emblemId)];

    playersBox.innerHTML = "";
    for (let i = 0; i < count; i++) {
      const cIdx = chosenColors[i];
      const color = PLAYER_COLORS[cIdx];
      const row = document.createElement("div");
      row.className = "player-input-row";
      row.dataset.colorIdx = String(cIdx);

      const dot = document.createElement("span");
      dot.className = "color-dot";
      dot.style.background = color.hex;
      dot.title = color.name;

      const colorSelect = document.createElement("select");
      colorSelect.className = "local-color-select";
      colorSelect.title = "Color del jugador";
      PLAYER_COLORS.forEach((c, idx) => {
        const opt = document.createElement("option");
        opt.value = String(idx);
        opt.textContent = c.name;
        if (idx === cIdx) opt.selected = true;
        colorSelect.appendChild(opt);
      });
      colorSelect.addEventListener("change", () => {
        const oldIdx = Number(row.dataset.colorIdx);
        const newIdx = Number(colorSelect.value);
        if (oldIdx === newIdx) return;
        // Si otro jugador ya tenía ese color, intercambiarlos para evitar duplicados
        const allRows = Array.from(playersBox.querySelectorAll(".player-input-row"));
        const otherRow = allRows.find((r) => r !== row && Number(r.dataset.colorIdx) === newIdx);
        if (otherRow) {
          otherRow.dataset.colorIdx = String(oldIdx);
          const otherDot = otherRow.querySelector(".color-dot");
          const otherSel = otherRow.querySelector(".local-color-select");
          if (otherDot) {
            otherDot.style.background = PLAYER_COLORS[oldIdx].hex;
            otherDot.title = PLAYER_COLORS[oldIdx].name;
          }
          if (otherSel) otherSel.value = String(oldIdx);
        }
        row.dataset.colorIdx = String(newIdx);
        dot.style.background = PLAYER_COLORS[newIdx].hex;
        dot.title = PLAYER_COLORS[newIdx].name;
      });

      const input = document.createElement("input");
      input.type = "text";
      input.maxLength = 18;
      input.value = prevRows[i]?.name || (i === 0 ? (profile.nickname || "Jugador 1") : `Jugador ${i + 1}`);
      input.placeholder = `Jugador ${i + 1}`;

      const embSelect = document.createElement("select");
      embSelect.className = "local-emblem-select";
      const chosenEmb = prevRows[i]?.emblemId || embOrder[i % embOrder.length];
      EMBLEMS.forEach((e) => {
        const opt = document.createElement("option");
        opt.value = e.id;
        opt.textContent = e.name;
        if (e.id === chosenEmb) opt.selected = true;
        embSelect.appendChild(opt);
      });

      row.appendChild(dot);
      row.appendChild(colorSelect);
      row.appendChild(input);
      row.appendChild(embSelect);
      playersBox.appendChild(row);
    }
  }

  document.getElementById("btn-open-local-setup").addEventListener("click", () => {
    playersBox.innerHTML = "";
    renderLocalPlayersInputs();
    localModal.classList.remove("hidden");
  });

  document.getElementById("btn-local-cancel").addEventListener("click", () => {
    localModal.classList.add("hidden");
  });

  countSelect.addEventListener("change", renderLocalPlayersInputs);

  document.getElementById("btn-start").addEventListener("click", () => {
    const rows = Array.from(playersBox.querySelectorAll(".player-input-row"));
    const playerConfigs = rows.map((row, idx) => ({
      name: row.querySelector("input").value.trim() || `Jugador ${idx + 1}`,
      colorIdx: Number(row.dataset.colorIdx),
      emblemId: row.querySelector(".local-emblem-select").value
    }));
    const winTargetInput = document.getElementById("win-target");
    const winTarget = Math.max(10, Math.min(50, Math.round(Number(winTargetInput.value) || 30)));
    winTargetInput.value = String(winTarget);
    const useSecret = document.getElementById("secret-objectives").checked;
    const showOdds = document.getElementById("local-show-odds")?.checked ?? true;
    const fogOfWar = document.getElementById("local-fog-of-war")?.checked ?? false;
    const fortifyMode = document.getElementById("local-fortify-mode")?.value || "free";
    const continentBonusMode = document.getElementById("local-cont-mode")?.value || "free";
    const clockMode = document.getElementById("local-clock-mode")?.value || "none";
    const clockCfg = clockMode === "turn"
      ? { mode: "turn", perTurnSec: 90 }
      : clockMode === "chess"
        ? { mode: "chess", initialSec: 600 }
        : { mode: "none" };
    localModal.classList.add("hidden");
    onStartLocal(playerConfigs, winTarget, useSecret, {
      clock: clockCfg,
      fortifyMode,
      continentBonusMode,
      showOdds,
      fogOfWar
    });
  });

  // Render de los 3 Slots de guardado
  function renderSlots() {
    const grid = document.getElementById("slots-grid");
    const slots = loadSlots();
    grid.innerHTML = "";

    slots.forEach((slot, idx) => {
      const card = document.createElement("div");
      if (!slot) {
        card.className = "slot-card empty";
        card.innerHTML = `<div style="font-family:var(--font-serif);font-weight:700;font-size:0.95rem;">Slot ${idx + 1} vacío</div>`;
        grid.appendChild(card);
        return;
      }

      card.className = "slot-card";
      const dateTxt = new Date(slot.savedAt).toLocaleString("es-AR", {
        day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
      });
      const phaseTxt = PHASE_NAMES[slot.summary?.phase] || slot.summary?.phase || "";

      if (renamingSlotIdx === idx) {
        const renameRow = document.createElement("div");
        renameRow.className = "slot-rename-row";
        const inp = document.createElement("input");
        inp.type = "text";
        inp.maxLength = 28;
        inp.value = slot.name;
        const btnOk = document.createElement("button");
        btnOk.type = "button";
        btnOk.className = "btn-olive";
        btnOk.textContent = "OK";
        btnOk.addEventListener("click", () => {
          renameSlot(idx, inp.value);
          renamingSlotIdx = null;
          renderSlots();
        });
        const btnEsc = document.createElement("button");
        btnEsc.type = "button";
        btnEsc.textContent = "✕";
        btnEsc.addEventListener("click", () => {
          renamingSlotIdx = null;
          renderSlots();
        });
        renameRow.append(inp, btnOk, btnEsc);
        card.appendChild(renameRow);
      } else {
        const top = document.createElement("div");
        top.className = "slot-top";
        top.innerHTML = `<span class="slot-title">${escapeHtml(slot.name)}</span><span class="slot-meta">${dateTxt}</span>`;
        card.appendChild(top);
      }

      const meta = document.createElement("div");
      meta.className = "slot-meta";
      const modeBadge = slot.mode === "online" ? "🌐 Online" : "🖥️ Local";
      meta.textContent = `${modeBadge} · Turno: ${slot.summary?.activeName || "—"} · ${phaseTxt}`;
      card.appendChild(meta);

      const playersDiv = document.createElement("div");
      playersDiv.className = "slot-players";
      (slot.summary?.players || []).forEach((pl) => {
        const chip = document.createElement("span");
        chip.className = "slot-player-chip";
        chip.innerHTML = `${emblemSvgHtml(pl.emblemId, 14)}<span class="mini-dot" style="background:${pl.colorHex};margin-right:2px;"></span>${escapeHtml(pl.name)} (${pl.countries})`;
        playersDiv.appendChild(chip);
      });
      card.appendChild(playersDiv);

      const actions = document.createElement("div");
      actions.className = "slot-actions";

      const btnLoad = document.createElement("button");
      btnLoad.type = "button";
      btnLoad.className = "btn-brass slot-load";
      btnLoad.textContent = "Local";
      btnLoad.title = "Continuar en esta PC (Hot-seat)";
      btnLoad.addEventListener("click", () => onLoadSlot(idx));

      const btnHostOnline = document.createElement("button");
      btnHostOnline.type = "button";
      btnHostOnline.className = "btn-navy slot-host-online";
      btnHostOnline.textContent = "Sala online";
      btnHostOnline.title = "Reabrir esta partida en una sala online P2P";
      btnHostOnline.addEventListener("click", () => onHostSlot?.(idx));

      const btnRename = document.createElement("button");
      btnRename.type = "button";
      btnRename.className = "btn-ink";
      btnRename.textContent = "✎";
      btnRename.title = "Renombrar";
      btnRename.addEventListener("click", () => {
        renamingSlotIdx = idx;
        renderSlots();
      });

      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn-wax";
      btnDel.textContent = "🗑";
      btnDel.title = "Borrar slot";
      btnDel.addEventListener("click", async () => {
        const ok = await askConfirm({
          title: "Borrar partida guardada",
          message: `¿Borrar "${slot.name}" del Slot ${idx + 1}?`,
          confirmText: "Borrar",
          confirmClass: "btn-wax"
        });
        if (ok) {
          deleteSlot(idx);
          if (renamingSlotIdx === idx) renamingSlotIdx = null;
          renderSlots();
          showToast(`Slot ${idx + 1} eliminado`);
        }
      });

      actions.append(btnLoad, btnHostOnline, btnRename, btnDel);
      card.appendChild(actions);
      grid.appendChild(card);
    });
  }

  return {
    show() {
      renamingSlotIdx = null;
      profile = loadProfile();
      renderProfileUI();
      renderSlots();
      document.body.classList.remove("in-game");
      document.getElementById("lobby-screen").classList.add("hidden");
      document.getElementById("game-screen").classList.add("hidden");
      document.getElementById("landing-screen").classList.remove("hidden");
    },
    prefillInviteCode(code, customMsg = null) {
      joinInput.value = code;
      const banner = document.getElementById("invite-banner");
      if (banner) {
        document.getElementById("invite-banner-text").textContent =
          customMsg || `Te invitaron a la sala ${code}. Revisá tu apodo arriba y tocá "Unirse".`;
        banner.classList.remove("hidden");
      }
    },
    showNetAlert,
    refreshSlots: renderSlots
  };
}
