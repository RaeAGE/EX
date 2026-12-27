import { BANK } from './soundbank.js';

// Combat, creatures and handling use recordings (one file, cut up by soundbank.js); chimes and magic
// hums are synthesised. Effects and music each have their own volume, and music dips under big hits.
let ctx, effects, master, noise, music, dip, echo, bank = null, shift = 0;
const volume = { music: 5, effects: 8 }, NAMES = { music: 'Music', effects: 'Sounds' };
try { Object.assign(volume, JSON.parse(localStorage.getItem('ex.volume')) || {}); } catch { /* fine */ }
const loudness = (n) => (n / 10) ** 1.6; // even steps to the ear

export const volumeOf = (kind) => volume[kind];
export const VOLUMES = Object.entries(NAMES);
/** Sets 'music' or 'effects' from 0 to 10. */
export function setVolume(kind, n) { volume[kind] = Math.max(0, Math.min(10, n)); try { localStorage.setItem('ex.volume', JSON.stringify(volume)); } catch { /* fine */ } applyLevel(); }
function applyLevel() { if (!ctx) return; effects.gain.setTargetAtTime(loudness(volume.effects) * 1.3, ctx.currentTime, 0.05); music.gain.setTargetAtTime(loudness(volume.music) * 1.25, ctx.currentTime, 0.1); }
/** For music.js: the context, where to play, and a long stone-hall reverb. Null until sound is unlocked. */
export const musicBus = () => (ctx && ctx.state === 'running' ? { ctx, out: dip, echo, noise } : null);

const file = fetch('./assets/sounds.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
/** Decodes the recordings. A click near the start shows how much silence this browser's decoder added. */
async function loadBank() {
  const data = await file; if (!data) return;
  try { const b = await ctx.decodeAudioData(data), d = b.getChannelData(0), end = b.sampleRate * 0.24; for (let i = 0; i < end; i++) if (Math.abs(d[i]) > 0.25) { shift = i / b.sampleRate - 0.1; break; } bank = b; } catch { /* the synthesised sounds still play */ }
}
const room = (seconds, power) => { const b = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate); for (let c = 0; c < 2; c++) { const h = b.getChannelData(c); let low = 0; for (let i = 0; i < h.length; i++) { low += ((Math.random() * 2 - 1) - low) * 0.5; h[i] = low * (1 - i / h.length) ** power; } } const v = ctx.createConvolver(); v.buffer = b; return v; };

/** Safe to call repeatedly; iOS only allows this inside a tap or click. */
export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Effects: a touch of stone room, then a limiter so a crowded fight never crackles.
    const squash = ctx.createDynamicsCompressor(); squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = 0.002; squash.release.value = 0.16; squash.connect(ctx.destination);
    const rumble = ctx.createBiquadFilter(); rumble.type = 'lowshelf'; rumble.frequency.value = 130; rumble.gain.value = -7; rumble.connect(squash); // keeps thumps, without the boom that drowns a boss fight
    effects = ctx.createGain(); effects.gain.value = 0; effects.connect(rumble); const small = room(0.9, 2.6), wetFx = ctx.createGain(); wetFx.gain.value = 0.16; effects.connect(small).connect(wetFx).connect(rumble);
    master = ctx.createGain(); master.gain.value = 0.42; master.connect(effects); // the synthesised sounds
    music = ctx.createGain(); music.gain.value = 0; music.connect(ctx.destination); dip = ctx.createGain(); dip.connect(music);
    echo = room(3, 3.2); const wet = ctx.createGain(); wet.gain.value = 0.7; echo.connect(wet).connect(dip);
    applyLevel(); startAmbience(); loadBank();
  }
  if (ctx.state !== 'running') ctx.resume();
}

function startAmbience() {
  // Low cave rumble.
  const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 130;
  const g = ctx.createGain(); g.gain.value = 0.16;
  src.connect(lp).connect(g).connect(master); src.start();
  // Torch crackle: sparse loud samples in an otherwise silent loop.
  const buf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate), d = buf.getChannelData(0);
  for (let n = 0; n < 34; n++) {
    const at = Math.floor(Math.random() * (d.length - 700)), amp = 0.2 + Math.random() * 0.8;
    for (let i = 0; i < 600; i++) d[at + i] += (Math.random() * 2 - 1) * amp * Math.exp(-i / 70);
  }
  const fire = ctx.createBufferSource(); fire.buffer = buf; fire.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.6;
  const fg = ctx.createGain(); fg.gain.value = 0.12;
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
  tick: () => burst('bandpass', 2600, 1200, 0.05, 0.3, 3),
  fuse: () => { burst('highpass', 2200, 6500, 0.75, 0.4); slide(180, 720, 0.75, 0.16, 'square', 1500); },
  raise: () => { slide(70, 190, 0.8, 0.22, 'sawtooth', 600); burst('bandpass', 200, 900, 0.8, 0.35, 2); },
  chant: () => { for (const f of [98, 116.5, 147]) slide(f, f * 1.06, 1.1, 0.14, 'sawtooth', 620); },
  soul: () => { slide(520, 880, 0.55, 0.14, 'sine'); slide(780, 1170, 0.5, 0.07, 'sine', 3000, 0.06); },
  blink: () => { slide(900, 140, 0.32, 0.22, 'sine', 3000); burst('highpass', 5000, 1500, 0.3, 0.25); },
  // abilities
  zap: () => { burst('highpass', 1800, 6000, 0.22, 0.7); slide(1900, 220, 0.2, 0.2, 'square', 5000); },
  freeze: () => { for (const [i, f] of [1568, 2093, 2637].entries()) later(i * 40, () => tone(f, 0.5, 0.09)); burst('highpass', 4200, 7000, 0.3, 0.3); },
  shatter: () => { burst('highpass', 3000, 7600, 0.32, 0.75); for (let i = 0; i < 5; i++) later(i * 35, () => tone(1800 + Math.random() * 1800, 0.2, 0.06)); },
  thorns: () => { tone(392, 0.4, 0.2); burst('bandpass', 600, 1900, 0.3, 0.6); },
  phoenix: () => { slide(80, 640, 1.1, 0.5, 'sawtooth', 1800); burst('lowpass', 300, 2600, 1.1, 1.1); for (const [i, f] of [392, 523, 659, 784].entries()) later(500 + i * 90, () => tone(f, 1.2, 0.16)); },
  // loot, base and menus
  drop: () => { tone(587, 0.35, 0.14); later(80, () => tone(880, 0.4, 0.12)); },
  epic: () => { for (const [i, f] of [440, 554, 659, 880].entries()) later(i * 85, () => { tone(f, 0.9, 0.17); tone(f * 2, 0.6, 0.05); }); },
  portal: () => { slide(110, 330, 1.4, 0.24, 'sawtooth', 900); slide(165, 494, 1.4, 0.16, 'sine'); burst('bandpass', 300, 1500, 1.3, 0.35, 1.5); },
  open: () => { burst('bandpass', 380, 760, 0.16, 0.3, 1.5); tone(294, 0.25, 0.07); },
  yip: () => { slide(640, 1180, 0.09, 0.2, 'triangle', 3200); later(120, () => slide(760, 1320, 0.1, 0.2, 'triangle', 3200)); },
  count: () => tone(880, 0.05, 0.05),
  level: () => { for (const [i, f] of [294, 370, 440, 587, 740].entries()) later(i * 95, () => { tone(f, 1.0, 0.17); tone(f / 2, 1.0, 0.1); }); },
  bless: () => { for (const f of [294, 440, 587, 698]) tone(f, 1.8, 0.1); burst('highpass', 4000, 7000, 0.9, 0.12); },
  wave: () => { tone(98, 1.6, 0.3); tone(146.8, 1.4, 0.18); },
  heal: () => { tone(523, 0.3, 0.13); setTimeout(() => tone(784, 0.4, 0.13), 90); },
};
// Older names, and the monsters' weapons.
const ALIAS = { swing: 'swing_blade', heavy: 'swing_great', hit: 'on_bone', crunch: 'weight' }, BIG = { weight: 0.6, slam: 0.4, blast: 0.35, meteorhit: 0.25, roar: 0.35, parry: 0.5, quake: 0.4, fall: 0.3 };
const last = {}, turn = {}, crowd = {}; // crowd: how much of a sound is still ringing, so a wall of fire swells instead of shouting
let clamor = 0, heard = 0;
/** Plays a sound by name. Recordings never repeat the same take twice running; `loud` scales the volume. */
export function playSound(name, loud = 1) {
  if (!ctx || ctx.state !== 'running') return; name = ALIAS[name] || name;
  const now = ctx.currentTime; if (now - (last[name] || -1) < 0.045) return;
  const takes = BANK[name]; if (!takes) { if (SOUNDS[name]) { last[name] = now; SOUNDS[name](); } return; }
  if (!bank) return;
  const ringing = (crowd[name] || 0) * Math.exp(-(now - (last[name] || 0)) / 0.6), around = clamor * Math.exp(-(now - heard) / 0.5); crowd[name] = ringing + 1; clamor = around + 1; heard = last[name] = now; loud /= (1 + ringing * 0.75) * (1 + Math.max(0, around - 3) * 0.1);
  let k = Math.floor(Math.random() * takes.length); if (k === turn[name]) k = (k + 1) % takes.length; turn[name] = k;
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bank; s.playbackRate.value = 0.95 + Math.random() * 0.1; g.gain.value = loud * (0.88 + Math.random() * 0.2);
  s.connect(g).connect(effects); s.start(now, takes[k][0] + shift, takes[k][1] + 0.02);
  if (BIG[name]) { dip.gain.cancelScheduledValues(now); dip.gain.setTargetAtTime(BIG[name], now, 0.015); dip.gain.setTargetAtTime(1, now + 0.22, 0.35); }
}
