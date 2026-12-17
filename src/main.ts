import './styles.css';
import './jumpverse.css';
import { GameEngine } from './game';
import { LevelEditor } from './editor';
import { makeLevels } from './levels';
import { loadCustomLevels, loadProgress, saveCustomLevels, saveProgress } from './storage';
import type { GameMode, LevelData, OrbType, RunMode, ObjectType } from './types';
import { audioState, getSettings, saveSettings, sfx, startMusic, stopMusic } from './jumpverse-audio';

const official = makeLevels(); let custom = loadCustomLevels(); let progress = loadProgress(); let selectedLevel = official[0]; let screen: 'home' | 'levels' | 'game' | 'editor' | 'guide' = 'home'; let runMode: RunMode = 'normal'; let engine: GameEngine | null = null; let editor: LevelEditor | null = null; const onboardingSeen = new Set<string>();
// Auto-chain: after a NORMAL run completes, wait briefly (so the player sees
// RUN COMPLETE) then load the next official level and start it. Cancelled by
// restart / nav so the pending jump never fires mid-session.
let chainTimer: number | null = null;
function cancelChain() { if (chainTimer !== null) { window.clearTimeout(chainTimer); chainTimer = null; } }
const app = document.querySelector<HTMLDivElement>('#app')!;
function beep(freq = 440) { sfx(freq); }
// Paul 2026-12-17: the signal loop runs only while a run is live; view changes, pause/resume, completion and the
// settings toggles all call this one place.
function syncMusic() { if (screen === 'game' && engine?.running) startMusic(selectedLevel.bpm); else stopMusic(); }
// Level-clear celebration card (Jumpverse presentation layer). Shows on every
// completed run; in NORMAL mode it either waits for the auto-chain (previous
// behaviour) or lets the player jump straight to the next level. Practice,
// noclip and custom-level runs show the card with REPLAY / ALL LEVELS exits
// and no progression chain.
function clearOverlay() { return document.querySelector<HTMLDivElement>('#clear-overlay'); }
function renderClearCard() {
  const overlay = clearOverlay();
  if (!overlay) return;
  const officialIndex = official.findIndex(l => l.id === selectedLevel.id);
  const isOfficial = officialIndex !== -1;
  const nextLevel = runMode === 'normal' && isOfficial ? official[officialIndex + 1] : null;
  const clearedAll = runMode === 'normal' && isOfficial && !nextLevel;
  const levelLabel = isOfficial ? `${String(officialIndex + 1).padStart(2, '0')} / ${official.length}` : 'CUSTOM';
  overlay.innerHTML = `
    <div class="clear-card" role="dialog" aria-label="Level cleared">
      <p class="clear-kicker">${nextLevel ? 'SIGNAL CLEARED' : clearedAll ? 'ALL SIGNALS CLEARED' : runMode.toUpperCase() + ' RUN CLEARED'}</p>
      <h2 class="clear-title">${nextLevel ? 'CLEAN <em>SIGNAL.</em>' : clearedAll ? 'WORLD <em>COMPLETE.</em>' : 'RUN <em>COMPLETE.</em>'}</h2>
      <p class="clear-name">${selectedLevel.name} · ${selectedLevel.difficulty}</p>
      <div class="clear-stats">
        <span>PROGRESS<b>100%</b></span>
        <span>LEVEL<b>${levelLabel}</b></span>
        <span>STATUS<b>COMPLETED</b></span>
      </div>
      <div class="clear-progress"><i></i></div>
      <div class="clear-actions">
        ${nextLevel ? `<button class="primary" data-clear="next">NEXT LEVEL ${nextLevel.name} <span>↗</span></button>` : ''}
        <button class="secondary" data-clear="replay">REPLAY</button>
        <button class="secondary" data-clear="levels">ALL LEVELS</button>
      </div>
      ${nextLevel ? '<p class="clear-hint">AUTO-CONTINUING IN 4s · OR PRESS SPACE</p>' : clearedAll ? '<p class="clear-hint">ALL 11 SIGNALS CLEARED — GREAT RUN</p>' : '<p class="clear-hint">REPLAY OR PICK ANOTHER RUN</p>'}
    </div>`;
  overlay.hidden = false;
  beep(880);
  overlay.querySelector('[data-clear="next"]')?.addEventListener('click', () => { cancelChain(); advanceToLevel(nextLevel!); });
  overlay.querySelector('[data-clear="replay"]')?.addEventListener('click', () => { cancelChain(); overlay.hidden = true; engine?.start(runMode); });
  overlay.querySelector('[data-clear="levels"]')?.addEventListener('click', () => { cancelChain(); levelsView(); });
}
// Checkpoints (2026-12-17): from level 3 a normal run saves every 20% of the course; practice saves every 10%.
const stuckShown = new Set<string>();
function autoCheckpointFor(level: LevelData, mode: RunMode) {
  if (mode === 'practice') return 0.1;
  if (mode !== 'normal') return 0;
  const index = official.findIndex(l => l.id === level.id);
  return index >= 2 ? 0.2 : 0;
}
function switchRunMode(mode: RunMode) { cancelChain(); engine?.stop(); overlayCleanup(); runMode = mode; gameView(); }
function advanceToLevel(level: LevelData) { selectedLevel = level; engine?.stop(); overlayCleanup(); gameView(); }
function overlayCleanup() { const overlay = clearOverlay(); if (overlay) { overlay.hidden = true; overlay.innerHTML = ''; } }
// Settings panel (Paul 2026-12-17): replaces the old alert("Settings MVP…"). Sound / music toggles are saved on the
// device; RESET PROGRESS is a two-step button (arm → confirm); opening it during a run pauses the engine and the loop.
let settingsOpen = false;
let settingsPausedRun = false;
let resetArmed = false;
let resetArmTimer: number | null = null;
function settingsOverlay() { return document.querySelector<HTMLDivElement>('#settings-overlay'); }
function disarmReset() { resetArmed = false; if (resetArmTimer !== null) { window.clearTimeout(resetArmTimer); resetArmTimer = null; } }
function onSettingsKey(event: KeyboardEvent) {
  if (!settingsOpen) return;
  if (event.code === 'Escape') { event.preventDefault(); event.stopPropagation(); closeSettings(); return; }
  // keep the runner from jumping / toggling debug while the panel is open (Tab and typing still work)
  if (event.code === 'Space' || event.code === 'ArrowUp' || event.code === 'ArrowDown' || event.code === 'F2' || event.code === 'F3') { event.preventDefault(); event.stopPropagation(); }
}
function renderSettings() {
  const overlay = settingsOverlay();
  if (!overlay) return;
  const s = getSettings();
  overlay.innerHTML = `<div class="settings-card" role="dialog" aria-modal="true" aria-labelledby="settings-title">
    <p class="settings-kicker">SYSTEM / LOCAL</p>
    <h2 class="settings-title" id="settings-title">SETTINGS</h2>
    <div class="settings-row"><span class="settings-name">SOUND<small>beeps on jump, portal, checkpoint, clear</small></span><button type="button" class="settings-toggle" data-setting="sound" aria-pressed="${s.sound}">${s.sound ? 'ON' : 'OFF'}</button></div>
    <div class="settings-row"><span class="settings-name">MUSIC<small>original WebAudio loop · ${selectedLevel.bpm} BPM for ${selectedLevel.name}</small></span><button type="button" class="settings-toggle" data-setting="music" aria-pressed="${s.music}">${s.music ? 'ON' : 'OFF'}</button></div>
    <p class="settings-note">Practice mode and Noclip live with the level cards; the Orb Guide is in GUIDES (top navigation). Sound, music and progress stay on this device — no accounts, nothing uploaded.</p>
    <div class="settings-actions">
      <button type="button" class="secondary" data-setting="reset">${resetArmed ? 'CONFIRM RESET?' : 'RESET PROGRESS'}</button>
      <button type="button" class="primary" data-setting="close">DONE</button>
    </div>
    <p class="settings-hint">ESC TO CLOSE</p>
  </div>`;
  overlay.querySelectorAll<HTMLButtonElement>('[data-setting]').forEach(btn => { btn.onclick = () => handleSetting(btn.dataset.setting || ''); });
  overlay.onclick = event => { if (event.target === overlay) closeSettings(); };
}
function handleSetting(key: string) {
  if (key === 'close') { closeSettings(); return; }
  if (key === 'sound') { const current = getSettings(); saveSettings({ ...current, sound: !current.sound }); syncMusic(); renderSettings(); return; }
  if (key === 'music') { const current = getSettings(); saveSettings({ ...current, music: !current.music }); syncMusic(); renderSettings(); return; }
  if (key === 'reset') {
    if (!resetArmed) {
      resetArmed = true;
      renderSettings();
      resetArmTimer = window.setTimeout(() => { disarmReset(); if (settingsOpen) renderSettings(); }, 4000);
      return;
    }
    disarmReset();
    progress = {};
    saveProgress(progress);
    try { localStorage.removeItem('signal-rift-progress-v1'); } catch { /* optional */ }
    closeSettings();
    if (screen === 'levels') levelsView();
  }
}
function openSettings() {
  const overlay = settingsOverlay();
  if (!overlay || settingsOpen) return;
  settingsOpen = true;
  disarmReset();
  if (screen === 'game' && engine?.running) { engine.pause(); settingsPausedRun = true; syncMusic(); }
  renderSettings();
  overlay.hidden = false;
  window.addEventListener('keydown', onSettingsKey, true);
  overlay.querySelector<HTMLButtonElement>('[data-setting="close"]')?.focus();
}
function closeSettings() {
  const overlay = settingsOverlay();
  if (!overlay || !settingsOpen) return;
  settingsOpen = false;
  disarmReset();
  overlay.hidden = true;
  window.removeEventListener('keydown', onSettingsKey, true);
  if (settingsPausedRun) { settingsPausedRun = false; engine?.resume(); syncMusic(); }
}
function shell(content: string) { window.onkeydown = null; window.onkeyup = null; window.onpointerup = null; window.onpointercancel = null; app.innerHTML = `<div class="app-shell"><header class="topbar"><button class="brand" data-nav="home">JUMP<span>//</span>VERSE</button><div class="telemetry"><span class="pulse"></span> LOCAL BUILD / 0.1.0</div><nav><button data-nav="levels">LEVELS</button><button data-nav="editor">EDITOR</button><button data-nav="guide">GUIDES</button><button data-action="settings">SETTINGS</button></nav></header>${content}<div id="settings-overlay" class="settings-overlay" hidden></div></div>`; bind(); syncMusic(); }
function home() { screen = 'home'; shell(`<main class="home"><section class="hero-copy"><p class="eyebrow">PRECISION RHYTHM PLATFORMER</p><h1>READ<br><em>THE</em> SIGNAL.</h1><p class="lede">A hard-edged original arcade system for players who can hear the gap between impact and failure.</p><div class="home-actions"><button class="primary" data-action="play">PLAY NOW <span>↗</span></button><button class="secondary" data-nav="levels">SELECT A RUN</button></div><div class="mode-strip"><span>6 MOVEMENT MODES</span><span>11 PROTOTYPES</span><span>LOCAL-FIRST</span></div></section><section class="hero-monitor"><div class="monitor-label"><span>LIVE TELEMETRY</span><span>SYNC 128 BPM</span></div><div class="signal-art"><div class="scanline"></div><div class="diamond"></div><div class="orbit orbit-a"></div><div class="orbit orbit-b"></div><div class="mini-readout">01 / 11<br><b>${selectedLevel.name}</b><br><span>${selectedLevel.difficulty}</span></div></div><div class="monitor-footer"><span>INPUT READY</span><span>SPACE / CLICK / TOUCH</span></div></section></main><footer class="footer-note">Built for focus. No accounts. No borrowed assets. <span>ORIGINAL SYSTEMS / 2026</span></footer>`); }
function levelsView() { screen = 'levels'; const cards = [...official, ...custom]; shell(`<main class="levels-page"><div class="page-head"><div><p class="eyebrow">SELECT A RUN</p><h2>THE SIGNAL ARCHIVE</h2></div><button class="secondary" data-nav="home">BACK TO HUB</button></div><div class="level-grid">${cards.map((l, i) => { const p = progress[l.id] || { best: 0, completed: false }; return `<article class="level-card ${l.id === selectedLevel.id ? 'active' : ''}" style="--level-color:${l.color}"><div class="level-index">${String(i + 1).padStart(2, '0')}</div><div class="level-card-main"><h3>${l.name}</h3><p>${l.difficulty}</p><div class="bar"><i style="width:${p.best}%"></i></div><small>${p.completed ? 'COMPLETED' : `BEST ${p.best}%`}</small></div><div class="level-actions"><button data-play="${l.id}" data-mode="normal">PLAY</button><button data-play="${l.id}" data-mode="practice">PRACTICE</button><button data-play="${l.id}" data-mode="noclip">NOCLIP</button></div></article>`; }).join('')}</div></main>`); }
function guideView() { screen = 'guide'; const guide: Array<{ type: OrbType; name: string; effect: string; action: string }> = [
  { type: 'yellow', name: 'YELLOW ORB', effect: 'Standard launch', action: 'While overlapping, press Space / Click / Touch for a medium impulse.' },
  { type: 'pink', name: 'PINK ORB', effect: 'Light launch', action: 'While overlapping, press for a shorter, more precise impulse.' },
  { type: 'red', name: 'RED ORB', effect: 'Power launch', action: 'While overlapping, press for the strongest upward impulse.' },
  { type: 'blue', name: 'BLUE ORB', effect: 'Gravity flip', action: 'While overlapping, press to flip gravity and launch away from the new surface.' },
  { type: 'green', name: 'GREEN ORB', effect: 'Gravity boost', action: 'While overlapping, press to flip gravity with its additional momentum response.' },
  { type: 'black', name: 'BLACK ORB', effect: 'Gravity slam', action: 'While overlapping, press to drive quickly toward the active gravity direction.' },
]; const portals = [
  ['CUBE PORTAL', 'CYAN', 'Changes the player into Cube mode.', 'Crossing is automatic. Press while grounded to jump.'], ['SHIP PORTAL', 'BLUE', 'Changes the player into Ship mode.', 'Hold to rise. Release to descend under ship gravity.'], ['BALL PORTAL', 'VIOLET', 'Changes the player into Ball mode.', 'Press while grounded to jump with the standard gravity arc.'], ['UFO PORTAL', 'PINK', 'Changes the player into UFO mode.', 'Press to apply lift while the UFO is in play.'], ['WAVE PORTAL', 'ORANGE', 'Changes the player into Wave mode.', 'Hold for an upward diagonal. Release for a downward diagonal.'], ['SWING PORTAL', 'GREEN', 'Changes the player into Swing mode.', 'Press while grounded to jump with the standard gravity arc.'], ['GRAVITY PORTAL', 'MAGENTA', 'Flips the active gravity direction.', 'Crossing is automatic and the player is resolved against the new direction.'], ['MINI PORTAL', 'LILAC', 'Toggles Mini and Normal size.', 'Crossing is automatic. The physics body updates immediately.'], ['DUAL PORTAL', 'LIME', 'Toggles Dual mode state.', 'Crossing is automatic. No input is required.'], ['SPEED PORTAL', 'GOLD', 'Changes forward movement speed.', 'Crossing is automatic. Tiers are 0.75x, 1x, 1.35x, 1.7x and 2x.'],
]; const modes = [
  ['CUBE', 'Tap / Space', 'Press while grounded to jump.'], ['SHIP', 'Hold / Release', 'Hold to thrust upward. Release to descend.'], ['WAVE', 'Hold / Release', 'Hold for a diagonal rise. Release for a diagonal fall.'], ['BALL', 'Tap / Space', 'Press while grounded to jump through the gravity arc.'], ['UFO', 'Hold / Release', 'Press to apply lift. Release to let gravity pull down.'], ['SWING', 'Tap / Space', 'Press while grounded to jump through the gravity arc.'],
]; shell(`<main class="guide-page"><div class="page-head"><div><p class="eyebrow">FIELD MANUAL / GUIDES</p><h2>GAMEPLAY GUIDE</h2><p class="guide-intro">Orbs require overlap plus input. Portals trigger automatically on contact.</p></div><button class="secondary" data-nav="home">BACK TO HUB</button></div><section><p class="eyebrow">ORB GUIDE</p><div class="orb-guide-grid">${guide.map(o => `<article class="orb-guide-card orb-${o.type}"><div class="orb-preview"><span></span></div><div><p class="orb-name">${o.name}</p><h3>${o.effect}</h3><p>${o.action}</p><small>ENTER AREA + JUST-PRESSED INPUT</small></div></article>`).join('')}</div></section><section class="portal-guide-section"><p class="eyebrow">PORTAL GUIDE</p><div class="portal-guide-grid">${portals.map(p => `<article class="portal-guide-card"><div class="portal-icon portal-${p[1].toLowerCase()}">◉</div><div><p class="orb-name">${p[0]}</p><h3>${p[2]}</h3><p>${p[3]}</p><small>AUTOMATIC ON CONTACT</small></div></article>`).join('')}</div></section><section class="mode-guide-section"><p class="eyebrow">MODE GUIDE</p><div class="mode-guide-grid">${modes.map(m => `<article class="mode-guide-card"><div class="mode-mark">${m[0].slice(0, 2)}</div><div><p class="orb-name">${m[0]}</p><h3>${m[1]}</h3><p>${m[2]}</p></div></article>`).join('')}</div></section></main>`); window.onkeydown = e => { if (e.code === 'Escape') { e.preventDefault(); home(); } }; }
function gameView() { screen = 'game'; shell(`<main class="game-page"><div class="game-head"><div><p class="eyebrow">${runMode.toUpperCase()} RUN</p><h2>${selectedLevel.name}</h2></div><div class="run-status"><span id="mode-readout">CUBE</span><button class="secondary" data-nav="levels">EXIT RUN</button></div></div><div class="progress-panel"><div class="progress-meta"><span>LEVEL PROGRESS</span><strong id="progress-readout">0%</strong></div><div class="progress-track"><i id="progress-fill"></i></div></div><div class="canvas-wrap"><canvas id="game-canvas"></canvas><div class="game-overlay"><span id="portal-readout">MODE / CUBE</span><span id="damage-readout">DAMAGE CHECK / ARMED</span></div><div id="teaching-hint" class="teaching-hint" aria-live="polite"></div><div id="stuck-tip" class="stuck-tip" hidden><span>STUCK HERE?</span><button class="primary" data-action="go-practice">TRY PRACTICE MODE</button></div></div><div id="clear-overlay" class="clear-overlay" hidden></div><div class="game-controls"><button class="primary" data-action="restart">RESTART</button><button class="secondary practice-toggle" data-action="practice-toggle" aria-pressed="${runMode === 'practice'}">${runMode === 'practice' ? 'BACK TO NORMAL RUN' : 'PRACTICE MODE'}</button>${runMode === 'practice' ? '<button class="secondary" data-action="checkpoint">SET CHECKPOINT</button>' : ''}<span>SPACE / CLICK / TOUCH TO ACT</span><span class="practice-state">${runMode === 'practice' ? 'PRACTICE · AUTO CHECKPOINT EVERY 10%' : runMode === 'noclip' ? 'NOCLIP / IGNORE DAMAGE ACTIVE' : autoCheckpointFor(selectedLevel, runMode) ? 'NORMAL RUN · AUTO CHECKPOINT EVERY 20%' : 'NORMAL RUN'}</span></div></main>`); const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!; engine = new GameEngine(canvas, selectedLevel, { onProgress: p => { document.querySelector('#progress-readout')!.textContent = `${p}%`; (document.querySelector('#progress-fill') as HTMLElement).style.width = `${p}%`; const record = progress[selectedLevel.id] || { best: 0, completed: false }; if (p > record.best) { record.best = p; progress[selectedLevel.id] = record; saveProgress(progress); } }, onDeath: would => { document.querySelector('#damage-readout')!.textContent = runMode === 'noclip' ? 'DAMAGE CHECK / IGNORED' : 'SIGNAL LOST / RESTARTING'; beep(110); }, onComplete: () => { const record = progress[selectedLevel.id] || { best: 0, completed: false }; record.completed = true; record.best = 100; progress[selectedLevel.id] = record; document.querySelector('#progress-readout')!.textContent = '100%'; (document.querySelector('#progress-fill') as HTMLElement).style.width = '100%'; saveProgress(progress); document.querySelector('#damage-readout')!.textContent = 'RUN COMPLETE / CLEAN SIGNAL'; renderClearCard(); syncMusic(); if (runMode === 'normal') { const officialIndex = official.findIndex(l => l.id === selectedLevel.id); if (officialIndex !== -1) { cancelChain(); const hasNext = Boolean(official[officialIndex + 1]); chainTimer = window.setTimeout(() => { chainTimer = null; if (hasNext) { const next = official[officialIndex + 1]; if (next) advanceToLevel(next); } else levelsView(); }, 4000); } } }, onAttempt: n => { if (runMode !== 'normal' || n < 5 || stuckShown.has(selectedLevel.id)) return; stuckShown.add(selectedLevel.id); const tip = document.querySelector<HTMLElement>('#stuck-tip'); if (tip) { tip.hidden = false; window.setTimeout(() => { tip.hidden = true; }, 7000); } }, onCheckpoint: () => beep(740), onTeaching: (key, text) => { if (onboardingSeen.has(key)) return; onboardingSeen.add(key); const hint = document.querySelector<HTMLElement>('#teaching-hint'); if (!hint) return; hint.textContent = text; hint.classList.add('visible'); window.setTimeout(() => hint.classList.remove('visible'), 3200); }, onPortal: (mode: GameMode, gravity, speed, mini, dual) => { document.querySelector('#mode-readout')!.textContent = mode.toUpperCase(); document.querySelector('#portal-readout')!.textContent = `${gravity ? 'GRAVITY FLIP' : 'MODE / ' + mode.toUpperCase()} · ${speed.toFixed(1)}X · ${mini ? 'MINI' : 'FULL'} · ${dual ? 'DUAL' : 'SOLO'}`; beep(520); } }); engine.autoCheckpointEvery = autoCheckpointFor(selectedLevel, runMode); engine.start(runMode); bindInput(canvas); document.querySelector('[data-action="practice-toggle"]')?.addEventListener('click', () => switchRunMode(runMode === 'practice' ? 'normal' : 'practice')); document.querySelector('[data-action="go-practice"]')?.addEventListener('click', () => switchRunMode('practice')); if (new URLSearchParams(location.search).has('bot')) { const botWindow = window as unknown as { __jumpverse?: GameEngine; __jumpverseAudio?: () => unknown }; botWindow.__jumpverse = engine; botWindow.__jumpverseAudio = audioState; } syncMusic(); }
function editorView() { screen = 'editor'; editor ||= new LevelEditor(selectedLevel); shell(`<main class="editor-page"><div class="editor-head"><div><p class="eyebrow">AUTHORING BAY</p><h2>LEVEL EDITOR</h2></div><div class="editor-actions"><button data-action="new">NEW</button><button data-action="save">SAVE</button><button data-action="load">LOAD JSON</button><button class="primary" data-action="test">TEST PLAY</button><button class="secondary" data-nav="home">EXIT</button></div></div><div class="editor-layout"><aside class="tool-rail"><p>OBJECTS</p>${(['ground','platform','spike','saw','chainSaw','decoration','jumpPad','jumpOrb','modePortal','gravityPortal','speedPortal','miniPortal','dualPortal','start'] as ObjectType[]).map(t => `<button data-add="${t}">${t}</button>`).join('')}<hr><button data-action="undo">UNDO</button><button data-action="redo">REDO</button><button data-action="duplicate">DUPLICATE</button><button data-action="delete">DELETE</button></aside><section class="editor-stage"><div class="editor-grid" id="editor-grid"></div><div class="stage-hint">CLICK OBJECT TO SELECT · ARROW KEYS TO MOVE · SNAP <b>${editor?.snap ? 'ON' : 'OFF'}</b></div></section><aside class="inspector"><p>LEVEL DATA</p><label>NAME<input id="level-name" value="${editor!.level.name}"></label><label>GRID<input id="grid-size" type="number" value="32"></label><label>ROTATION<input data-prop="rotation" type="number" value="0"></label><label>SCALE<input data-prop="scale" type="number" min=".25" max="4" step=".25" value="1"></label><label>COLOR<input data-prop="color" type="color" value="#b8ff3d"></label><label>OPACITY<input data-prop="opacity" type="range" min=".1" max="1" step=".1" value="1"></label><label>LAYER<input data-prop="layer" type="number" value="1"></label><label>VARIANT<input data-prop="designVariant" type="number" min="0" max="3" value="0"></label><pre id="json-preview">${editor!.serialize().slice(0, 1100)}…</pre></aside></div></main>`); renderEditorObjects(); bindEditor(); }
function renderEditorObjects() { const grid = document.querySelector('#editor-grid'); if (!grid || !editor) return; grid.innerHTML = editor.level.objects.slice(0, 80).map(o => `<button class="editor-object ${o.id === editor!.selected ? 'selected' : ''}" data-select="${o.id}" style="left:${o.x / 2}px;top:${o.y / 2}px;--object-color:${o.color}">${o.type === 'spike' ? '▲' : o.type === 'saw' ? '✹' : o.type.endsWith('Portal') ? '◉' : '■'}</button>`).join(''); document.querySelector('#json-preview')!.textContent = editor.serialize().slice(0, 1100) + '…'; }
function bindInput(canvas: HTMLCanvasElement) { const down = () => { engine?.setInput(true); beep(660); }; const up = () => engine?.setInput(false); window.onkeydown = e => { if (e.code === 'F2') { e.preventDefault(); engine?.togglePerformanceDebug(); return; } if (e.code === 'F3') { e.preventDefault(); engine?.toggleDebug(); return; } if (e.code === 'Space' || e.code === 'ArrowUp') { e.preventDefault(); const overlay = clearOverlay(); const nextBtn = overlay && !overlay.hidden ? overlay.querySelector('[data-clear="next"]') : null; if (nextBtn) { (nextBtn as HTMLButtonElement).click(); return; } down(); } }; window.onkeyup = e => { if (e.code === 'Space' || e.code === 'ArrowUp') up(); }; canvas.onpointerdown = down; window.onpointerup = up; window.onpointercancel = up; }
function bindEditor() { document.querySelectorAll<HTMLElement>('[data-add]').forEach(b => b.onclick = () => { editor?.add(b.dataset.add as ObjectType); renderEditorObjects(); }); document.querySelectorAll<HTMLElement>('[data-select]').forEach(b => b.onclick = () => { if (editor) editor.selected = b.dataset.select!; renderEditorObjects(); }); document.querySelectorAll<HTMLInputElement>('[data-prop]').forEach(input => input.oninput = () => { const activeEditor = editor; if (!activeEditor) return; const item = activeEditor.level.objects.find(o => o.id === activeEditor.selected); if (!item) return; const key = input.dataset.prop as keyof typeof item; const value = key === 'color' ? input.value : Number(input.value); (item as unknown as Record<string, unknown>)[key] = value; renderEditorObjects(); }); document.querySelector('[data-action="undo"]')?.addEventListener('click', () => { editor?.undo(); renderEditorObjects(); }); document.querySelector('[data-action="redo"]')?.addEventListener('click', () => { editor?.redo(); renderEditorObjects(); }); document.querySelector('[data-action="duplicate"]')?.addEventListener('click', () => { editor?.duplicate(); renderEditorObjects(); }); document.querySelector('[data-action="delete"]')?.addEventListener('click', () => { editor?.remove(); renderEditorObjects(); }); document.querySelector('[data-action="new"]')?.addEventListener('click', () => { const next = new LevelEditor({ ...official[0], id: `custom-${Date.now()}`, name: 'Untitled Signal', objects: [] }); next.level.objects.push({ id: 'start', type: 'start', x: 100, y: 320, rotation: 0, scale: 1, color: '#b8ff3d', designVariant: 0, layer: 1, opacity: 1, properties: {} }); editor = next; editorView(); }); document.querySelector('[data-action="save"]')?.addEventListener('click', () => { if (!editor) return; editor.level.name = (document.querySelector<HTMLInputElement>('#level-name')?.value || editor.level.name); custom = [...custom.filter(l => l.id !== editor!.level.id), editor.level]; saveCustomLevels(custom); beep(780); }); document.querySelector('[data-action="load"]')?.addEventListener('click', () => { if (!editor) return; const raw = prompt('Paste a SIGNAL//RIFT level JSON'); if (raw) { editor.load(raw); editorView(); } }); document.querySelector('[data-action="test"]')?.addEventListener('click', () => { if (!editor) return; selectedLevel = editor.level; runMode = 'normal'; gameView(); }); document.querySelector('#grid-size')?.addEventListener('change', e => { if (editor) editor.grid = Number((e.target as HTMLInputElement).value) || 32; }); window.onkeydown = e => { if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key) && editor) { editor.move(e.key === 'ArrowRight' ? editor.grid : e.key === 'ArrowLeft' ? -editor.grid : 0, e.key === 'ArrowDown' ? editor.grid : e.key === 'ArrowUp' ? -editor.grid : 0); renderEditorObjects(); } }; }
function bind() { document.querySelectorAll<HTMLElement>('[data-nav]').forEach(b => b.onclick = () => { engine?.stop(); cancelChain(); const n = b.dataset.nav; if (n === 'home') home(); if (n === 'levels') levelsView(); if (n === 'editor') editorView(); if (n === 'guide') guideView(); }); document.querySelector('[data-action="play"]')?.addEventListener('click', () => { selectedLevel = official[0]; runMode = 'normal'; gameView(); }); document.querySelectorAll<HTMLElement>('[data-play]').forEach(b => b.onclick = () => { selectedLevel = [...official, ...custom].find(l => l.id === b.dataset.play)!; runMode = b.dataset.mode as RunMode; gameView(); }); document.querySelector('[data-action="restart"]')?.addEventListener('click', () => { cancelChain(); engine?.start(runMode); syncMusic(); }); document.querySelector('[data-action="checkpoint"]')?.addEventListener('click', () => engine?.setCheckpoint()); document.querySelector('[data-action="settings"]')?.addEventListener('click', () => openSettings()); }
document.addEventListener('mouseover', event => { const target = (event.target as HTMLElement).closest<HTMLElement>('[data-add]'); if (!target) return; const type = target.dataset.add; const tips: Record<string, string> = { jumpOrb: 'Enter + Press to activate. Set properties.orbType to yellow, pink, red, blue, green, or black.', modePortal: 'Automatic on contact. Changes player mode.', gravityPortal: 'Automatic on contact. Flips gravity direction.', miniPortal: 'Automatic on contact. Toggles Mini / Normal size.', dualPortal: 'Automatic on contact. Toggles Dual mode.', speedPortal: 'Automatic on contact. Changes forward speed.' }; if (type && tips[type]) target.title = tips[type]; });
home();
