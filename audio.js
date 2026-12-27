// All sound is synthesised with Web Audio; there are no audio files to load.
let ctx, master, noise;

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

const SOUNDS = {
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
export function playSound(name) { SOUNDS[name](); }
