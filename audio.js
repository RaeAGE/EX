// All sound is synthesised with Web Audio; there are no audio files to load.
let ctx, master, noise, music, echo, level = 0;
const LEVELS = [{ name: 'Sound on', master: 0.5, music: 0.55 }, { name: 'Music off', master: 0.5, music: 0 }, { name: 'Muted', master: 0, music: 0 }];
try { level = Number(localStorage.getItem('ex.sound')) || 0; } catch { /* fine */ }

/** Steps through on, music off, muted. Returns the new setting's name. */
export function cycleSound() { level = (level + 1) % LEVELS.length; try { localStorage.setItem('ex.sound', level); } catch { /* fine */ } applyLevel(); return LEVELS[level].name; }
export const soundLevel = () => level;
function applyLevel() { if (!ctx) return; master.gain.setTargetAtTime(LEVELS[level].master, ctx.currentTime, 0.05); music.gain.setTargetAtTime(LEVELS[level].music, ctx.currentTime, 0.2); }
/** For music.js: the context, where to play, and a long stone-hall reverb. Null until sound is unlocked. */
export const musicBus = () => (ctx && ctx.state === 'running' ? { ctx, out: music, echo, noise } : null);

/** Safe to call repeatedly; iOS only allows this inside a tap or click. */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Catches peaks when a lot happens at once, so nothing crackles.
    const squash = ctx.createDynamicsCompressor(); master.disconnect(); master.connect(squash); squash.connect(ctx.destination);
    music = ctx.createGain(); music.connect(master);
    const hall = ctx.createBuffer(2, ctx.sampleRate * 3, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const h = hall.getChannelData(c); for (let i = 0; i < h.length; i++) h[i] = (Math.random() * 2 - 1) * (1 - i / h.length) ** 3.2; }
    echo = ctx.createConvolver(); echo.buffer = hall; const wet = ctx.createGain(); wet.gain.value = 0.4; echo.connect(wet).connect(music);
    applyLevel();
    startAmbience();
  }
  if (ctx.state !== 'running') ctx.resume();
}

function startAmbience() {
  // Low cave rumble.
  const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 130;
  const g = ctx.createGain(); g.gain.value = 0.22;
  src.connect(lp).connect(g).connect(master); src.start();
  // Torch crackle: sparse loud samples in an otherwise silent loop.
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = buf.getChannelData(0);
  for (let n = 0; n < 34; n++) {
    const at = Math.floor(Math.random() * (d.length - 700)), amp = 0.2 + Math.random() * 0.8;
    for (let i = 0; i < 600; i++) d[at + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / 70);
  }
  const fire = ctx.createBufferSource(); fire.buffer = buf; fire.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.6;
  const fg = ctx.createGain(); fg.gain.value = 0.1;
  fire.connect(bp).connect(fg).connect(master); fire.start();
}

function burst(type, from, to, dur, vol, q = 1) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random()); src.stop(t + dur);
}

function tone(freq, dur, vol) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = freq;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}

/** A tone that slides from one pitch to another; `shape` picks its colour. */
function slide(from, to, dur, vol, shape = 'sawtooth', cut = 1200, wait = 0) {
  if (!ctx || ctx.state !== 'running') return;
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = shape; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 2;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.18); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
const later = (ms, fn) => setTimeout(fn, ms);

const SOUNDS = {
  // monsters
  draw: () => { slide(150, 340, 0.5, 0.1, 'sawtooth', 700); burst('bandpass', 500, 1300, 0.45, 0.16, 6); },
  loose: () => { burst('bandpass', 2400, 700, 0.12, 0.6, 2); slide(420, 120, 0.12, 0.25, 'triangle'); },
  tick: () => burst('bandpass', 2600, 1200, 0.05, 0.3, 3),
  metal: () => { slide(410, 380, 0.5, 0.12, 'square', 2600); burst('highpass', 2500, 4500, 0.2, 0.25); },
  fuse: () => { burst('highpass', 2200, 6500, 0.75, 0.4); slide(180, 720, 0.75, 0.16, 'square', 1500); },
  blast: () => { burst('lowpass', 1600, 45, 0.9, 1.4); slide(150, 30, 0.7, 0.8, 'sine'); burst('bandpass', 900, 200, 0.5, 0.7, 0.6); },
  raise: () => { slide(70, 190, 0.8, 0.22, 'sawtooth', 600); burst('bandpass', 200, 900, 0.8, 0.35, 2); },
  chant: () => { for (const f of [98, 116.5, 147]) slide(f, f * 1.06, 1.1, 0.14, 'sawtooth', 620); },
  soul: () => { slide(520, 880, 0.55, 0.14, 'sine'); slide(780, 1170, 0.5, 0.07, 'sine', 3000, 0.06); },
  blink: () => { slide(900, 140, 0.32, 0.22, 'sine', 3000); burst('highpass', 5000, 1500, 0.3, 0.25); },
  wail: () => { slide(620, 170, 1.4, 0.3, 'sawtooth', 1100); slide(655, 160, 1.5, 0.2, 'sawtooth', 900); },
  growl: () => { slide(95, 62, 0.6, 0.45, 'sawtooth', 420); burst('bandpass', 180, 320, 0.55, 0.5, 5); },
  snap: () => { burst('bandpass', 2100, 900, 0.05, 0.8, 3); later(30, () => burst('bandpass', 1500, 500, 0.06, 0.6, 3)); },
  howl: () => { slide(260, 520, 0.5, 0.25, 'sawtooth', 1200); slide(520, 390, 1.3, 0.28, 'sawtooth', 1100, 0.45); },
  yelp: () => { slide(620, 240, 0.24, 0.3, 'sawtooth', 1500); burst('bandpass', 900, 300, 0.2, 0.4, 2); },
  rattle: () => { for (let i = 0; i < 9; i++) later(i * 42, () => burst('bandpass', 2600 + Math.random() * 900, 1500, 0.035, 0.38, 6)); },
  breath: () => { burst('bandpass', 420, 900, 1.7, 1.1, 0.7); burst('lowpass', 240, 120, 1.7, 0.9); },
  wings: () => { burst('lowpass', 420, 90, 0.32, 0.9); },
  roar: () => { slide(130, 58, 1.7, 0.7, 'sawtooth', 700); slide(88, 41, 1.9, 0.6, 'square', 380); burst('bandpass', 420, 150, 1.6, 0.9, 1.2); },
  // abilities
  zap: () => { burst('highpass', 1800, 6000, 0.22, 0.7); slide(1900, 220, 0.2, 0.2, 'square', 5000); },
  freeze: () => { for (const [i, f] of [1568, 2093, 2637].entries()) later(i * 40, () => tone(f, 0.5, 0.09)); burst('highpass', 4200, 7000, 0.3, 0.3); },
  shatter: () => { burst('highpass', 3000, 7600, 0.32, 0.75); for (let i = 0; i < 5; i++) later(i * 35, () => tone(1800 + Math.random() * 1800, 0.2, 0.06)); },
  thorns: () => { tone(392, 0.4, 0.2); burst('bandpass', 600, 1900, 0.3, 0.6); },
  phoenix: () => { slide(80, 640, 1.1, 0.5, 'sawtooth', 1800); burst('lowpass', 300, 2600, 1.1, 1.1); for (const [i, f] of [392, 523, 659, 784].entries()) later(500 + i * 90, () => tone(f, 1.2, 0.16)); },
  // loot, base and menus
  coin: () => { tone(1320 + Math.random() * 220, 0.12, 0.07); },
  drop: () => { tone(587, 0.35, 0.14); later(80, () => tone(880, 0.4, 0.12)); },
  epic: () => { for (const [i, f] of [440, 554, 659, 880].entries()) later(i * 85, () => { tone(f, 0.9, 0.17); tone(f * 2, 0.6, 0.05); }); },
  take: () => { burst('bandpass', 900, 1900, 0.12, 0.35, 2); tone(740, 0.2, 0.12); },
  chest: () => { slide(120, 210, 0.45, 0.2, 'sawtooth', 700); burst('lowpass', 500, 160, 0.3, 0.6); later(260, () => { tone(523, 0.6, 0.14); tone(659, 0.6, 0.12); tone(784, 0.8, 0.12); }); },
  portal: () => { slide(110, 330, 1.4, 0.24, 'sawtooth', 900); slide(165, 494, 1.4, 0.16, 'sine'); burst('bandpass', 300, 1500, 1.3, 0.35, 1.5); },
  gate: () => { burst('bandpass', 700, 180, 0.5, 0.9, 2); burst('lowpass', 300, 45, 0.6, 1); tone(61, 0.5, 0.4); },
  gateOpen: () => { burst('bandpass', 180, 520, 0.9, 0.5, 2); },
  drink: () => { for (let i = 0; i < 3; i++) later(i * 110, () => slide(260 + i * 60, 420 + i * 60, 0.09, 0.22, 'sine')); later(340, () => tone(660, 0.4, 0.13)); },
  deny: () => { slide(180, 130, 0.18, 0.22, 'square', 600); },
  click: () => { burst('bandpass', 1300, 700, 0.045, 0.3, 2); },
  open: () => { burst('bandpass', 380, 760, 0.16, 0.3, 1.5); tone(294, 0.25, 0.07); },
  yip: () => { slide(640, 1180, 0.09, 0.2, 'triangle', 3200); later(120, () => slide(760, 1320, 0.1, 0.2, 'triangle', 3200)); },
  page: () => burst('bandpass', 2300, 1100, 0.2, 0.32, 0.9),
  slamUi: () => { burst('lowpass', 420, 60, 0.24, 0.9); tone(92, 0.2, 0.35); burst('highpass', 2600, 1500, 0.06, 0.25); },
  count: () => tone(880, 0.05, 0.05),
  anvil: () => { for (const f of [1046, 1571, 2217]) tone(f, 0.7, 0.11); burst('highpass', 2600, 4200, 0.09, 0.7); },
  build: () => { for (let i = 0; i < 4; i++) later(i * 120, () => { burst('lowpass', 420, 80, 0.16, 0.9); burst('bandpass', 1700, 900, 0.05, 0.4, 3); }); later(520, () => { tone(392, 0.8, 0.15); tone(587, 0.9, 0.13); }); },
  level: () => { for (const [i, f] of [294, 370, 440, 587, 740].entries()) later(i * 95, () => { tone(f, 1.0, 0.17); tone(f / 2, 1.0, 0.1); }); },
  bless: () => { for (const f of [294, 440, 587, 698]) tone(f, 1.8, 0.1); burst('highpass', 4000, 7000, 0.9, 0.12); },
  swing: () => burst('bandpass', 700, 2600, 0.2, 0.5, 1.4),
  heavy: () => { burst('bandpass', 420, 1700, 0.28, 0.75, 1.2); burst('lowpass', 160, 60, 0.3, 0.5); },
  dodge: () => { burst('bandpass', 900, 260, 0.34, 0.4, 0.8); burst('lowpass', 200, 70, 0.25, 0.5); },
  step: () => burst('lowpass', 420, 130, 0.08, 0.16),
  hit: () => { burst('bandpass', 1500, 420, 0.1, 0.7, 1.1); burst('lowpass', 260, 90, 0.12, 0.6); },
  crunch: () => { burst('bandpass', 1100, 240, 0.18, 1.0, 0.8); burst('lowpass', 200, 50, 0.26, 1.0); tone(74, 0.16, 0.35); },
  hurt: () => { burst('lowpass', 520, 110, 0.2, 0.9); tone(130, 0.14, 0.25); },
  parry: () => { tone(1244, 0.5, 0.2); tone(1865, 0.38, 0.12); burst('highpass', 3200, 5200, 0.12, 0.5); },
  jump: () => burst('bandpass', 380, 900, 0.18, 0.3, 0.9),
  thud: () => burst('lowpass', 240, 48, 0.22, 0.75),
  bone: () => { for (const d of [0, 45, 95, 160]) setTimeout(() => burst('bandpass', 1900 - d * 4, 700, 0.06, 0.45, 5), d); },
  hiss: () => burst('highpass', 3000, 5200, 0.36, 0.28),
  splat: () => burst('lowpass', 1000, 170, 0.22, 0.6, 3),
  stone: () => { burst('lowpass', 330, 70, 0.55, 0.9, 2); tone(46, 0.5, 0.4); },
  quake: () => { burst('lowpass', 150, 40, 1.8, 1.2); tone(38, 1.6, 0.5); },
  burst: () => { burst('bandpass', 260, 1500, 0.35, 0.65, 0.7); burst('lowpass', 190, 55, 0.4, 0.8); },
  wave: () => { tone(98, 1.6, 0.3); tone(146.8, 1.4, 0.18); },
  heal: () => { tone(523, 0.3, 0.13); setTimeout(() => tone(784, 0.4, 0.13), 90); },
  fall: () => { tone(110, 1.8, 0.4); tone(82, 2.2, 0.35); burst('lowpass', 300, 40, 1.1, 0.6); },
  block: () => { tone(310, 0.16, 0.12); tone(467, 0.12, 0.08); },
  slam: () => { burst('lowpass', 900, 50, 0.7, 1.1); tone(52, 0.5, 0.7); burst('highpass', 2600, 900, 0.25, 0.2); },
};
const last = {};
/** Plays a sound by name. The same one can't stack on itself within a few hundredths of a second. */
export function playSound(name) {
  if (!ctx || !SOUNDS[name]) return;
  const now = ctx.currentTime; if (now - (last[name] || -1) < 0.035) return;
  last[name] = now; SOUNDS[name]();
}
