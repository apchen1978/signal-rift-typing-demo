// WordForge — independent entry for the existing Typing Challenge.
// Reuses the typing module (typing.ts + typing-content/storage/adaptive) as-is;
// Signal Rift (index.html / main.ts) is a separate entry with no typing wiring.
import './styles.css';
import { TypingChallenge } from './typing';

const app = document.querySelector<HTMLElement>('#app')!;
let audio: AudioContext | null = null;
function beep(freq = 880) { try { audio ||= new AudioContext(); const osc = audio.createOscillator(), gain = audio.createGain(); osc.frequency.value = freq; gain.gain.value = .025; osc.connect(gain); gain.connect(audio.destination); osc.start(); osc.stop(audio.currentTime + .05); } catch { /* audio is optional */ } }

app.innerHTML = `<div class="app-shell"><header class="topbar"><a class="brand" href="./" aria-label="Back to Lil Matt's Gaming World">WORD<span>//</span>FORGE</a><a class="topbar-link" href="https://apchen1978.github.io/well-said/codex/" aria-label="Well Said, English for life and work (opens another project)">Well Said ↗</a></header><main class="typing-page"><div class="typing-head"><div><p class="eyebrow">GAMIFIED ENGLISH LEARNING</p><h2>TYPING CHALLENGE <span class="typing-head-zh" lang="zh-Hant">英文打字挑戰</span></h2><p><span class="typing-sub-en">Type naturally, learn after the round, and build accuracy before chasing speed.</span><span class="typing-sub-zh" lang="zh-Hant">照著打出英文句子，打完看單字解釋。先求準，再求快。</span></p></div></div><div id="typing-game-root"></div></main></div>`;

new TypingChallenge(document.querySelector<HTMLElement>('#typing-game-root')!, () => beep(880));
