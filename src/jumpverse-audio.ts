// JumpVerse only (Paul 2026-12-17; music tracks 2026-12-18): device settings, the short signal beeps, the original
// WebAudio signal loop, and the two ROOMVERSE Music Lounge recordings — Late-Night Game (808 / electro) and
// First Train After Rain (warm synth + nylon, the 61.5 s remix).
//
// No audio file is bundled into this repo: the effects and the signal loop are synthesised in the browser, and the two
// recordings stream from paulstradecraft.com only while a run is live (lazy `new Audio()`, never at first paint).
// If a recording cannot be fetched or played, the run falls back to the signal loop so the game is never silent.
// Imported by main.ts (the Jumpverse entry) only; WordForge and the hub never load it.

export type JvMusicTrack = 'late-night-game' | 'first-train' | 'signal';

export interface JvTrackDef {
  id: JvMusicTrack;
  title: string;
  zh: string;
  note: string;
  /** Music Lounge / MG recording URL (absolute; shared in place, no copy in this repo). */
  url?: string;
}

export const MUSIC_TRACKS: JvTrackDef[] = [
  {
    id: 'late-night-game',
    title: 'Late-Night Game',
    zh: '夜戰',
    note: '808 low end · electro · 41 s loop',
    url: 'https://paulstradecraft.com/mg-mini-demo/assets/mg-late-night-game.mp3',
  },
  {
    id: 'first-train',
    title: 'First Train After Rain',
    zh: '雨霽首班車',
    note: 'warm synth + nylon · 61.5 s',
    url: 'https://paulstradecraft.com/music-lounge/first-train.m4a?v=ec76cfb913',
  },
  { id: 'signal', title: 'Signal loop', zh: '原創訊號', note: 'original WebAudio · follows level BPM' },
];

export const DEFAULT_TRACK: JvMusicTrack = 'late-night-game';

export function trackDef(id: JvMusicTrack): JvTrackDef {
  return MUSIC_TRACKS.find(t => t.id === id) ?? MUSIC_TRACKS[0];
}

export interface JvSettings {
  sound: boolean;
  music: boolean;
  track: JvMusicTrack;
}

const SETTINGS_KEY = 'signal-rift-settings-v1';

function readSettings(): JvSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') as { sound?: unknown; music?: unknown; track?: unknown };
    const track = typeof raw.track === 'string' && MUSIC_TRACKS.some(t => t.id === raw.track) ? raw.track as JvMusicTrack : DEFAULT_TRACK;
    return { sound: raw.sound !== false, music: raw.music !== false, track };
  } catch {
    return { sound: true, music: true, track: DEFAULT_TRACK };
  }
}

let settings: JvSettings = readSettings();

export function getSettings(): JvSettings {
  return { ...settings };
}

export function saveSettings(next: JvSettings): JvSettings {
  const track = MUSIC_TRACKS.some(t => t.id === next.track) ? next.track : DEFAULT_TRACK;
  settings = { sound: next.sound !== false, music: next.music !== false, track };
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

// ---- The original 128 BPM signal loop ------------------------------------------------------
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

function startSynth(bpm: number): void {
  const c = audioContext();
  if (!c || !master) return;
  wake(c);
  if (musicTimer !== null) {
    if (Math.abs(musicBpm - bpm) < 0.01) return;
    stopSynth();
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

function stopSynth(): void {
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

// ---- The two shared ROOMVERSE recordings ---------------------------------------------------
// Streamed from paulstradecraft.com in place (same files the Music Lounge / MG player use): no copy in this repo and
// no re-encode.  The element is created only when a run starts, loops while the run is live, and is released when the
// run ends / the view changes / Settings pauses the run (stopMusic clears the source so the phone can idle).
let song: HTMLAudioElement | null = null;
let songId: JvMusicTrack | null = null;
let songFallback = false;

function stopSong(): void {
  const a = song;
  song = null;
  songId = null;
  if (!a) return;
  try {
    a.pause();
    a.removeAttribute('src');
    a.load();
    a.remove();
  } catch {
    /* ignore */
  }
}

function startSong(id: JvMusicTrack, bpm: number): void {
  const def = trackDef(id);
  if (!def.url) {
    startSynth(bpm);
    return;
  }
  stopSynth();
  if (song && songId === id) {
    if (!song.paused) return;
    const again = song;
    const retry = again.play();
    if (retry && typeof retry.catch === 'function') {
      retry.catch(() => {
        if (song !== again) return;
        songFallback = true;
        stopSong();
        startSynth(bpm);
      });
    }
    return;
  }
  stopSong();
  const a = document.createElement('audio');
  a.preload = 'auto';
  a.loop = true;
  a.volume = 0.55;
  a.src = def.url;
  a.hidden = true;
  a.setAttribute('data-jv-track', id);
  a.setAttribute('aria-hidden', 'true');
  document.body.appendChild(a);
  song = a;
  songId = id;
  const fallback = () => {
    if (song !== a) return;
    songFallback = true;
    stopSong();
    startSynth(bpm);
  };
  a.addEventListener('error', fallback);
  // Safety net for browsers that do not honour `loop` on a media element.
  a.addEventListener('ended', () => {
    if (song !== a) return;
    try {
      a.currentTime = 0;
      void a.play().catch(fallback);
    } catch {
      fallback();
    }
  });
  const played = a.play();
  if (played && typeof played.catch === 'function') {
    played.catch(() => {
      if (song === a) fallback();
    });
  }
}

/**
 * Start the music for a live run.  With the default settings this plays the chosen Music Lounge recording and loops
 * it; "signal" plays the original WebAudio loop at the level BPM.  If the recording cannot load or autoplay is
 * blocked, the original loop takes over (recorded in audioState().fallback for QA).
 */
export function startMusic(bpm = 128): void {
  if (!settings.sound || !settings.music) {
    stopMusic();
    return;
  }
  if (settings.track !== 'signal') songFallback = false;
  if (settings.track === 'signal') {
    stopSong();
    startSynth(bpm);
    return;
  }
  startSong(settings.track, bpm);
}

export function stopMusic(): void {
  stopSynth();
  stopSong();
}

// Read by the ?bot test hook (and handy in the console) to confirm what is really running.
export function audioState(): {
  running: boolean; bpm: number; ctx: string; sound: boolean; music: boolean;
  track: JvMusicTrack | null; recording: boolean; fallback: boolean; position: number;
} {
  const playingSong = !!song && !song.paused;
  return {
    running: musicTimer !== null || playingSong,
    bpm: musicTimer !== null ? musicBpm : 0,
    ctx: ctx ? ctx.state : 'none',
    sound: settings.sound,
    music: settings.music,
    track: playingSong ? songId : (musicTimer !== null ? 'signal' : null),
    recording: playingSong,
    fallback: songFallback,
    position: song ? Number(song.currentTime.toFixed(2)) : 0,
  };
}
