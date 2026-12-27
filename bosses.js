// The five bosses. Same rules as bestiary.js: times are seconds into the clip, `wind` slows the wind-up so it can be read.
// `phases` are the health shares where a boss changes; attacks with `phase` only appear from then on.
// `tint` colours its shockwaves and eruptions. `behind` attacks punish standing at its back. `stalk` leaves the field
// (up into the dark or down into the water), hunts the hero with a circle on the floor, then lands on it.
const many = (n, from, step, make) => Array.from({ length: n }, (_, i) => ({ at: +(from + i * step).toFixed(3), ...make(i) }));

export const BOSSES = {
  cavalier: {
    feel: 'armor', name: 'The Last Cavalier', boss: true, hp: 1450, radius: 0.95, height: 3.0, scale: 1.25, body: [0.9, 1.7], poise: 190, speed: 3.4, turn: 3.4, moves: 'cavalier', skin: 'worn', entry: 'muster', xp: 150, tint: 0xa8c8ff, voice: 'neigh',
    clips: { idle: 'idle', walk: 'walk', run: 'trot', hit: 'idle', death: 'death', rise: 'rear' }, deathRate: 0.8, runRate: 1.1, preferred: 3.0, stomp: 0.33, sound: 'neigh', orb: 1,
    phases: [0.55], says: ['He calls for his riders'],
    awaken: { id: 'awaken', clip: 'rear', from: 0, wind: [0, 1], end: 2.7, range: [0, 99], cool: 0.5, weight: 0, events: [{ at: 0.4, kind: 'sound', name: 'neigh' }, { at: 1.95, kind: 'call', list: ['hound', 'archer', 'hound'], ring: 8, damage: 12 }] },
    attacks: [
      { id: 'gore', clip: 'gore', from: 0, wind: [0.34, 0.5], end: 0.95, range: [0, 3.6], cool: 0.8, weight: 4, warn: { arc: 1.25, reach: 3.7, at: 0.5 },
        events: [{ at: 0.36, kind: 'lunge', speed: 7 }, { at: 0.5, kind: 'arc', damage: 20, reach: 3.7, arc: 1.25, knock: 7, heavy: true }] },
      { id: 'kick', clip: 'kick', from: 0, wind: [0.4, 0.6], end: 1.2, range: [0, 3.2], cool: 0.5, weight: 14, behind: true, events: [{ at: 0.02, kind: 'warnArc', reach: 3.3, arc: 1.7, until: 0.6, turn: Math.PI }, { at: 0.6, kind: 'arc', damage: 24, reach: 3.3, arc: 1.7, knock: 10, heavy: true, turn: Math.PI }] },
      { id: 'trample', clip: 'rear', from: 0.2, wind: [0.8, 0.9], end: 2.5, range: [0, 5.2], cool: 1.2, weight: 3, warn: { circle: 2.5, ahead: 1.6, at: 1.92 },
        events: [{ at: 0.3, kind: 'sound', name: 'neigh' }, { at: 1.92, kind: 'circle', damage: 28, reach: 2.5, ahead: 1.6, knock: 8, heavy: true, quake: 0.22, ring: 7.5, ringDamage: 14, crack: 4.4 }] },
      { id: 'charge', clip: 'rear', from: 0.35, wind: [0.9, 1], end: 3.0, range: [4.5, 16], cool: 1.0, weight: 6, ranged: true, chain: { to: 'charge', phase: 1, reach: 16, odds: 0.6 }, charge: { from: 1.62, to: 2.75, speed: 13.5, damage: 30, daze: 2.4, rate: 1.25, past: 3.5 },
        events: [{ at: 0.36, kind: 'sound', name: 'neigh' }, { at: 0.6, kind: 'takeAim', until: 1.62, width: 2.1, length: 15, sound: 'metal' }, { at: 1.58, kind: 'clip', clip: 'run', rate: 1.2 }, { at: 1.62, kind: 'sound', name: 'gallop' }] },
      { id: 'riders', clip: 'rear', from: 0.3, wind: [0, 1], end: 2.6, range: [2, 16], cool: 1.8, weight: 4, phase: 1, ranged: true, events: [{ at: 0.4, kind: 'lances', count: 4, until: 1.6, damage: 20 }, { at: 0.5, kind: 'sound', name: 'gallop' }, { at: 1.95, kind: 'circle', damage: 18, reach: 2.2, ahead: 1.2, knock: 6, quake: 0.12 }] },
    ],
  },
  weaver: {
    feel: 'bone', name: 'The Bone Weaver', boss: true, hp: 2000, radius: 1.15, height: 2.2, scale: 2.0, body: [1.1, 2.0], poise: 210, speed: 3.5, turn: 3.6, moves: 'weaver', skin: 'worn', entry: 'descend', xp: 200, tint: 0x4dffa0, voice: 'screech', lamp: 'grave',
    clips: { idle: 'idle', walk: 'walk', run: 'walk', hit: 'hit', death: 'death', rise: 'threat' }, deathRate: 0.7, runRate: 1.9, preferred: 3.4, sound: 'screech', orb: 1,
    phases: [0.6, 0.3], says: ['Her brood is hatching', 'She climbs into the dark'],
    awaken: { id: 'awaken', clip: 'threat', from: 0, wind: [0, 1], end: 2.5, range: [0, 99], cool: 0.4, weight: 0, events: [{ at: 0.2, kind: 'sound', name: 'screech' }, { at: 1.3, kind: 'call', list: ['widow', 'widow', 'widow'], health: 0.5, ring: 7, damage: 14 }] },
    attacks: [
      { id: 'slam', clip: 'slam', from: 0, wind: [0.27, 0.34], end: 1.1, range: [0, 4.6], cool: 0.6, weight: 4, chain: { to: 'bite', phase: 1, reach: 4, odds: 0.5 }, warn: { circle: 2.0, ahead: 2.6, at: 0.38 },
        events: [{ at: 0.38, kind: 'circle', damage: 27, reach: 2.0, ahead: 2.6, knock: 7, heavy: true, quake: 0.2, crack: 3.4 }] },
      { id: 'bite', clip: 'bite', from: 0, wind: [0.17, 0.26], end: 0.95, range: [0, 4.2], cool: 0.7, weight: 3, warn: { arc: 0.9, reach: 4.0, at: 0.24 },
        events: [{ at: 0.18, kind: 'lunge', speed: 6 }, { at: 0.24, kind: 'arc', damage: 20, reach: 4.0, arc: 0.9, knock: 4, poison: 3 }, { at: 0.25, kind: 'sound', name: 'snap' }] },
      { id: 'leap', clip: 'leap', from: 0, wind: [0.28, 0.4], end: 1.32, range: [4, 13], cool: 1.4, weight: 5, ranged: true, jump: { from: 0.3, to: 1.0, at: 1.02 }, warn: { circle: 2.5, at: 1.02 },
        events: [{ at: 1.02, kind: 'circle', damage: 30, reach: 2.5, knock: 9, heavy: true, quake: 0.28, ring: 7, ringDamage: 14, crack: 4.6 }] },
      { id: 'webs', clip: 'threat', from: 0.3, wind: [0, 1], end: 2.2, range: [2.5, 14], cool: 1.3, weight: 4, ranged: true, events: [{ at: 0.4, kind: 'sound', name: 'screech' }, ...many(4, 0.7, 0.28, (i) => ({ kind: 'web', spread: i ? 2.6 : 0 }))] },
      { id: 'ambush', clip: 'leap', from: 0, wind: [0.28, 0.6], end: 4.6, range: [0, 16], cool: 1.2, weight: 6, phase: 2, ranged: true, stalk: { from: 0.32, lock: 2.7, at: 3.3, height: 9, speed: 4.6, radius: 2.7 },
        events: [{ at: 0.34, kind: 'sound', name: 'screech' }, { at: 3.12, kind: 'clip', clip: 'leap', from: 0.8 }, { at: 3.3, kind: 'circle', damage: 36, reach: 2.7, knock: 10, heavy: true, quake: 0.35, ring: 8.5, ringDamage: 16, crack: 5.4 }] },
    ],
  },
  abbot: {
    feel: 'flesh', name: 'The Drowned Abbot', boss: true, hp: 2500, radius: 1.0, height: 3.4, scale: 1.55, body: [0.9, 1.7], poise: 230, speed: 2.4, turn: 3.0, moves: 'abbot', skin: 'worn', entry: 'surface', xp: 250, tint: 0x46c8ff, voice: 'moan',
    clips: { idle: 'idle', walk: 'walk', run: 'walk', hit: 'hit', death: 'death', rise: 'roar' }, deathRate: 1.3, runRate: 1.7, preferred: 3.0, stomp: 1.55, sound: 'moan', orb: 1,
    phases: [0.62, 0.3], says: ['The water rises to his voice', 'The bell tolls for you'],
    awaken: { id: 'awaken', clip: 'roar', from: 0.4, wind: [0, 1], end: 3.4, range: [0, 99], cool: 0.4, weight: 0, events: [{ at: 0.5, kind: 'sound', name: 'moan' }, { at: 1.6, kind: 'call', list: ['maw', 'maw'], ring: 9, damage: 16 }] },
    attacks: [
      { id: 'claw', clip: 'claw', from: 0, wind: [0.4, 0.5], end: 1.0, range: [0, 3.6], cool: 0.6, weight: 4, chain: { to: 'tail', phase: 1, reach: 4.5, odds: 0.45 }, warn: { arc: 2.1, reach: 3.6, at: 0.55 },
        events: [{ at: 0.42, kind: 'lunge', speed: 5 }, { at: 0.55, kind: 'arc', damage: 25, reach: 3.6, arc: 2.1, knock: 7, heavy: true }] },
      { id: 'tail', clip: 'tail', from: 0, wind: [0.5, 0.75], end: 2.2, range: [0, 4.6], cool: 0.9, weight: 3, events: [{ at: 0.04, kind: 'ring', reach: 4.5, until: 0.95 }, { at: 0.8, kind: 'sound', name: 'heavy' }, { at: 0.95, kind: 'circle', damage: 30, reach: 4.4, knock: 10, heavy: true, quake: 0.14 }] },
      { id: 'tide', clip: 'roar', from: 0.6, wind: [0, 1], end: 3.0, range: [3, 14], cool: 1.6, weight: 4, ranged: true, events: [{ at: 0.7, kind: 'sound', name: 'moan' }, { at: 1.2, kind: 'spokes', arms: 3, steps: 5, damage: 22, toward: true, fan: 0.5, curl: 0.03 }, { at: 2.0, kind: 'erupt', count: 3, spread: 2, damage: 22 }] },
      { id: 'bell', clip: 'roar', from: 0.9, wind: [0, 1], end: 3.7, range: [0, 10], cool: 1.8, weight: 4, phase: 1, ranged: true, events: many(4, 1.4, 0.62, () => ({ kind: 'toll', reach: 9.5, damage: 16 })) },
      { id: 'dive', clip: 'swim', from: 0, wind: [0, 1], end: 3.9, range: [3.5, 16], cool: 1.2, weight: 4, ranged: true, stalk: { from: 0.05, lock: 2.0, at: 2.65, height: -3.4, speed: 4.4, radius: 2.4 },
        events: [{ at: 0.05, kind: 'sound', name: 'splash' }, { at: 2.5, kind: 'clip', clip: 'claw', from: 0.1 }, { at: 2.65, kind: 'surge', damage: 32, reach: 2.4 }] },
      { id: 'undertow', clip: 'roar', from: 0.6, wind: [0, 1], end: 3.2, range: [3, 12], cool: 0.1, weight: 4, phase: 2, ranged: true, chain: { to: 'tail', phase: 2, reach: 99, odds: 1 }, events: [{ at: 0.7, kind: 'sound', name: 'water' }, ...many(20, 0.8, 0.11, () => ({ kind: 'pull', force: 4.4, reach: 12 }))] },
    ],
  },
  ashmother: {
    feel: 'flesh', name: 'Ashmother', boss: true, hp: 3000, radius: 1.15, height: 2.6, scale: 1.5, offset: -0.3, body: [1.3, 2.5], poise: 260, speed: 2.7, turn: 2.8, moves: 'ashmother', skin: 'worn', entry: 'glide', xp: 320, tint: 0xff6a14, voice: 'roar',
    clips: { idle: 'idle', walk: 'walk', run: 'walk', hit: 'hit', death: 'death', rise: 'fly' }, deathRate: 1.2, runRate: 1.5, preferred: 3.8, sound: 'roar', orb: 1,
    phases: [0.65, 0.32], says: ['Ash begins to fall', 'She burns the sky'],
    awaken: { id: 'awaken', clip: 'roar', from: 0.6, wind: [0, 1], end: 3.6, range: [0, 99], cool: 0.4, weight: 0, events: [{ at: 1.2, kind: 'call', list: ['wretch', 'wretch', 'wretch'], ring: 9, damage: 18 }] },
    attacks: [
      { id: 'claw', clip: 'claw', from: 0, wind: [0.42, 0.55], end: 1.4, range: [0, 4.6], cool: 0.7, weight: 4, chain: { to: 'breath', phase: 1, reach: 9, odds: 0.4 }, warn: { arc: 2.0, reach: 4.6, at: 0.62 },
        events: [{ at: 0.45, kind: 'lunge', speed: 5 }, { at: 0.62, kind: 'arc', damage: 29, reach: 4.6, arc: 2.0, knock: 8, heavy: true }] },
      { id: 'breath', clip: 'breath', from: 0, wind: [0.7, 0.75], end: 2.9, range: [2, 10], cool: 1.8, weight: 4, ranged: true, warn: { arc: 0.8, reach: 9.4, at: 0.95 }, events: many(15, 0.95, 0.1, (i) => ({ kind: 'flame', reach: 9, arc: 0.78, damage: 10, first: i === 0, from: 2.4, y: 1.1 })) },
      { id: 'wall', clip: 'breath', from: 0, wind: [0.7, 0.85], end: 2.7, range: [3, 16], cool: 1.5, weight: 4, ranged: true, events: [{ at: 0.3, kind: 'sound', name: 'growl' }, { at: 0.95, kind: 'sound', name: 'breath' }, { at: 0.95, kind: 'spokes', arms: 3, steps: 7, damage: 26, toward: true, fan: 0.42 }] },
      { id: 'dive', clip: 'fly', from: 0, wind: [0, 1], end: 4.4, range: [3.5, 18], cool: 1.4, weight: 4, ranged: true, stalk: { from: 0.1, lock: 2.2, at: 2.9, height: 9, speed: 5, radius: 3.1 },
        events: [{ at: 0.1, kind: 'sound', name: 'wings' }, { at: 0.8, kind: 'sound', name: 'wings' }, { at: 2.3, kind: 'sound', name: 'roar' }, { at: 2.9, kind: 'clip', clip: 'idle' }, { at: 2.9, kind: 'land', reach: 3.1, damage: 36, pools: 3 }] },
      { id: 'ashfall', clip: 'roar', from: 0.6, wind: [0, 1], end: 3.9, range: [0, 18], cool: 1.6, weight: 5, phase: 1, ranged: true, events: [{ at: 0.7, kind: 'sound', name: 'roar' }, ...many(7, 1.1, 0.34, (i) => ({ kind: 'erupt', count: 2, spread: 2.4 + i * 0.1, damage: 24 }))] },
      { id: 'pyre', clip: 'breath', from: 0, wind: [0.5, 0.9], end: 3.0, range: [0, 18], cool: 1.6, weight: 5, phase: 2, ranged: true, events: [{ at: 0.6, kind: 'closing', reach: 7.5, count: 13, gap: 3, damage: 28 }, { at: 1.5, kind: 'closing', reach: 5, count: 10, gap: 3, damage: 28 }] },
    ],
  },
  colossus: {
    feel: 'stone', name: 'The Crypt Colossus', boss: true, last: true, hp: 5200, radius: 1.35, height: 4.4, scale: 2.55, poise: 380, speed: 2.35, turn: 3, moves: 'human', skin: 'rock', entry: 'quake', xp: 700, tint: 0x33ff73, voice: 'roar',
    clips: { idle: 'm_brute', walk: 'm_stomp', run: 'm_stomp', hit: 'hit', death: 'm_crumble', rise: 'm_yell' }, extra: ['m_dizzy'], runRate: 0.9, preferred: 3.0, stomp: 0.71, sound: 'stone', orb: 1,
    phases: [0.75, 0.5, 0.25], says: ['The Colossus calls the dead', 'The riders answer him', 'The Colossus breaks his chains'],
    awaken: { id: 'awaken', clip: 'm_yell', from: 0.5, wind: [0, 1], end: 2.6, range: [0, 99], cool: 0.4, weight: 0, events: [{ at: 1.35, kind: 'summon' }] },
    attacks: [
      { id: 'backhand', clip: 'm_claw', from: 0, wind: [0.48, 0.6], end: 1.4, range: [0, 4.6], cool: 0.5, weight: 4, chain: { to: 'quake', phase: 1, reach: 6, odds: 0.55 }, warn: { arc: 2.7, reach: 4.7, at: 0.6 },
        events: [{ at: 0.5, kind: 'lunge', speed: 5 }, { at: 0.6, kind: 'arc', damage: 30, reach: 4.7, arc: 2.7, knock: 9, heavy: true }] },
      { id: 'quake', clip: 'm_pound', from: 0, wind: [0.42, 0.5], end: 1.25, range: [0, 6.5], cool: 1.0, weight: 3, chain: { to: 'backhand', phase: 2, reach: 4.5, odds: 0.5 }, warn: { circle: 3.0, ahead: 2.3, at: 0.68 },
        events: [{ at: 0.68, kind: 'circle', damage: 40, reach: 3.0, ahead: 2.3, knock: 10, heavy: true, quake: 0.4, ring: 11, ringDamage: 20, crack: 7 }] },
      { id: 'charge', clip: 'm_stomp', from: 0, wind: [0.8, 0.8], end: 2.35, range: [5, 16], cool: 1.4, weight: 4, ranged: true, charge: { from: 0.8, to: 2.1, speed: 12.5, damage: 42, daze: 2.8 },
        events: [{ at: 0.04, kind: 'takeAim', until: 0.8, width: 3.1, length: 16, sound: 'growl' }] },
      { id: 'graveburst', clip: 'm_burst', from: 0.3, wind: [0, 1], end: 2.5, range: [2.4, 16], cool: 1.8, weight: 3, ranged: true,
        events: [{ at: 0.72, kind: 'erupt', count: 4, spread: 2.6, damage: 25 }, { at: 1.35, kind: 'erupt', count: 2, spread: 1.4, damage: 25 }, { at: 1.95, kind: 'erupt', count: 3, spread: 1.8, damage: 25, quake: 0.12 }] },
      { id: 'wheel', clip: 'm_burst', from: 0.3, wind: [0, 1], end: 2.3, range: [0, 16], cool: 2.0, weight: 4, phase: 1, ranged: true, events: [{ at: 0.6, kind: 'spokes', arms: 4, steps: 6, damage: 27, toward: true, curl: 0.09 }] },
      { id: 'host', clip: 'm_yell', from: 0.5, wind: [0, 1], end: 2.6, range: [3, 16], cool: 1.6, weight: 4, phase: 2, ranged: true, events: [{ at: 0.6, kind: 'sound', name: 'gallop' }, { at: 0.6, kind: 'lances', count: 6, until: 1.7, damage: 24 }] },
      { id: 'grave', clip: 'm_burst', from: 0.3, wind: [0, 1], end: 2.5, range: [0, 16], cool: 1.4, weight: 5, phase: 3, ranged: true, events: [{ at: 0.6, kind: 'closing', reach: 8, count: 14, gap: 3, damage: 30 }, { at: 1.2, kind: 'closing', reach: 5.6, count: 11, gap: 3, damage: 30 }, { at: 1.8, kind: 'closing', reach: 3.2, count: 7, gap: 2, damage: 30 }] },
    ],
  },
};
