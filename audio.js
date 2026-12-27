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
  block: () => { tone(310, 0.16, 0.12); tone(467, 0.12, 0.08); },
  slam: () => { burst('lowpass', 900, 50, 0.7, 1.1); tone(52, 0.5, 0.7); burst('highpass', 2600, 900, 0.25, 0.2); },
};
export function playSound(name) { SOUNDS[name](); }
