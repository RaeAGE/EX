import { BOSSES } from './bosses.js';

// Everything that makes each monster different. Times are seconds into the clip.
// `wind` slows the clip until that point so the blow can be read; `end` hands control back.
// Event kinds: lunge, arc, circle, spit, erupt, plus the ones in brains.js and bosscraft.js. `warn` paints the floor when the attack begins.
export const MONSTERS = {
  hollow: {
    feel: 'bone',
    name: 'The Hollow', hp: 92, radius: 0.42, height: 1.85, scale: 1, poise: 27, speed: 3.5, turn: 9, moves: 'human', skin: 'worn', entry: 'claw', xp: 9,
    clips: { idle: 'm_idle', walk: 'walk', run: 'jog', hit: 'hit', death: 'm_fall', rise: 'm_rise' }, runRate: 1.0, preferred: 1.5, sound: 'bone', orb: 0.24,
    attacks: [
      { id: 'slash', clip: 'combo', from: 0, wind: [0.16, 0.42], end: 0.62, range: [0, 2.1], cool: 0.7, weight: 3, warn: { arc: 2.1, reach: 1.85, at: 0.24 },
        events: [{ at: 0.15, kind: 'lunge', speed: 4.5 }, { at: 0.24, kind: 'arc', damage: 11, reach: 1.85, arc: 2.1, knock: 2.5 }] },
      { id: 'flurry', clip: 'combo', from: 0, wind: [0.16, 0.36], end: 2.25, range: [0, 2.5], cool: 1.3, weight: 2, warn: { arc: 2.1, reach: 1.9, at: 0.24 },
        events: [{ at: 0.15, kind: 'lunge', speed: 5 }, { at: 0.24, kind: 'arc', damage: 9, reach: 1.9, arc: 2.1, knock: 2 }, { at: 0.6, kind: 'aim' }, { at: 0.68, kind: 'lunge', speed: 5 }, { at: 0.75, kind: 'arc', damage: 9, reach: 1.9, arc: 2.1, knock: 2 },
          { at: 1.3, kind: 'aim' }, { at: 1.36, kind: 'warnArc', reach: 2.1, arc: 2, until: 1.6 }, { at: 1.5, kind: 'lunge', speed: 7 }, { at: 1.6, kind: 'arc', damage: 18, reach: 2.1, arc: 2, knock: 6, heavy: true }] },
      { id: 'leap', clip: 'm_leap', from: 0.3, wind: [0.54, 0.6], end: 1.95, range: [3, 6.5], cool: 1.9, weight: 3, jump: { from: 0.58, to: 1.24, at: 1.28 }, warn: { circle: 1.45, at: 1.28 },
        events: [{ at: 1.28, kind: 'circle', damage: 20, reach: 1.45, knock: 6, heavy: true, quake: 0.06 }] },
    ],
  },
  widow: {
    feel: 'flesh',
    name: 'The Widow', hp: 70, radius: 0.62, height: 0.95, scale: 1.05, poise: 24, speed: 4.1, turn: 8, moves: 'widow_moves', skin: 'worn', entry: 'drop', xp: 12,
    clips: { idle: 'idle', walk: 'walk', run: 'walk', hit: 'hit', death: 'death', rise: 'threat' }, runRate: 2.1, preferred: 4.2, kite: true, sound: 'hiss', orb: 0.2,
    attacks: [
      { id: 'bite', clip: 'bite', from: 0, wind: [0.07, 0.16], end: 1.0, range: [0, 2.3], cool: 0.8, weight: 4, warn: { arc: 0.95, reach: 2.4, at: 0.2 },
        events: [{ at: 0.2, kind: 'arc', damage: 12, reach: 2.4, arc: 0.95, knock: 3, poison: 2 }] },
      { id: 'pounce', clip: 'pounce', from: 0, wind: [0.24, 0.42], end: 1.35, range: [2.6, 6.5], cool: 2.0, weight: 3, jump: { from: 0.28, to: 0.98, at: 1.0 }, warn: { circle: 1.35, at: 1.0 },
        events: [{ at: 1.0, kind: 'circle', damage: 18, reach: 1.35, knock: 6, heavy: true, quake: 0.05 }] },
      { id: 'spit', clip: 'spit', from: 0, wind: [0.2, 0.4], end: 1.05, range: [3.2, 9], cool: 1.7, weight: 3, ranged: true, events: [{ at: 0.32, kind: 'spit', damage: 12 }] },
    ],
  },
  archer: {
    feel: 'bone',
    name: 'Crypt Archer', hp: 62, radius: 0.4, height: 1.8, scale: 1, poise: 18, speed: 3.3, turn: 9, moves: 'human', skin: 'worn', entry: 'form', xp: 13,
    clips: { idle: 'm_idle', walk: 'walk', run: 'jog', hit: 'hit', death: 'm_collapse', rise: 'm_idle' }, extra: ['bow_loose'], deathRate: 1.7, runRate: 0.95, preferred: 6.4, kite: true, sound: 'bone', orb: 0.2,
    attacks: [
      { id: 'aimed', clip: 'bow_draw', from: 0.35, wind: [0.9, 1], end: 1.75, range: [2.5, 11], cool: 1.3, weight: 4, ranged: true,
        events: [{ at: 0.42, kind: 'takeAim', until: 1.12, lead: 0.12 }, { at: 1.12, kind: 'clip', clip: 'bow_loose' }, { at: 1.13, kind: 'loose', damage: 15, speed: 17 }] },
      { id: 'fan', clip: 'bow_draw', from: 0.2, wind: [0.9, 1], end: 2.0, range: [2.5, 9], cool: 2.4, weight: 2, ranged: true,
        events: [{ at: 0.35, kind: 'takeAim', until: 1.3, fan: [-0.3, 0, 0.3] }, { at: 1.3, kind: 'clip', clip: 'bow_loose' }, { at: 1.31, kind: 'loose', damage: 12, speed: 14, fan: [-0.3, 0, 0.3] }] },
      { id: 'vault', clip: 'm_sneak', from: 0, wind: [0.05, 1], end: 0.4, range: [0, 2.2], cool: 0.3, weight: 5, ranged: true, events: [{ at: 0.08, kind: 'blink', reach: 5 }] },
    ],
  },
  guard: {
    feel: 'armor',
    name: 'Crypt Bulwark', hp: 170, radius: 0.55, height: 2.0, scale: 1.12, poise: 75, speed: 2.3, turn: 4.2, moves: 'human', skin: 'worn', entry: 'form', xp: 24, shield: 95,
    clips: { idle: 'sh_idle', walk: 'walk', run: 'walk', hit: 'hit', death: 'm_fall', rise: 'sh_idle' }, extra: ['sh_break'], runRate: 1.5, preferred: 1.9, sound: 'crunch', orb: 0.4,
    attacks: [
      { id: 'bash', clip: 'sh_bash', from: 0, wind: [0.24, 0.42], end: 0.95, open: 0.45, range: [0, 2.6], cool: 0.9, weight: 3, warn: { arc: 1.5, reach: 2.1, at: 0.36 },
        events: [{ at: 0.24, kind: 'lunge', speed: 7 }, { at: 0.36, kind: 'arc', damage: 16, reach: 2.1, arc: 1.5, knock: 8, heavy: true }] },
      { id: 'mace', clip: 'combo', from: 0.62, wind: [1.36, 0.8], end: 2.4, open: 0.9, range: [0, 2.4], cool: 1.5, weight: 3, warn: { arc: 3, reach: 2.5, at: 1.58 },
        events: [{ at: 1.46, kind: 'lunge', speed: 5 }, { at: 1.58, kind: 'arc', damage: 26, reach: 2.5, arc: 3, knock: 7, heavy: true, quake: 0.08 }] },
      { id: 'rush', clip: 'jog', from: 0, wind: [0.62, 0.8], end: 1.65, open: 1.4, range: [3.5, 8], cool: 2.8, weight: 3, charge: { from: 0.62, to: 1.35, speed: 9.5, damage: 22, daze: 1.6 },
        events: [{ at: 0.02, kind: 'takeAim', until: 0.68, width: 1.3, length: 7.5, sound: 'metal' }] },
    ],
  },
  bomber: {
    feel: 'flesh',
    name: 'Blightbelly', hp: 48, radius: 0.48, height: 1.7, scale: 0.98, poise: 14, speed: 5.0, turn: 7, moves: 'human', skin: 'worn', entry: 'claw', xp: 10, volatile: { reach: 2.3, damage: 24 }, linger: 0.8,
    clips: { idle: 'm_idle', walk: 'm_scramble', run: 'm_scramble', hit: 'hit', death: 'm_drop', rise: 'm_rise' }, deathRate: 2.2, runRate: 1.35, preferred: 0.8, sound: 'splat', orb: 0.12,
    attacks: [{ id: 'burst', clip: 'm_rage', from: 0, wind: [0.72, 0.85], end: 1.2, range: [0, 1.7], cool: 1, weight: 1, ranged: true,
      events: [{ at: 0.01, kind: 'ring', reach: 2.5, until: 0.8 }, { at: 0.02, kind: 'sound', name: 'fuse' }, { at: 0.72, kind: 'detonate' }] }],
  },
  necro: {
    feel: 'bone',
    name: 'The Bonecaller', hp: 135, radius: 0.48, height: 2.1, scale: 1.12, poise: 34, speed: 2.4, turn: 6, moves: 'human', skin: 'worn', entry: 'form', xp: 34, caster: true,
    clips: { idle: 'm_float', walk: 'm_float', run: 'm_float', hit: 'hit', death: 'm_collapse', rise: 'm_float' }, extra: ['cast_shoot'], deathRate: 1.4, runRate: 1.2, preferred: 7, kite: true, sound: 'wail', orb: 0.7,
    attacks: [
      { id: 'raise', clip: 'cast_up', from: 0, wind: [0.5, 0.45], end: 0.95, range: [3, 14], cool: 4.2, weight: 4, ranged: true, events: [{ at: 0.02, kind: 'sound', name: 'chant' }, { at: 0.55, kind: 'raise', count: 2 }] },
      { id: 'souls', clip: 'cast_idle', from: 0, wind: [0.4, 0.7], end: 1.5, range: [3, 12], cool: 1.8, weight: 4, ranged: true,
        events: [{ at: 0.42, kind: 'clip', clip: 'cast_shoot' }, { at: 0.5, kind: 'loose', damage: 14, speed: 5.6, homing: 1.7, color: 0x4dffa0, sound: 'soul' }, { at: 0.78, kind: 'clip', clip: 'cast_shoot' }, { at: 0.86, kind: 'loose', damage: 14, speed: 5.6, homing: 1.7, color: 0x4dffa0, fan: [-0.5, 0.5], sound: 'soul' }] },
      { id: 'blink', clip: 'cast_blast', from: 0, wind: [0.2, 0.7], end: 0.55, range: [0, 2.6], cool: 0.8, weight: 6, ranged: true, events: [{ at: 0.24, kind: 'blink', reach: 7 }] },
    ],
  },
  hound: {
    feel: 'flesh',
    name: 'Gravehound', hp: 58, radius: 0.5, height: 1.0, scale: 0.78, offset: 0.1, body: [0.7], poise: 17, speed: 5.9, turn: 8, moves: 'hound', skin: 'worn', entry: 'form', xp: 11,
    clips: { idle: 'idle', walk: 'walk', run: 'run', hit: 'idle', death: 'death', rise: 'stalk' }, runRate: 1.05, preferred: 2.5, sound: 'yelp', orb: 0.15,
    attacks: [
      { id: 'bite', clip: 'bite', from: 0, wind: [0.24, 0.6], end: 0.85, range: [0, 2.3], cool: 0.7, weight: 3, warn: { arc: 1.1, reach: 2.0, at: 0.36 },
        events: [{ at: 0.24, kind: 'lunge', speed: 6 }, { at: 0.36, kind: 'arc', damage: 12, reach: 2.0, arc: 1.1, knock: 2.5 }, { at: 0.37, kind: 'sound', name: 'snap' }] },
      { id: 'pounce', clip: 'pounce', from: 0.2, wind: [0.55, 0.75], end: 1.95, range: [2.8, 7], cool: 1.7, weight: 4, jump: { from: 0.6, to: 1.38, at: 1.4 }, warn: { circle: 1.25, at: 1.4 },
        events: [{ at: 0.58, kind: 'sound', name: 'growl' }, { at: 1.4, kind: 'circle', damage: 17, reach: 1.25, knock: 5, heavy: true, quake: 0.04 }] },
      { id: 'howl', clip: 'howl', from: 0.3, wind: [0.4, 1], end: 2.3, range: [4, 12], cool: 7, weight: 1, ranged: true, events: [{ at: 1.0, kind: 'howl' }] },
    ],
  },
  serpent: {
    feel: 'bone',
    name: 'Marrow Serpent', hp: 185, radius: 0.55, height: 1.5, scale: 1.5, offset: 1.1, body: [0.9, 1.8, 2.7], poise: 62, speed: 2.7, turn: 3.6, moves: 'serpent', skin: 'worn', entry: 'form', xp: 28,
    clips: { idle: 'idle', walk: 'slither', run: 'slither', hit: 'hit', death: 'death', rise: 'sway' }, runRate: 1.5, preferred: 3.0, sound: 'rattle', orb: 0.5, linger: 1.6,
    attacks: [
      { id: 'strike', clip: 'bite', from: 0, wind: [0.4, 0.62], end: 1.2, range: [0, 4.2], cool: 1.1, weight: 4, warn: { arc: 0.62, reach: 4.1, at: 0.54 },
        events: [{ at: 0.05, kind: 'sound', name: 'hiss' }, { at: 0.54, kind: 'arc', damage: 21, reach: 4.1, arc: 0.62, knock: 5, poison: 2.5 }, { at: 0.55, kind: 'sound', name: 'snap' }] },
      { id: 'coil', clip: 'coil', from: 0, wind: [0.1, 1], end: 1.6, range: [0, 3], cool: 2.6, weight: 2,
        events: [{ at: 0.05, kind: 'coil', time: 1.25 }, { at: 0.3, kind: 'ring', reach: 3.6, until: 1.15 }, { at: 1.15, kind: 'lash', reach: 5, damage: 18 }] },
      { id: 'spit', clip: 'sway', from: 0, wind: [0.3, 0.8], end: 1.5, range: [4, 10], cool: 2.2, weight: 2, ranged: true, events: [{ at: 0.6, kind: 'spit', damage: 13 }, { at: 1.0, kind: 'spit', damage: 13 }] },
    ],
  },
  drake: {
    feel: 'flesh',
    name: 'The Cinder Drake', mini: true, hp: 620, radius: 0.85, height: 1.6, scale: 0.98, offset: -0.2, body: [0.9, 1.7], poise: 150, speed: 2.5, turn: 3, moves: 'drake', skin: 'worn', entry: 'form', xp: 130,
    clips: { idle: 'idle', walk: 'walk', run: 'walk', hit: 'hit', death: 'death', rise: 'idle' }, deathRate: 1.8, runRate: 1.7, preferred: 3.0, sound: 'roar', orb: 1, linger: 2,
    attacks: [
      { id: 'claw', clip: 'claw', from: 0, wind: [0.42, 0.6], end: 1.45, range: [0, 3.4], cool: 0.9, weight: 4, warn: { arc: 2, reach: 3.3, at: 0.62 },
        events: [{ at: 0.45, kind: 'lunge', speed: 5 }, { at: 0.62, kind: 'arc', damage: 24, reach: 3.3, arc: 2, knock: 7, heavy: true }] },
      { id: 'breath', clip: 'breath', from: 0, wind: [0.7, 0.8], end: 2.9, range: [2, 8], cool: 2.6, weight: 4, ranged: true, warn: { arc: 0.75, reach: 7, at: 0.95 },
        events: Array.from({ length: 14 }, (_, i) => ({ at: 0.95 + i * 0.1, kind: 'flame', reach: 6.8, arc: 0.72, damage: 8, first: i === 0 })) },
      { id: 'dive', clip: 'fly', from: 0, wind: [0.1, 0.6], end: 2.1, range: [3.5, 11], cool: 3.2, weight: 3, jump: { from: 0.1, to: 1.2, at: 1.22, lift: 3.4 }, warn: { circle: 2.6, at: 1.22 },
        events: [{ at: 0.1, kind: 'sound', name: 'wings' }, { at: 0.7, kind: 'sound', name: 'wings' }, { at: 1.22, kind: 'clip', clip: 'idle' }, { at: 1.22, kind: 'land', reach: 2.6, damage: 28 }] },
    ],
  },
  crow: {
    feel: 'flesh', name: 'Gallows Vulture', hp: 52, radius: 0.5, height: 2.1, scale: 1.25, poise: 12, speed: 4.6, turn: 6, moves: 'crow', skin: 'worn', entry: 'swoop', xp: 12, airborne: true,
    clips: { idle: 'flap', walk: 'flap', run: 'flap', hit: 'hop', death: 'death', rise: 'glide' }, extra: ['takeoff'], deathRate: 1.3, runRate: 1.2, preferred: 4.6, kite: true, sound: 'caw', orb: 0.15,
    attacks: [
      { id: 'swoop', clip: 'glide', from: 0, wind: [0.3, 0.5], end: 1.9, range: [2, 8], cool: 1.5, weight: 4, ranged: true, jump: { from: 0.3, to: 0.95, at: 0.95 }, warn: { circle: 1.3, at: 0.95 },
        events: [{ at: 0.01, kind: 'sound', name: 'caw' }, { at: 0.34, kind: 'clip', clip: 'land', from: 0.55 }, { at: 0.95, kind: 'circle', damage: 15, reach: 1.3, knock: 4 }, { at: 1.35, kind: 'clip', clip: 'takeoff', from: 0.3, rate: 1.3 }] },
      { id: 'peck', clip: 'hop', from: 0, wind: [0.2, 0.5], end: 0.8, range: [0, 2], cool: 0.8, weight: 3, warn: { arc: 1.1, reach: 1.8, at: 0.32 }, events: [{ at: 0.32, kind: 'arc', damage: 10, reach: 1.8, arc: 1.1, knock: 2 }] },
    ],
  },
  digger: {
    feel: 'bone', name: 'Gravedigger', hp: 135, radius: 0.5, height: 2.05, scale: 1.1, poise: 46, speed: 2.5, turn: 5, moves: 'human', skin: 'worn', entry: 'claw', xp: 19, tint: 0xc9a26a,
    clips: { idle: 'm_brute', walk: 'm_stomp', run: 'm_stomp', hit: 'hit', death: 'm_fall', rise: 'm_rise' }, runRate: 1.15, preferred: 1.9, sound: 'bone', orb: 0.3,
    attacks: [
      { id: 'sweep', clip: 'combo', from: 0, wind: [0.16, 0.3], end: 0.7, range: [0, 2.7], cool: 0.9, weight: 4, warn: { arc: 2.6, reach: 2.6, at: 0.25 }, events: [{ at: 0.16, kind: 'lunge', speed: 5 }, { at: 0.25, kind: 'arc', damage: 17, reach: 2.6, arc: 2.6, knock: 5 }] },
      { id: 'bury', clip: 'm_pound', from: 0, wind: [0.42, 0.6], end: 1.3, range: [0, 3], cool: 1.5, weight: 3, warn: { circle: 1.5, ahead: 1.5, at: 0.68 }, events: [{ at: 0.68, kind: 'circle', damage: 25, reach: 1.5, ahead: 1.5, knock: 7, heavy: true, quake: 0.08 }] },
      { id: 'grave', clip: 'm_burst', from: 0.4, wind: [0, 1], end: 1.8, range: [3.2, 9], cool: 2.6, weight: 2, ranged: true, events: [{ at: 0.72, kind: 'erupt', count: 2, spread: 1.6, damage: 17 }] },
    ],
  },
  maw: {
    feel: 'flesh', name: 'Drowned Maw', hp: 88, radius: 0.5, height: 1.0, scale: 0.62, lift: 0.26, body: [0.8], poise: 22, speed: 4.4, turn: 5, moves: 'maw', skin: 'worn', entry: 'surface', xp: 17, tint: 0x46c8ff,
    clips: { idle: 'idle', walk: 'swim', run: 'swim', hit: 'hit', death: 'death', rise: 'swim' }, deathRate: 1.8, runRate: 1.5, preferred: 2.2, sound: 'splash', orb: 0.2,
    attacks: [
      { id: 'bite', clip: 'bite', from: 0, wind: [0.34, 0.7], end: 1.0, range: [0, 2.8], cool: 0.8, weight: 4, warn: { arc: 1.0, reach: 2.7, at: 0.5 }, events: [{ at: 0.34, kind: 'lunge', speed: 8 }, { at: 0.5, kind: 'arc', damage: 17, reach: 2.7, arc: 1.0, knock: 3 }, { at: 0.52, kind: 'sound', name: 'snap' }] },
      { id: 'breach', clip: 'swim', from: 0, wind: [0, 1], end: 2.7, range: [3, 10], cool: 2.0, weight: 4, ranged: true, stalk: { from: 0.05, lock: 1.15, at: 1.6, height: -1.5, speed: 4.6, radius: 1.35 }, events: [{ at: 0.05, kind: 'sound', name: 'splash' }, { at: 1.5, kind: 'clip', clip: 'bite', from: 0.7 }, { at: 1.6, kind: 'surge', damage: 21, reach: 1.35 }] },
    ],
  },
  wretch: {
    feel: 'flesh', name: 'Cinder Wretch', hp: 64, radius: 0.42, height: 1.7, scale: 1.05, poise: 14, speed: 5.4, turn: 8, moves: 'human', skin: 'worn', entry: 'claw', xp: 14, tint: 0xff6a14, burns: 0.055, volatile: { reach: 1.7, damage: 15 }, linger: 0.8,
    clips: { idle: 'm_idle', walk: 'm_scramble', run: 'm_scramble', hit: 'hit', death: 'm_drop', rise: 'm_rise' }, deathRate: 2.2, runRate: 1.4, preferred: 1.3, sound: 'burst', orb: 0.16,
    attacks: [
      { id: 'rake', clip: 'm_claw', from: 0.2, wind: [0.5, 0.75], end: 1.1, range: [0, 2.2], cool: 0.5, weight: 3, warn: { arc: 1.9, reach: 2.0, at: 0.6 }, events: [{ at: 0.5, kind: 'lunge', speed: 7 }, { at: 0.6, kind: 'arc', damage: 14, reach: 2.0, arc: 1.9, knock: 3 }] },
      { id: 'leap', clip: 'm_leap', from: 0.3, wind: [0.54, 0.75], end: 1.8, range: [3, 7], cool: 1.4, weight: 3, jump: { from: 0.58, to: 1.24, at: 1.28 }, warn: { circle: 1.3, at: 1.28 }, events: [{ at: 1.28, kind: 'circle', damage: 18, reach: 1.3, knock: 5, heavy: true, quake: 0.04 }, { at: 1.29, kind: 'ember' }] },
    ],
  },
  ...BOSSES,
};
/** How many of each can be on the field at once. */
export const POOL = { hollow: 6, widow: 4, archer: 3, guard: 2, bomber: 4, necro: 1, hound: 4, serpent: 2, drake: 1, crow: 4, digger: 3, maw: 4, wretch: 5, cavalier: 1, weaver: 1, abbot: 1, ashmother: 1, colossus: 1 };
