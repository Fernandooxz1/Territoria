import { PLAYER_COLORS } from "../data/map-data.js";
import { EMBLEMS, emblemSvgHtml } from "../data/emblems.js";
import { describeClockConfig } from "../engine/clock.js";
import { buildInviteUrl } from "../net/room-code.js";
import { showToast } from "./feedback.js";
import { renderQrSvgHtml } from "./qr.js";

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
  ));
}

function flashCopied(btn, originalText) {
  btn.textContent = "✔ Copiado";
  setTimeout(() => { btn.textContent = originalText; }, 1600);
}

export function initLobby({ onLeave, onUpdateRules, onUpdateMySeat, onKickSeat, onStartGame }) {
  let latestLobby = null;

  const codeEl = document.getElementById("lobby-room-code");
  const statusEl = document.getElementById("lobby-net-status");
  const seatsCountEl = document.getElementById("lobby-seats-count");
  const seatsListEl = document.getElementById("lobby-seats-list");
  const rulesBoxEl = document.getElementById("lobby-rules-body");
  const footerEl = document.getElementById("lobby-footer-action");

  const btnCopyCode = document.getElementById("btn-copy-code");
  const btnCopyLink = document.getElementById("btn-copy-link");

  btnCopyCode.addEventListener("click", () => {
    if (!latestLobby) return;
    navigator.clipboard?.writeText(latestLobby.roomCode).catch(() => {});
    flashCopied(btnCopyCode, "Copiar código");
    showToast(`Código ${latestLobby.roomCode} copiado`, "ok");
  });

  btnCopyLink.addEventListener("click", () => {
    if (!latestLobby) return;
    navigator.clipboard?.writeText(buildInviteUrl(latestLobby.roomCode)).catch(() => {});
    flashCopied(btnCopyLink, "Copiar enlace");
    showToast("Enlace de invitación copiado", "ok");
  });

  const btnShareRoom = document.getElementById("btn-share-room");
  const btnShowQr = document.getElementById("btn-show-qr");
  const qrModal = document.getElementById("qr-modal");
  const qrModalCode = document.getElementById("qr-modal-code");
  const qrSvgWrap = document.getElementById("qr-svg-wrap");
  const qrModalNote = document.getElementById("qr-modal-note");

  btnShareRoom?.addEventListener("click", async () => {
    if (!latestLobby) return;
    const code = latestLobby.roomCode;
    const url = buildInviteUrl(code);
    const msg = `Sumate a mi sala de Territoria (código ${code}):`;
    const isCoarseTouch = window.matchMedia?.("(pointer: coarse)")?.matches;
    if (navigator.share && isCoarseTouch) {
      try {
        await navigator.share({ title: "Territoria", text: msg, url });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    navigator.clipboard?.writeText(`${msg} ${url}`).catch(() => {});
    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${msg} ${url}`)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
    showToast("Invitación lista para WhatsApp (también copiada)", "ok");
  });

  function closeQrModal() {
    qrModal?.classList.add("hidden");
  }

  btnShowQr?.addEventListener("click", () => {
    if (!latestLobby || !qrModal) return;
    const code = latestLobby.roomCode;
    const url = buildInviteUrl(code);
    if (qrModalCode) qrModalCode.textContent = code;
    if (qrSvgWrap) qrSvgWrap.innerHTML = renderQrSvgHtml(url, 216);
    if (qrModalNote) {
      const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      qrModalNote.textContent = isLocalhost
        ? "Estás en localhost (solo esta PC). Para jugar con celulares usá el enlace web de Cloudflare."
        : "Escaneá con la cámara del celular para entrar directo a la sala.";
    }
    qrModal.classList.remove("hidden");
  });

  document.getElementById("btn-qr-close")?.addEventListener("click", closeQrModal);
  qrModal?.addEventListener("click", (e) => {
    if (e.target === qrModal) closeQrModal();
  });

  document.getElementById("btn-lobby-leave").addEventListener("click", () => {
    onLeave?.();
  });

  function setStatus(kind, text) {
    const icon = kind === "ready" ? "🟢" : kind === "error" ? "🔴" : "🟡";
    statusEl.textContent = `${icon} ${text}`;
    statusEl.className = `lobby-status ${kind}`;
  }

  function render(lobby, { isHost, mySeatId }) {
    latestLobby = lobby;
    if (!lobby) return;

    codeEl.textContent = lobby.roomCode;
    const connectedCount = lobby.seats.filter((s) => s.connected).length;
    seatsCountEl.textContent = lobby.resuming
      ? `${connectedCount}/${lobby.seats.length} conectados`
      : `${lobby.seats.length}/6`;

    const usedColors = new Set(lobby.seats.map((s) => s.colorIdx));
    const usedEmblems = new Set(lobby.seats.map((s) => s.emblemId));

    seatsListEl.innerHTML = "";
    if (lobby.resuming) {
      const note = document.createElement("div");
      note.className = "lobby-rules-note";
      note.style.marginBottom = "4px";
      note.textContent = "Reanudando partida guardada.";
      seatsListEl.appendChild(note);
    }

    for (const seat of lobby.seats) {
      const color = PLAYER_COLORS[seat.colorIdx] || PLAYER_COLORS[0];
      const isMe = seat.seatId === mySeatId;
      const row = document.createElement("div");
      row.className = "lobby-seat" + (isMe ? " is-me" : "");

      const statusLabel = seat.isHost
        ? "Anfitrión"
        : (seat.connected ? "Listo" : "Esperando...");

      const top = document.createElement("div");
      top.className = "lobby-seat-top";
      top.innerHTML = `
        <div class="lobby-seat-id">
          ${emblemSvgHtml(seat.emblemId, 24)}
          <span class="color-dot" style="background:${color.hex};width:18px;height:18px;"></span>
          <strong>${escapeHtml(seat.name)}</strong>
          ${isMe ? `<span class="seat-tag me">Vos</span>` : ""}
        </div>
        <div class="lobby-seat-right">
          <span class="seat-tag ${seat.isHost ? "host" : ""}">${statusLabel}</span>
        </div>
      `;

      if (isHost && !seat.isHost && seat.connected) {
        const btnKick = document.createElement("button");
        btnKick.type = "button";
        btnKick.className = "btn-wax";
        btnKick.style.cssText = "padding:2px 7px;font-size:0.74rem;";
        btnKick.textContent = "Expulsar";
        btnKick.addEventListener("click", () => onKickSeat?.(seat.seatId));
        top.querySelector(".lobby-seat-right").appendChild(btnKick);
      }
      row.appendChild(top);

      if (isMe && !lobby.resuming) {
        const controls = document.createElement("div");
        controls.className = "lobby-seat-controls";

        const swatches = document.createElement("div");
        swatches.className = "color-swatches";
        PLAYER_COLORS.forEach((c, idx) => {
          const takenByOther = usedColors.has(idx) && idx !== seat.colorIdx;
          const b = document.createElement("button");
          b.type = "button";
          b.className = "color-swatch-btn" + (idx === seat.colorIdx ? " active" : "");
          b.style.cssText = `background:${c.hex};width:22px;height:22px;`;
          b.disabled = takenByOther;
          b.title = takenByOther ? `${c.name} (ocupado)` : c.name;
          b.addEventListener("click", () => onUpdateMySeat?.({ colorIdx: idx }));
          swatches.appendChild(b);
        });

        const embSel = document.createElement("select");
        embSel.className = "lobby-emblem-select";
        EMBLEMS.forEach((e) => {
          const takenByOther = usedEmblems.has(e.id) && e.id !== seat.emblemId;
          const opt = document.createElement("option");
          opt.value = e.id;
          opt.textContent = takenByOther ? `${e.name} (ocupado)` : e.name;
          opt.disabled = takenByOther;
          if (e.id === seat.emblemId) opt.selected = true;
          embSel.appendChild(opt);
        });
        embSel.addEventListener("change", () => onUpdateMySeat?.({ emblemId: embSel.value }));

        controls.append(swatches, embSel);
        row.appendChild(controls);
      }

      seatsListEl.appendChild(row);
    }

    // Reglas
    const clk = lobby.rules.clock || { mode: "none", perTurnSec: 90, initialSec: 600 };
    const fortMode = lobby.rules.fortifyMode === "strict" ? "strict" : "free";
    const contMode = lobby.rules.continentBonusMode === "mandatory" ? "mandatory" : "free";
    rulesBoxEl.innerHTML = "";
    if (isHost && !lobby.resuming) {
      rulesBoxEl.innerHTML = `
        <div class="form-row">
          <label for="lobby-win-target">Países para ganar</label>
          <input id="lobby-win-target" type="number" min="10" max="50" value="${lobby.rules.winTarget}" style="width:90px;">
        </div>
        <div class="form-row">
          <label for="lobby-secret-objectives">Objetivos secretos</label>
          <input id="lobby-secret-objectives" type="checkbox" ${lobby.rules.secretObjectives ? "checked" : ""} style="width:20px;height:20px;cursor:pointer;">
        </div>
        <div class="form-row">
          <label for="lobby-show-odds">Probabilidad visible</label>
          <input id="lobby-show-odds" type="checkbox" ${lobby.rules.showOdds !== false ? "checked" : ""} style="width:20px;height:20px;cursor:pointer;">
        </div>
        <div class="form-row">
          <label for="lobby-fog-of-war">Niebla de guerra</label>
          <input id="lobby-fog-of-war" type="checkbox" ${lobby.rules.fogOfWar ? "checked" : ""} style="width:20px;height:20px;cursor:pointer;">
        </div>
        <div class="form-row">
          <label for="lobby-fortify-mode">Reagrupamiento</label>
          <select id="lobby-fortify-mode">
            <option value="free" ${fortMode === "free" ? "selected" : ""}>Libre</option>
            <option value="strict" ${fortMode === "strict" ? "selected" : ""}>Clásico</option>
          </select>
        </div>
        <div class="form-row">
          <label for="lobby-cont-mode">Bono de continente</label>
          <select id="lobby-cont-mode">
            <option value="free" ${contMode === "free" ? "selected" : ""}>Libre</option>
            <option value="mandatory" ${contMode === "mandatory" ? "selected" : ""}>Obligatorio</option>
          </select>
        </div>
        <div class="form-row">
          <label for="lobby-clock-mode">Reloj</label>
          <select id="lobby-clock-mode">
            <option value="none" ${clk.mode === "none" ? "selected" : ""}>Sin límite</option>
            <option value="turn" ${clk.mode === "turn" ? "selected" : ""}>Por turno</option>
            <option value="chess" ${clk.mode === "chess" ? "selected" : ""}>Tipo Ajedrez</option>
          </select>
        </div>
        ${clk.mode === "turn" ? `
          <div class="form-row">
            <label for="lobby-clock-turn-sec">Segundos por turno</label>
            <select id="lobby-clock-turn-sec">
              <option value="45" ${clk.perTurnSec === 45 ? "selected" : ""}>45 seg</option>
              <option value="60" ${clk.perTurnSec === 60 ? "selected" : ""}>60 seg</option>
              <option value="90" ${clk.perTurnSec === 90 ? "selected" : ""}>90 seg</option>
              <option value="120" ${clk.perTurnSec === 120 ? "selected" : ""}>120 seg</option>
            </select>
          </div>
        ` : ""}
        ${clk.mode === "chess" ? `
          <div class="form-row">
            <label for="lobby-clock-chess-sec">Tiempo por jugador</label>
            <select id="lobby-clock-chess-sec">
              <option value="300" ${clk.initialSec === 300 ? "selected" : ""}>5 min</option>
              <option value="600" ${clk.initialSec === 600 ? "selected" : ""}>10 min</option>
              <option value="900" ${clk.initialSec === 900 ? "selected" : ""}>15 min</option>
              <option value="1200" ${clk.initialSec === 1200 ? "selected" : ""}>20 min</option>
            </select>
          </div>
        ` : ""}
      `;
      rulesBoxEl.querySelector("#lobby-win-target").addEventListener("change", (e) => {
        onUpdateRules?.({ winTarget: Number(e.target.value) || 30 });
      });
      rulesBoxEl.querySelector("#lobby-secret-objectives").addEventListener("change", (e) => {
        onUpdateRules?.({ secretObjectives: e.target.checked });
      });
      rulesBoxEl.querySelector("#lobby-show-odds").addEventListener("change", (e) => {
        onUpdateRules?.({ showOdds: e.target.checked });
      });
      rulesBoxEl.querySelector("#lobby-fog-of-war").addEventListener("change", (e) => {
        onUpdateRules?.({ fogOfWar: e.target.checked });
      });
      rulesBoxEl.querySelector("#lobby-fortify-mode").addEventListener("change", (e) => {
        onUpdateRules?.({ fortifyMode: e.target.value });
      });
      rulesBoxEl.querySelector("#lobby-cont-mode").addEventListener("change", (e) => {
        onUpdateRules?.({ continentBonusMode: e.target.value });
      });
      rulesBoxEl.querySelector("#lobby-clock-mode").addEventListener("change", (e) => {
        onUpdateRules?.({ clock: { mode: e.target.value } });
      });
      const turnSel = rulesBoxEl.querySelector("#lobby-clock-turn-sec");
      if (turnSel) {
        turnSel.addEventListener("change", (e) => {
          onUpdateRules?.({ clock: { perTurnSec: Number(e.target.value) || 90 } });
        });
      }
      const chessSel = rulesBoxEl.querySelector("#lobby-clock-chess-sec");
      if (chessSel) {
        chessSel.addEventListener("change", (e) => {
          onUpdateRules?.({ clock: { initialSec: Number(e.target.value) || 600 } });
        });
      }
    } else {
      rulesBoxEl.innerHTML = `
        <div class="form-row"><span>Países para ganar</span><strong>${lobby.rules.winTarget}</strong></div>
        <div class="form-row"><span>Objetivos secretos</span><strong>${lobby.rules.secretObjectives ? "Sí" : "No"}</strong></div>
        <div class="form-row"><span>Probabilidad visible</span><strong>${lobby.rules.showOdds !== false ? "Sí" : "No"}</strong></div>
        <div class="form-row"><span>Niebla de guerra</span><strong>${lobby.rules.fogOfWar ? "Sí" : "No"}</strong></div>
        <div class="form-row"><span>Reagrupamiento</span><strong>${fortMode === "strict" ? "Clásico" : "Libre"}</strong></div>
        <div class="form-row"><span>Bono de continente</span><strong>${contMode === "mandatory" ? "Obligatorio" : "Libre"}</strong></div>
        <div class="form-row"><span>Reloj</span><strong>${escapeHtml(describeClockConfig(clk))}</strong></div>
      `;
    }

    // Botón inferior
    footerEl.innerHTML = "";
    if (isHost) {
      const canStart = connectedCount >= 2;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btn-lobby-start";
      btn.className = "btn-wax";
      btn.style.cssText = "width:100%;padding:11px;font-size:1rem;";
      btn.disabled = !canStart;
      btn.textContent = lobby.resuming
        ? (canStart ? "Reanudar partida" : "Esperando al menos 2 jugadores...")
        : (canStart ? "Empezar partida" : "Esperando al menos 2 jugadores...");
      btn.addEventListener("click", () => onStartGame?.());
      footerEl.appendChild(btn);
    } else {
      const p = document.createElement("p");
      p.className = "lobby-wait-msg";
      p.textContent = lobby.resuming
        ? "Asiento recuperado. Esperando a que el anfitrión reanude..."
        : "Esperando a que el anfitrión inicie la partida...";
      footerEl.appendChild(p);
    }
  }

  return {
    show() {
      document.body.classList.remove("in-game");
      document.getElementById("landing-screen").classList.add("hidden");
      document.getElementById("game-screen").classList.add("hidden");
      document.getElementById("lobby-screen").classList.remove("hidden");
    },
    hide() {
      closeQrModal();
      document.getElementById("lobby-screen").classList.add("hidden");
    },
    setStatus,
    render
  };
}
