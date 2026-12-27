// Everything that makes each monster different. Times are seconds into the clip.
// `wind` slows the clip until that point so the blow can be read; `end` hands control back.
// Event kinds: lunge, arc, circle, spit, erupt. `warn` paints the floor when the attack begins.
export const MONSTERS = {
  hollow: {
    name: 'The Hollow', hp: 92, radius: 0.42, height: 1.85, scale: 1, poise: 27, speed: 3.5, turn: 9, moves: 'moves', skin: 'worn',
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
    name: 'The Widow', hp: 70, radius: 0.62, height: 0.95, scale: 1.05, poise: 24, speed: 4.1, turn: 8, moves: 'widow_moves', skin: 'worn',
    clips: { idle: 'idle', walk: 'walk', run: 'walk', hit: 'hit', death: 'death', rise: 'threat' }, runRate: 2.1, preferred: 4.2, kite: true, sound: 'hiss', orb: 0.2,
    attacks: [
      { id: 'bite', clip: 'bite', from: 0, wind: [0.07, 0.16], end: 1.0, range: [0, 2.3], cool: 0.8, weight: 4, warn: { arc: 0.95, reach: 2.4, at: 0.2 },
        events: [{ at: 0.2, kind: 'arc', damage: 12, reach: 2.4, arc: 0.95, knock: 3, poison: 2 }] },
      { id: 'pounce', clip: 'pounce', from: 0, wind: [0.24, 0.42], end: 1.35, range: [2.6, 6.5], cool: 2.0, weight: 3, jump: { from: 0.28, to: 0.98, at: 1.0 }, warn: { circle: 1.35, at: 1.0 },
        events: [{ at: 1.0, kind: 'circle', damage: 18, reach: 1.35, knock: 6, heavy: true, quake: 0.05 }] },
      { id: 'spit', clip: 'spit', from: 0, wind: [0.2, 0.4], end: 1.05, range: [3.2, 9], cool: 1.7, weight: 3, ranged: true, events: [{ at: 0.32, kind: 'spit', damage: 12 }] },
    ],
  },
  colossus: {
    name: 'The Crypt Colossus', boss: true, hp: 800, radius: 0.95, height: 3.0, scale: 1.65, poise: 170, speed: 1.75, turn: 2.6, moves: 'moves', skin: 'rock',
    clips: { idle: 'm_brute', walk: 'm_stomp', run: 'm_stomp', hit: 'hit', death: 'm_crumble', rise: 'm_yell' }, runRate: 1.0, preferred: 2.3, stomp: 0.71, sound: 'stone', orb: 1,
    attacks: [
      { id: 'backhand', clip: 'm_claw', from: 0, wind: [0.48, 0.6], end: 1.5, range: [0, 3.2], cool: 0.8, weight: 3, warn: { arc: 2.7, reach: 3.3, at: 0.6 },
        events: [{ at: 0.5, kind: 'lunge', speed: 3 }, { at: 0.6, kind: 'arc', damage: 25, reach: 3.3, arc: 2.7, knock: 8, heavy: true }] },
      { id: 'quake', clip: 'm_pound', from: 0, wind: [0.42, 0.5], end: 1.25, range: [0, 5], cool: 1.5, weight: 3, warn: { circle: 2.1, ahead: 1.7, at: 0.68 },
        events: [{ at: 0.68, kind: 'circle', damage: 36, reach: 2.1, ahead: 1.7, knock: 9, heavy: true, quake: 0.3, ring: 6.8, ringDamage: 16, crack: 5.4 }] },
      { id: 'graveburst', clip: 'm_burst', from: 0.3, wind: [0, 1], end: 2.5, range: [2.4, 12], cool: 3, weight: 4, ranged: true,
        events: [{ at: 0.72, kind: 'erupt', count: 4, spread: 2.6, damage: 22 }, { at: 1.35, kind: 'erupt', count: 1, spread: 0, damage: 22 }, { at: 1.95, kind: 'erupt', count: 2, spread: 1.6, damage: 22, quake: 0.12 }] },
    ],
  },
};
/** How many of each can be on the field at once. */
export const POOL = { hollow: 5, widow: 3, colossus: 1 };
