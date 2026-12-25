import { emblemSvgHtml } from "../data/emblems.js";

export const REACTIONS = [
  { id: "angry", label: "😠", kind: "emoji" },
  { id: "laugh", label: "😂", kind: "emoji" },
  { id: "what", label: "❓", kind: "emoji" },
  { id: "thanks", label: "¡Gracias!", kind: "phrase" },
  { id: "gg", label: "¡Bien jugado!", kind: "phrase" },
  { id: "sure", label: "¿Estás seguro?", kind: "phrase" }
];

const COOLDOWN_MS = 2500;
let lastSentAt = 0;

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => (
    { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[ch]
  ));
}

export function getReactionById(id) {
  return REACTIONS.find((r) => r.id === id) || null;
}

export function initReactionsBar(onSendReaction) {
  const bar = document.getElementById("reactions-bar");
  if (!bar || bar.dataset.bound) return;
  bar.dataset.bound = "1";
  bar.innerHTML = "";

  for (const r of REACTIONS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "reaction-btn " + (r.kind === "emoji" ? "is-emoji" : "is-phrase");
    btn.dataset.reactionId = r.id;
    btn.textContent = r.label;
    btn.addEventListener("click", () => {
      const now = performance.now();
      if (now - lastSentAt < COOLDOWN_MS) return;
      lastSentAt = now;
      bar.classList.add("cooldown");
      setTimeout(() => bar.classList.remove("cooldown"), COOLDOWN_MS);
      onSendReaction?.(r.id);
    });
    bar.appendChild(btn);
  }
}

export function showReactionBubble({ reactionId, playerName, colorHex, emblemId }) {
  const host = document.getElementById("reaction-bubbles");
  const item = getReactionById(reactionId);
  if (!host || !item) return;

  const bubble = document.createElement("div");
  bubble.className = "reaction-bubble";
  bubble.style.borderColor = colorHex || "var(--brass)";
  bubble.innerHTML = `
    <span class="rb-who" style="background:${colorHex || "#36271c"}">${emblemSvgHtml(emblemId, 15)}</span>
    <span class="rb-name">${escapeHtml(playerName || "")}</span>
    <span class="rb-msg ${item.kind === "emoji" ? "is-emoji" : ""}">${escapeHtml(item.label)}</span>
  `;
  host.appendChild(bubble);

  // Máximo 3 burbujas visibles a la vez
  while (host.children.length > 3) {
    host.firstChild.remove();
  }

  setTimeout(() => {
    bubble.classList.add("leaving");
    setTimeout(() => bubble.remove(), 320);
  }, 2600);
}
