// JumpVerse only (Paul 2026-12-17): device settings, the short signal beeps, and a small original WebAudio loop.
// Everything is synthesised in the browser — no audio files are added, so the bundle stays ~48 KB and first paint
// is untouched. Imported by main.ts (the Jumpverse entry) only; WordForge and the hub never load it.

export interface JvSettings {
  sound: boolean;
  music: boolean;
}

const SETTINGS_KEY = 'signal-rift-settings-v1';

function readSettings(): JvSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as { sound?: unknown; music?: unknown };
    return { sound: raw.sound !== false, music: raw.music !== false };
  } catch {
    return { sound: true, music: true };
  }
}

let settings: JvSettings = readSettings();

export function getSettings(): JvSettings {
  return { ...settings };
}

export function saveSettings(next: JvSettings): JvSettings {
  settings = { sound: next.sound !== false, music: next.music !== false };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* settings are optional */
  }
  return getSettings();
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audioContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    return ctx;
  } catch {
    return null;
  }
}

function wake(c: AudioContext) {
  if (c.state === 'suspended') void c.resume().catch(() => { /* needs a gesture */ });
}

// Short UI / gameplay beeps (jump, portal, checkpoint, clear, death). Quiet triangle, ~100 ms.
export function sfx(freq = 440): void {
  if (!settings.sound) return;
  const c = audioContext();
  if (!c || !master) return;
  wake(c);
  try {
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.05, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.11);
  } catch {
    /* audio is optional */
  }
}

// ---- The 128 BPM signal loop ---------------------------------------------------------------
// A two-bar, 32-step pattern: soft kick on every beat, a closed hat on the off-beat eighths,
// a triangle bass on the beats and a quiet pentatonic pluck. Levels hand in their own BPM
// (128 + 5 per level), so the loop follows the same tempo the background pulse uses.
const BASS = [110, 110, 130.81, 110, 98, 98, 130.81, 164.81];           // A2 A2 C3 A2 / G2 G2 C3 E3
const ARP = [
  440, 0, 0, 659.25, 0, 523.25, 0, 0, 587.33, 0, 440, 0, 523.25, 0, 392, 0,
  440, 0, 0, 659.25, 0, 523.25, 0, 0, 659.25, 0, 587.33, 0, 523.25, 0, 440, 0,
];

let musicTimer: number | null = null;
let musicBpm = 0;
let musicStep = 0;
let musicNext = 0;
let musicGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;

function noise(c: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const len = Math.floor(c.sampleRate * 0.06);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  noiseBuffer = buf;
  return buf;
}

function kick(c: AudioContext, t: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(46, t + 0.11);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.26, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  osc.connect(gain);
  gain.connect(musicGain!);
  osc.start(t);
  osc.stop(t + 0.22);
}

function hat(c: AudioContext, t: number) {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const hp = c.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 6500;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0.05, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
  src.connect(hp);
  hp.connect(gain);
  gain.connect(musicGain!);
  src.start(t);
  src.stop(t + 0.06);
}

function bass(c: AudioContext, t: number, freq: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  osc.connect(gain);
  gain.connect(musicGain!);
  osc.start(t);
  osc.stop(t + 0.32);
}

function pluck(c: AudioContext, t: number, freq: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.034, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(gain);
  gain.connect(musicGain!);
  osc.start(t);
  osc.stop(t + 0.18);
}

function scheduleStep(step: number, t: number) {
  const c = ctx;
  if (!c || !musicGain) return;
  const s16 = step % 16;
  const bar = Math.floor(step / 16) % 2;
  if (s16 % 4 === 0) {
    kick(c, t);
    bass(c, t, BASS[(bar * 4 + s16 / 4) % BASS.length] ?? 110);
  }
  if (s16 % 4 === 2) hat(c, t);
  const note = ARP[(bar * 16 + s16) % ARP.length] ?? 0;
  if (note) pluck(c, t, note);
}

export function startMusic(bpm = 128): void {
  if (!settings.sound || !settings.music) return;
  const c = audioContext();
  if (!c || !master) return;
  wake(c);
  if (musicTimer !== null) {
    if (Math.abs(musicBpm - bpm) < 0.01) return;
    stopMusic();
  }
  musicBpm = bpm;
  musicStep = 0;
  const gain = c.createGain();
  gain.gain.value = 0.55;
  gain.connect(master);
  musicGain = gain;
  musicNext = c.currentTime + 0.08;
  const stepDur = 60 / bpm / 4;
  musicTimer = window.setInterval(() => {
    const cc = ctx;
    if (!cc) return;
    while (musicNext < cc.currentTime + 0.12) {
      try {
        scheduleStep(musicStep, musicNext);
      } catch {
        /* a missed step is fine */
      }
      musicStep += 1;
      musicNext += stepDur;
    }
  }, 25);
}

export function stopMusic(): void {
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  musicBpm = 0;
  musicStep = 0;
  musicNext = 0;
  const gain = musicGain;
  musicGain = null;
  if (gain && ctx) {
    try {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.025);
    } catch {
      /* ignore */
    }
    window.setTimeout(() => {
      try {
        gain.disconnect();
      } catch {
        /* ignore */
      }
    }, 180);
  }
}

// Read by the ?bot test hook (and handy in the console) to confirm the loop really runs.
export function audioState(): { running: boolean; bpm: number; ctx: string; sound: boolean; music: boolean } {
  return { running: musicTimer !== null, bpm: musicBpm, ctx: ctx ? ctx.state : 'none', sound: settings.sound, music: settings.music };
}
