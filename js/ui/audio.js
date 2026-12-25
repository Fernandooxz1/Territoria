import { loadMuted, loadSettings, saveMuted } from "../net/storage.js";

let soundMuted = loadMuted();
let audioSettings = loadSettings();
let audioCtx = null;
let userInteracted = false;
let inGameActive = false;

// ==================== SAMPLES DE EFECTOS DE SONIDO (.ogg) ====================
const SFX_SAMPLE_URLS = {
  parchment: "assets/audio/parchment.ogg",
  ring: "assets/audio/ring.ogg",
  metal: "assets/audio/metal.ogg",
  loot: "assets/audio/loot.ogg",
  supply: "assets/audio/supply.ogg",
  dice: "assets/audio/dice.ogg",
  typewriter: "assets/audio/typewriter.mp3"
};
const sfxBuffers = {};
let typewriterSlices = [];
let lastTypewriterIdx = -1;
let sfxPreloadStarted = false;

// ==================== AMBIENTE DE PUERTO (SOLO EN PARTIDA) ====================
let ambientRunning = false;
let ambientMasterGain = null;
let ambientSurfSrc = null;
let ambientFoamSrc = null;
let ambientLfo = null;
let ambientEventTimer = null;

// ==================== MÚSICA MEDIEVAL (ALTERNA MP3 + ÉPICA PROCEDURAL) ====================
let musicRunning = false;
let musicTrackMode = "mp3"; // "mp3" | "epic"
let tavernAudioEl = null;
let musicMasterGain = null;
let musicStepTimer = null;
let musicSwitchTimer = null;
let musicStep = 0;
let epicStepsPlayed = 0;
const EPIC_ROTATION_STEPS = 96; // 3 ciclos completos (~44s) antes de volver al MP3

// Progresión solemne en Re Menor épico (Dm → Bb → C → Am → Gm → Dm → Bb → A)
const EPIC_BASS = [
  73.42, 73.42, 73.42, 73.42,   // D2
  58.27, 58.27, 58.27, 58.27,   // Bb1
  65.41, 65.41, 65.41, 65.41,   // C2
  55.00, 55.00, 55.00, 55.00,   // A1
  98.00, 98.00, 98.00, 98.00,   // G2
  73.42, 73.42, 73.42, 73.42,   // D2
  58.27, 58.27, 65.41, 65.41,   // Bb1 → C2
  55.00, 55.00, 73.42, 73.42    // A1 → D2
];
const EPIC_FIFTH = [
  220.00, 0, 0, 0,  174.61, 0, 0, 0,  196.00, 0, 0, 0,  164.81, 0, 0, 0,
  146.83, 0, 0, 0,  220.00, 0, 0, 0,  174.61, 0, 196.00, 0,  164.81, 0, 220.00, 0
];
const EPIC_HORN = [
  293.66, 0, 0, 329.63,   349.23, 0, 293.66, 0,   329.63, 0, 261.63, 0,   220.00, 0, 0, 0,
  392.00, 0, 349.23, 0,   329.63, 0, 293.66, 0,   349.23, 0, 329.63, 0,   277.18, 0, 293.66, 0
];
const EPIC_DRUM = [
  2, 0, 0, 1,  2, 0, 1, 0,  2, 0, 0, 1,  2, 0, 1, 1,
  2, 0, 0, 1,  2, 0, 1, 0,  2, 0, 1, 0,  2, 1, 2, 0
];

function ensureAudioCtx() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    if (!sfxPreloadStarted) preloadSfxSamples(audioCtx);
    return audioCtx;
  } catch (_) {
    return null;
  }
}

function getAudioCtx() {
  if (soundMuted) return null;
  return ensureAudioCtx();
}

function extractTypewriterSlices(buffer) {
  const sr = buffer.sampleRate;
  const data = buffer.getChannelData(0);
  const winSize = Math.max(1, Math.floor(sr * 0.01)); // Ventanas de 10ms
  const winCount = Math.floor(data.length / winSize);
  const peaks = new Float32Array(winCount);
  let globalMax = 0;

  for (let w = 0; w < winCount; w++) {
    let p = 0;
    const start = w * winSize;
    const end = Math.min(data.length, start + winSize);
    for (let i = start; i < end; i++) {
      const a = Math.abs(data[i]);
      if (a > p) p = a;
    }
    peaks[w] = p;
    if (p > globalMax) globalMax = p;
  }

  const slices = [];
  if (globalMax > 0.01) {
    const threshold = globalMax * 0.28;
    const minGapWins = 16; // Mínimo 160ms entre golpes detectados
    let lastW = -minGapWins;
    for (let w = 1; w < winCount - 12; w++) {
      if (w - lastW < minGapWins) continue;
      if (peaks[w] >= threshold && peaks[w] >= peaks[w - 1] && peaks[w] >= peaks[w + 1]) {
        const offset = Math.max(0, (w * winSize) / sr - 0.006);
        const duration = Math.min(0.115, buffer.duration - offset);
        if (duration >= 0.045) {
          slices.push({ offset, duration });
          lastW = w;
          if (slices.length >= 14) break;
        }
      }
    }
  }

  if (slices.length === 0 && buffer.duration > 0.1) {
    const step = Math.min(0.25, buffer.duration / 6);
    for (let i = 0; i < 6; i++) {
      const off = i * step;
      if (off + 0.09 < buffer.duration) slices.push({ offset: off, duration: 0.1 });
    }
  }
  return slices;
}

function playTypewriterKey(ctx, gainVal) {
  const buf = sfxBuffers.typewriter;
  if (!buf || typewriterSlices.length === 0) return false;
  try {
    let idx = Math.floor(Math.random() * typewriterSlices.length);
    if (typewriterSlices.length > 1 && idx === lastTypewriterIdx) {
      idx = (idx + 1) % typewriterSlices.length;
    }
    lastTypewriterIdx = idx;
    const slice = typewriterSlices[idx];
    const rate = 0.96 + Math.random() * 0.09;
    const playDur = slice.duration / rate;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;

    const g = ctx.createGain();
    const peak = Math.max(0.01, Math.min(1.5, gainVal));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.003);
    g.gain.setValueAtTime(peak, t + Math.max(0.004, playDur - 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t + playDur);

    src.connect(g).connect(ctx.destination);
    src.start(t, slice.offset, slice.duration);
    return true;
  } catch (_) {
    return false;
  }
}

function preloadSfxSamples(ctx) {
  sfxPreloadStarted = true;
  for (const [key, url] of Object.entries(SFX_SAMPLE_URLS)) {
    fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((buf) => (buf ? ctx.decodeAudioData(buf) : null))
      .then((decoded) => {
        if (decoded) {
          sfxBuffers[key] = decoded;
          if (key === "typewriter") {
            typewriterSlices = extractTypewriterSlices(decoded);
          }
        }
      })
      .catch(() => {});
  }
}

function playDecodedSample(ctx, key, gainVal, rate = 1.0) {
  const buf = sfxBuffers[key];
  if (!buf) return false;
  try {
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1.5, gainVal));
    src.connect(g).connect(ctx.destination);
    src.start();
    return true;
  } catch (_) {
    return false;
  }
}

function createNoiseBuffer(ctx, seconds = 6, type = "brown") {
  const sampleRate = ctx.sampleRate;
  const len = Math.floor(sampleRate * seconds);
  const buffer = ctx.createBuffer(1, len, sampleRate);
  const data = buffer.getChannelData(0);
  if (type === "brown") {
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.024 * white) / 1.024;
      data[i] = last * 3.8;
    }
  } else {
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2 + w * 0.08) * 1.4;
    }
  }
  const fade = Math.min(4096, Math.floor(len / 8));
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    data[len - fade + i] = data[len - fade + i] * (1 - t) + data[i] * t;
  }
  return buffer;
}

function playSeagull(ctx, dest, vol) {
  const t = ctx.currentTime;
  const calls = Math.random() < 0.55 ? 2 : 1;
  for (let c = 0; c < calls; c++) {
    const start = t + c * (0.48 + Math.random() * 0.16);
    const dur = 0.34 + Math.random() * 0.14;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    const baseF = 1650 + Math.random() * 450;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(baseF * 0.86, start);
    osc.frequency.exponentialRampToValueAtTime(baseF * 1.12, start + dur * 0.3);
    osc.frequency.exponentialRampToValueAtTime(baseF * 0.68, start + dur);

    filt.type = "bandpass";
    filt.frequency.setValueAtTime(baseF, start);
    filt.Q.value = 2.8;

    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(0.11 * vol, start + dur * 0.22);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(filt).connect(g).connect(dest);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }
}

function triggerHarborAccent() {
  if (!ambientRunning || soundMuted || !audioSettings.ambientEnabled || !inGameActive || document.hidden) return;
  const ctx = ensureAudioCtx();
  if (!ctx || !ambientMasterGain) return;
  const vol = Math.max(0.08, audioSettings.ambientVolume);
  const roll = Math.random();

  if (roll < 0.52) {
    playSeagull(ctx, ctx.destination, vol);
  } else if (roll < 0.82) {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(95 + Math.random() * 25, t);
    osc.frequency.exponentialRampToValueAtTime(56 + Math.random() * 14, t + 0.58);
    filt.type = "bandpass";
    filt.frequency.setValueAtTime(240, t);
    filt.Q.value = 3.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.075 * vol, t + 0.14);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.64);
    osc.connect(filt).connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.68);
  } else {
    const t = ctx.currentTime;
    const freqs = [587.3, 880, 1174.6];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      const peak = (idx === 0 ? 0.055 : 0.022) * vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4 - idx * 0.4);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 2.5);
    });
  }
}

function scheduleNextHarborAccent() {
  if (ambientEventTimer) {
    clearTimeout(ambientEventTimer);
    ambientEventTimer = null;
  }
  if (!ambientRunning || document.hidden) return;
  const delayMs = 9000 + Math.floor(Math.random() * 14000);
  ambientEventTimer = setTimeout(() => {
    triggerHarborAccent();
    scheduleNextHarborAccent();
  }, delayMs);
}

function stopAmbientNodes() {
  ambientRunning = false;
  if (ambientEventTimer) {
    clearTimeout(ambientEventTimer);
    ambientEventTimer = null;
  }
  try { ambientSurfSrc?.stop(); } catch (_) {}
  try { ambientFoamSrc?.stop(); } catch (_) {}
  try { ambientLfo?.stop(); } catch (_) {}
  try { ambientSurfSrc?.disconnect(); } catch (_) {}
  try { ambientFoamSrc?.disconnect(); } catch (_) {}
  try { ambientLfo?.disconnect(); } catch (_) {}
  try { ambientMasterGain?.disconnect(); } catch (_) {}
  ambientSurfSrc = null;
  ambientFoamSrc = null;
  ambientLfo = null;
  ambientMasterGain = null;
}

function startAmbientNodes() {
  if (ambientRunning || soundMuted || !audioSettings.ambientEnabled || !inGameActive || document.hidden || !userInteracted) return;
  const ctx = ensureAudioCtx();
  if (!ctx) return;

  try {
    const surf = ctx.createBufferSource();
    surf.buffer = createNoiseBuffer(ctx, 6, "brown");
    surf.loop = true;
    const surfFilter = ctx.createBiquadFilter();
    surfFilter.type = "lowpass";
    surfFilter.frequency.value = 360;
    surfFilter.Q.value = 0.8;
    const surfGain = ctx.createGain();
    surfGain.gain.value = 0.72;

    const foam = ctx.createBufferSource();
    foam.buffer = createNoiseBuffer(ctx, 6, "pink");
    foam.loop = true;
    const foamFilter = ctx.createBiquadFilter();
    foamFilter.type = "bandpass";
    foamFilter.frequency.value = 880;
    foamFilter.Q.value = 0.75;
    const foamGain = ctx.createGain();
    foamGain.gain.value = 0.24;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.12;
    const lfoSurfDepth = ctx.createGain();
    lfoSurfDepth.gain.value = 0.3;
    const lfoFoamDepth = ctx.createGain();
    lfoFoamDepth.gain.value = 0.18;
    lfo.connect(lfoSurfDepth).connect(surfGain.gain);
    lfo.connect(lfoFoamDepth).connect(foamGain.gain);

    const master = ctx.createGain();
    const targetGain = Math.max(0, Math.min(1, audioSettings.ambientVolume)) * 0.75;
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.35);

    surf.connect(surfFilter).connect(surfGain).connect(master);
    foam.connect(foamFilter).connect(foamGain).connect(master);
    master.connect(ctx.destination);

    surf.start();
    foam.start();
    lfo.start();

    ambientSurfSrc = surf;
    ambientFoamSrc = foam;
    ambientLfo = lfo;
    ambientMasterGain = master;
    ambientRunning = true;

    ambientEventTimer = setTimeout(() => {
      triggerHarborAccent();
      scheduleNextHarborAccent();
    }, 2500 + Math.floor(Math.random() * 2500));
  } catch (_) {
    stopAmbientNodes();
  }
}

// ==================== MÚSICA MEDIEVAL: ROTACIÓN MP3 ↔ ÉPICA ====================

function playEpicStep() {
  if (!musicRunning || musicTrackMode !== "epic" || soundMuted || !audioSettings.musicEnabled || document.hidden) return;
  const ctx = ensureAudioCtx();
  if (!ctx || !musicMasterGain) return;
  const t = ctx.currentTime + 0.02;
  const idx = musicStep % EPIC_BASS.length;

  if (idx % 4 === 0 || (idx === 26 || idx === 30)) {
    const bassFreq = EPIC_BASS[idx];
    const dur = (idx >= 24) ? 0.96 : 1.92;
    [1, 2].forEach((mult, i) => {
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = i === 0 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(bassFreq * mult, t);
      filt.type = "lowpass";
      filt.frequency.setValueAtTime(i === 0 ? 230 : 380, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.1, t + 0.24);
      g.gain.setValueAtTime(i === 0 ? 0.14 : 0.085, t + dur - 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
      osc.connect(filt).connect(g).connect(musicMasterGain);
      osc.start(t);
      osc.stop(t + dur + 0.2);
    });
  }

  const fifthFreq = EPIC_FIFTH[idx];
  if (fifthFreq > 0) {
    const dur = (idx >= 24) ? 0.95 : 1.85;
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(fifthFreq, t);
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(560, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.075, t + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    osc.connect(filt).connect(g).connect(musicMasterGain);
    osc.start(t);
    osc.stop(t + dur + 0.2);
  }

  const hornFreq = EPIC_HORN[idx];
  if (hornFreq > 0) {
    const osc = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(hornFreq, t);
    filt.type = "lowpass";
    filt.frequency.setValueAtTime(680, t);
    filt.frequency.linearRampToValueAtTime(1050, t + 0.25);
    filt.frequency.exponentialRampToValueAtTime(520, t + 1.15);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.14);
    g.gain.setValueAtTime(0.09, t + 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
    osc.connect(filt).connect(g).connect(musicMasterGain);
    osc.start(t);
    osc.stop(t + 1.3);
  }

  const drumHit = EPIC_DRUM[idx];
  if (drumHit > 0) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    const startF = drumHit === 2 ? 112 : 88;
    const endF = drumHit === 2 ? 42 : 48;
    osc.frequency.setValueAtTime(startF, t);
    osc.frequency.exponentialRampToValueAtTime(endF, t + 0.26);
    g.gain.setValueAtTime(drumHit === 2 ? 0.28 : 0.13, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (drumHit === 2 ? 0.36 : 0.22));
    osc.connect(g).connect(musicMasterGain);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  musicStep = (musicStep + 1) % EPIC_BASS.length;
  epicStepsPlayed++;

  // Al terminar 3 ciclos de la épica, rotar al MP3 descargado
  if (epicStepsPlayed >= EPIC_ROTATION_STEPS) {
    stopEpicOnly();
    musicTrackMode = "mp3";
    musicSwitchTimer = setTimeout(() => {
      musicSwitchTimer = null;
      if (musicRunning && !soundMuted && audioSettings.musicEnabled && !document.hidden) {
        startMp3Track();
      }
    }, 1200);
  }
}

function stopEpicOnly() {
  if (musicStepTimer) {
    clearInterval(musicStepTimer);
    musicStepTimer = null;
  }
  try { musicMasterGain?.disconnect(); } catch (_) {}
  musicMasterGain = null;
}

function startEpicTrack() {
  stopEpicOnly();
  const ctx = ensureAudioCtx();
  if (!ctx) return;
  try {
    const master = ctx.createGain();
    const targetGain = Math.max(0, Math.min(1, audioSettings.musicVolume)) * 0.62;
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.35);
    master.connect(ctx.destination);

    musicMasterGain = master;
    epicStepsPlayed = 0;
    playEpicStep();
    musicStepTimer = setInterval(playEpicStep, 460);
  } catch (_) {
    stopEpicOnly();
  }
}

function ensureTavernAudioEl() {
  if (tavernAudioEl) return tavernAudioEl;
  const el = new Audio("assets/audio/tavern.mp3");
  el.preload = "auto";
  el.loop = false;
  el.addEventListener("ended", () => {
    if (!musicRunning || soundMuted || !audioSettings.musicEnabled || document.hidden) return;
    musicTrackMode = "epic";
    musicSwitchTimer = setTimeout(() => {
      musicSwitchTimer = null;
      if (musicRunning && !soundMuted && audioSettings.musicEnabled && !document.hidden) {
        startEpicTrack();
      }
    }, 1200);
  });
  el.addEventListener("error", () => {
    if (musicRunning && musicTrackMode === "mp3") {
      musicTrackMode = "epic";
      startEpicTrack();
    }
  });
  tavernAudioEl = el;
  return el;
}

function startMp3Track() {
  stopEpicOnly();
  const el = ensureTavernAudioEl();
  el.volume = Math.max(0, Math.min(1, audioSettings.musicVolume * 0.72));
  if (el.ended) el.currentTime = 0;
  el.play().catch(() => {
    // Fallback a la épica procedural si falla la reproducción del MP3
    if (musicRunning && musicTrackMode === "mp3") {
      musicTrackMode = "epic";
      startEpicTrack();
    }
  });
}

function stopMusicNodes() {
  musicRunning = false;
  if (musicSwitchTimer) {
    clearTimeout(musicSwitchTimer);
    musicSwitchTimer = null;
  }
  stopEpicOnly();
  if (tavernAudioEl) {
    try { tavernAudioEl.pause(); } catch (_) {}
  }
}

function startMusicNodes() {
  if (musicRunning || soundMuted || !audioSettings.musicEnabled || document.hidden || !userInteracted) return;
  musicRunning = true;
  if (musicTrackMode === "mp3") {
    startMp3Track();
  } else {
    startEpicTrack();
  }
}

export function syncAudioChannels() {
  // 1. Ambiente de puerto (SOLO en partida)
  if (soundMuted || !audioSettings.ambientEnabled || !inGameActive || document.hidden) {
    if (ambientRunning) stopAmbientNodes();
  } else if (userInteracted) {
    if (!ambientRunning) {
      startAmbientNodes();
    } else if (ambientMasterGain && audioCtx) {
      const targetGain = Math.max(0, Math.min(1, audioSettings.ambientVolume)) * 0.75;
      ambientMasterGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.15);
    }
  }

  // 2. Música medieval (alterna MP3 descargado ↔ épica procedural)
  if (soundMuted || !audioSettings.musicEnabled || document.hidden) {
    if (musicRunning) stopMusicNodes();
  } else if (userInteracted) {
    if (!musicRunning) {
      startMusicNodes();
    } else {
      if (musicTrackMode === "mp3" && tavernAudioEl) {
        tavernAudioEl.volume = Math.max(0, Math.min(1, audioSettings.musicVolume * 0.72));
      } else if (musicMasterGain && audioCtx) {
        const targetGain = Math.max(0, Math.min(1, audioSettings.musicVolume)) * 0.62;
        musicMasterGain.gain.setTargetAtTime(targetGain, audioCtx.currentTime, 0.15);
      }
    }
  }
}

export function setInGameAudio(active) {
  const next = Boolean(active);
  if (inGameActive === next) return;
  inGameActive = next;
  syncAudioChannels();
}

export function applyAudioSettings(nextSettings) {
  audioSettings = { ...audioSettings, ...nextSettings };
  syncAudioChannels();
}

export function initAudioLifecycle() {
  const onFirstGesture = () => {
    userInteracted = true;
    ensureAudioCtx();
    syncAudioChannels();
    window.removeEventListener("pointerdown", onFirstGesture);
    window.removeEventListener("keydown", onFirstGesture);
  };
  window.addEventListener("pointerdown", onFirstGesture, { passive: true });
  window.addEventListener("keydown", onFirstGesture, { passive: true });

  // Efecto de pergamino en todos los botones de la interfaz
  document.addEventListener("click", (e) => {
    const btn = e.target?.closest?.("button");
    if (!btn || btn.disabled) return;
    if (btn.id === "btn-mute" || btn.id === "btn-roll-dice" || btn.id === "btn-attack-all") return;
    if (btn.classList.contains("reaction-btn")) {
      playSfx("reaction");
      return;
    }
    playSfx("click");
  }, { passive: true });

  // Efecto de máquina de escribir al tipear en campos de texto (nickname, código, slots)
  document.addEventListener("keydown", (e) => {
    const el = e.target;
    if (!el || el.tagName !== "INPUT") return;
    const t = (el.type || "text").toLowerCase();
    if (t !== "text" && t !== "search") return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete") {
      playSfx("typewriter");
    }
  }, { passive: true });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      if (ambientRunning) stopAmbientNodes();
      if (musicRunning) stopMusicNodes();
    } else {
      syncAudioChannels();
    }
  });
}

export function isAmbientRunning() {
  return ambientRunning;
}

export function isMusicRunning() {
  return musicRunning;
}

export function isMuted() {
  return soundMuted;
}

export function toggleMute() {
  soundMuted = !soundMuted;
  saveMuted(soundMuted);
  updateMuteButton();
  syncAudioChannels();
  if (!soundMuted) playSfx("click");
  return soundMuted;
}

export function updateMuteButton() {
  const btn = document.getElementById("btn-mute");
  if (!btn) return;
  btn.textContent = soundMuted ? "🔇" : "🔊";
  btn.setAttribute("aria-pressed", String(soundMuted));
}

export function playSfx(type) {
  if (soundMuted) return;
  const sfxScale = typeof audioSettings.sfxVolume === "number" ? audioSettings.sfxVolume : 0.85;
  if (sfxScale <= 0.005) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;

    // Usar samples .ogg descargados cuando correspondan (con fallback procedural instantáneo)
    if (type === "click") {
      if (playDecodedSample(ctx, "parchment", 0.52 * sfxScale, 0.96 + Math.random() * 0.08)) return;
    } else if (type === "select") {
      if (playDecodedSample(ctx, "ring", 0.58 * sfxScale, 0.98 + Math.random() * 0.06)) return;
    } else if (type === "place") {
      if (playDecodedSample(ctx, "ring", 0.65 * sfxScale, 0.94 + Math.random() * 0.14)) return;
    } else if (type === "supply") {
      if (playDecodedSample(ctx, "supply", 0.72 * sfxScale, 0.96 + Math.random() * 0.08)) return;
    } else if (type === "dice") {
      if (playDecodedSample(ctx, "dice", 0.72 * sfxScale, 0.95 + Math.random() * 0.1)) return;
    } else if (type === "typewriter") {
      if (playTypewriterKey(ctx, 0.72 * sfxScale)) return;
    } else if (type === "hit") {
      if (playDecodedSample(ctx, "metal", 0.72 * sfxScale, 0.94 + Math.random() * 0.12)) return;
    } else if (type === "conquer") {
      if (playDecodedSample(ctx, "loot", 0.75 * sfxScale, 1.0)) return;
    } else if (type === "victory") {
      playDecodedSample(ctx, "loot", 0.85 * sfxScale, 0.95);
    }

    const t = ctx.currentTime;
    const tone = (freqStart, freqEnd, start, dur, wave, peakGain) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freqStart, start);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
      }
      gain.gain.setValueAtTime(peakGain * sfxScale, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    };

    if (type === "click") {
      tone(520, 340, t, 0.04, "triangle", 0.055);
    } else if (type === "select") {
      tone(360, 480, t, 0.05, "triangle", 0.065);
    } else if (type === "reaction") {
      tone(440, 620, t, 0.06, "sine", 0.07);
      tone(620, 740, t + 0.05, 0.06, "sine", 0.06);
    } else if (type === "place") {
      tone(280, 430, t, 0.065, "triangle", 0.09);
    } else if (type === "dice") {
      tone(190, 90, t, 0.035, "square", 0.07);
      tone(210, 95, t + 0.06, 0.035, "square", 0.07);
      tone(180, 85, t + 0.12, 0.035, "square", 0.07);
    } else if (type === "hit") {
      tone(150, 55, t, 0.11, "triangle", 0.14);
    } else if (type === "conquer") {
      tone(392, 392, t, 0.11, "triangle", 0.15);
      tone(523.25, 523.25, t + 0.08, 0.14, "triangle", 0.15);
    } else if (type === "turn") {
      tone(523.25, 523.25, t, 0.08, "sine", 0.1);
      tone(659.25, 659.25, t + 0.07, 0.1, "sine", 0.1);
    } else if (type === "victory") {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => tone(f, f, t + i * 0.095, 0.14, "triangle", 0.15));
    } else if (type === "tick") {
      tone(880, 660, t, 0.055, "sine", 0.07);
    } else if (type === "typewriter") {
      tone(980, 310, t, 0.022, "square", 0.035);
    }
  } catch (_) {}
}
