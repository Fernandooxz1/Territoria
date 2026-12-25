import { loadSettings, saveSettings } from "../net/storage.js";
import { applyAudioSettings, initAudioLifecycle, playSfx } from "./audio.js";

export function applyPersonalSettings(settings) {
  const s = settings || loadSettings();
  document.body.classList.toggle("lite-mode", Boolean(s.liteMode));
  applyAudioSettings(s);
}

export function initSettingsModal() {
  initAudioLifecycle();
  applyPersonalSettings(loadSettings());

  const modal = document.getElementById("settings-modal");
  const musicToggle = document.getElementById("set-music-enabled");
  const musicVol = document.getElementById("set-music-vol");
  const musicVal = document.getElementById("set-music-vol-val");
  const ambToggle = document.getElementById("set-ambient-enabled");
  const ambVol = document.getElementById("set-ambient-vol");
  const ambVal = document.getElementById("set-ambient-vol-val");
  const sfxVol = document.getElementById("set-sfx-vol");
  const sfxVal = document.getElementById("set-sfx-vol-val");
  const liteToggle = document.getElementById("set-lite-mode");

  function syncControlsFromStorage() {
    const s = loadSettings();
    if (musicToggle) musicToggle.checked = Boolean(s.musicEnabled);
    if (musicVol) musicVol.value = String(Math.round(s.musicVolume * 100));
    if (musicVal) musicVal.textContent = `${Math.round(s.musicVolume * 100)}%`;
    if (ambToggle) ambToggle.checked = Boolean(s.ambientEnabled);
    if (ambVol) ambVol.value = String(Math.round(s.ambientVolume * 100));
    if (ambVal) ambVal.textContent = `${Math.round(s.ambientVolume * 100)}%`;
    if (sfxVol) sfxVol.value = String(Math.round(s.sfxVolume * 100));
    if (sfxVal) sfxVal.textContent = `${Math.round(s.sfxVolume * 100)}%`;
    if (liteToggle) liteToggle.checked = Boolean(s.liteMode);
  }

  function open() {
    syncControlsFromStorage();
    modal?.classList.remove("hidden");
  }

  function close() {
    modal?.classList.add("hidden");
  }

  document.getElementById("btn-settings-landing")?.addEventListener("click", open);
  document.getElementById("btn-settings-board")?.addEventListener("click", open);
  document.getElementById("btn-settings-close")?.addEventListener("click", close);

  modal?.addEventListener("click", (e) => {
    if (e.target === modal) close();
  });

  musicToggle?.addEventListener("change", () => {
    const next = saveSettings({ musicEnabled: musicToggle.checked });
    applyPersonalSettings(next);
  });

  musicVol?.addEventListener("input", () => {
    const pct = Number(musicVol.value) || 0;
    if (musicVal) musicVal.textContent = `${pct}%`;
    const next = saveSettings({ musicVolume: pct / 100 });
    applyPersonalSettings(next);
  });

  ambToggle?.addEventListener("change", () => {
    const next = saveSettings({ ambientEnabled: ambToggle.checked });
    applyPersonalSettings(next);
  });

  ambVol?.addEventListener("input", () => {
    const pct = Number(ambVol.value) || 0;
    if (ambVal) ambVal.textContent = `${pct}%`;
    const next = saveSettings({ ambientVolume: pct / 100 });
    applyPersonalSettings(next);
  });

  sfxVol?.addEventListener("input", () => {
    const pct = Number(sfxVol.value) || 0;
    if (sfxVal) sfxVal.textContent = `${pct}%`;
    const next = saveSettings({ sfxVolume: pct / 100 });
    applyPersonalSettings(next);
  });

  sfxVol?.addEventListener("change", () => {
    playSfx("place");
  });

  liteToggle?.addEventListener("change", () => {
    const next = saveSettings({ liteMode: liteToggle.checked });
    applyPersonalSettings(next);
  });

  return { open, close, syncControlsFromStorage };
}
