import { musicBus } from './audio.js';

// The score, played live from a small set of synthesised instruments. Each mood is a tempo, a chord
// cycle and the layers that play over it; moods change on the next bar so nothing is cut off.
const hz = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI note to pitch
const D = 38; // low D
const CHORDS = {
  refuge: [[0, 7, 12, 15, 19], [-4, 3, 8, 12, 15], [-2, 5, 10, 14, 17], [-5, 2, 7, 10, 14]],
  crypt: [[0, 7, 12, 15], [0, 7, 13, 15], [-4, 3, 8, 15], [-5, 2, 8, 14]],
  fight: [[0, 7, 12, 15], [0, 7, 12, 15], [-4, 3, 8, 12], [1, 8, 13, 17]],
  boss: [[0, 7, 12, 15], [1, 8, 13, 16], [0, 7, 12, 18], [-1, 6, 11, 14]],
};
const MOODS = {
  refuge: { bpm: 66, chords: 'refuge', pad: 0.055, bell: 0.09, melody: [19, null, 15, null, 12, null, 14, 15, null, null, 12, null, 10, null, 7, null] },
  crypt: { bpm: 60, chords: 'crypt', pad: 0.06, bell: 0.05, melody: [12, null, null, null, null, 13, null, null, 7, null, null, null, null, null, null, null] },
  fight: { bpm: 108, chords: 'fight', pad: 0.045, drums: 1, bass: 0.2 },
  boss: { bpm: 124, chords: 'boss', pad: 0.06, drums: 2, bass: 0.24, brass: 0.1 },
  victory: { bpm: 72, chords: 'refuge', pad: 0.07, bell: 0.12, melody: [12, null, 15, null, 19, null, 24, null, 22, null, 19, null, 24, null, null, null] },
};
const KICK = [[1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0], [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1]];
const TOM = [[0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1]];
const RIFF = [0, 0, 12, 0, 0, 13, 0, 12, 0, 0, 15, 0, 13, 0, 12, 7];

let mood = MOODS.refuge, next = null, level = 0, step = 0, bar = 0, when = 0;

/** Changes the music. `heat` adds intensity within a mood (boss phase, or how deep you are). */
export function setMood(name, heat = 0) { next = { mood: MOODS[name], heat }; }

function note(bus, pitch, t, dur, vol, shape, cut, { attack = 0.01, wet = true, detune = 0 } = {}) {
  const { ctx, out, echo } = bus, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  o.type = shape; o.frequency.value = pitch; o.detune.value = detune; f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 0.8;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(out); if (wet) g.connect(echo);
  o.start(t); o.stop(t + dur + 0.05);
}
function thump(bus, t, from, to, dur, vol) {
  const { ctx, out } = bus, o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function rasp(bus, t, freq, dur, vol) {
  const { ctx, out, noise } = bus, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + dur);
}

function playStep(bus, t, sixteenth) {
  const chord = CHORDS[mood.chords][bar % 4], root = D + chord[0];
  if (step === 0) { // long chords, breathing in and out over the bar
    const len = sixteenth * 17;
    for (const n of chord) for (const d of [-7, 6]) note(bus, hz(D + 12 + n), t, len, mood.pad / 2.4, 'sawtooth', 420 + level * 160, { attack: len * 0.35, detune: d });
    note(bus, hz(root), t, len, mood.pad * 2.2, 'sine', 300, { attack: 0.3, wet: false });
  }
  if (mood.bell) { const m = mood.melody[(step + (bar % 2) * 3) % 16]; if (m !== null && (bar % 4 !== 3 || step < 9)) { note(bus, hz(D + 24 + m), t, 2.6, mood.bell, 'sine', 4000); note(bus, hz(D + 36 + m), t, 1.2, mood.bell * 0.25, 'triangle', 5000); } }
  if (mood.bass) { const n = RIFF[step], loud = step % 4 === 0 ? 1 : 0.62; if (level > 0 || step % 2 === 0) note(bus, hz(root + (n > 12 ? n - 12 : n)), t, sixteenth * 1.3, mood.bass * loud, 'sawtooth', 300 + level * 120, { wet: false }); }
  if (mood.drums) {
    const kit = Math.min(1, mood.drums - 1 + (level > 2 ? 1 : 0));
    if (KICK[kit][step]) { thump(bus, t, 120, 38, 0.28, 0.75); rasp(bus, t, 300, 0.06, 0.25); }
    if (TOM[kit][step]) thump(bus, t, 175 - (step % 5) * 14, 78, 0.2, 0.34);
    if (step % 8 === 4) rasp(bus, t, 1500, 0.16, 0.34); if (step % 2 === 0) rasp(bus, t, 6500, 0.035, step % 4 ? 0.06 : 0.1);
  }
  if (mood.brass && (step === 0 || step === 6 || (level > 0 && step === 11))) for (const n of [chord[0], chord[2], chord[3]]) note(bus, hz(D + 12 + n), t, sixteenth * 4.5, mood.brass * (1 + level * 0.15), 'sawtooth', 900 + level * 250, { attack: 0.03 });
}

/** Call every frame: schedules notes slightly ahead so the rhythm never stutters. */
export function updateMusic() {
  const bus = musicBus(); if (!bus) return;
  const now = bus.ctx.currentTime;
  if (when < now - 0.3) when = now + 0.06; // first run, or back from a hidden tab
  while (when < now + 0.16) {
    if (step === 0 && next) { mood = next.mood; level = next.heat; next = null; bar = 0; }
    const sixteenth = 60 / mood.bpm / 4;
    playStep(bus, when, sixteenth);
    when += sixteenth; step = (step + 1) % 16; if (step === 0) bar++;
  }
}
