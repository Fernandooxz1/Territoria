// Modales de confirmación en pergamino (sin bloquear WebRTC/audio) + Toasts discretos

let pendingResolve = null;

export function initFeedbackUI() {
  const modal = document.getElementById("confirm-modal");
  const btnOk = document.getElementById("btn-confirm-ok");
  const btnCancel = document.getElementById("btn-confirm-cancel");
  if (!modal || modal.dataset.bound) return;
  modal.dataset.bound = "1";

  const finish = (result) => {
    modal.classList.add("hidden");
    const res = pendingResolve;
    pendingResolve = null;
    if (res) res(result);
  };

  btnOk?.addEventListener("click", () => finish(true));
  btnCancel?.addEventListener("click", () => finish(false));
  modal.addEventListener("click", (e) => {
    if (e.target === modal) finish(false);
  });
}

export function isConfirmModalOpen() {
  const modal = document.getElementById("confirm-modal");
  return Boolean(modal && !modal.classList.contains("hidden"));
}

export function closeConfirmModal(result = false) {
  const modal = document.getElementById("confirm-modal");
  if (!modal || modal.classList.contains("hidden")) return false;
  modal.classList.add("hidden");
  const res = pendingResolve;
  pendingResolve = null;
  if (res) res(result);
  return true;
}

export function askConfirm({
  title = "Confirmar",
  message = "",
  confirmText = "Confirmar",
  cancelText = "Cancelar",
  confirmClass = "btn-wax"
} = {}) {
  initFeedbackUI();
  const modal = document.getElementById("confirm-modal");
  if (!modal) return Promise.resolve(true);

  if (pendingResolve) {
    const prev = pendingResolve;
    pendingResolve = null;
    prev(false);
  }

  document.getElementById("confirm-modal-title").textContent = title;
  document.getElementById("confirm-modal-text").textContent = message;
  const btnOk = document.getElementById("btn-confirm-ok");
  const btnCancel = document.getElementById("btn-confirm-cancel");
  btnOk.textContent = confirmText;
  btnOk.className = confirmClass;
  btnCancel.textContent = cancelText;
  modal.classList.remove("hidden");

  return new Promise((resolve) => {
    pendingResolve = resolve;
  });
}

export function showToast(text, tone = "info", durationMs = 2400) {
  const stack = document.getElementById("toast-stack");
  if (!stack || !text) return;
  const item = document.createElement("div");
  item.className = `toast-item toast-${tone}`;
  item.textContent = text;
  stack.appendChild(item);

  setTimeout(() => {
    item.classList.add("leaving");
    setTimeout(() => item.remove(), 260);
  }, durationMs);
}
