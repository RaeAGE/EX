
import { addFire } from './effects.js';
import { placeFissure } from './trail.js';
import { addCollider, addFloor, interactables } from './ground.js';
import { beginArea, endArea, areaGroup, paving, seal, put, block, wall, parapet, pillar, brazier, banner, pile, candles, rnd, prop, Q } from './kit.js';
import { Portal } from './fixtures.js';
import { save } from './save.js';

// The refuge: a ruined stone hall, 26 x 22 units, centred on the origin. North (-z) and west (-x) have
// walls; the two sides facing the camera end in a broken parapet so nothing hides the hero.
const HALF_W = 13, HALF_D = 11;
/** Where resting heroes spend their time: position, facing and what they do there. */
export const REST_SPOTS = [
  { x: 6.6, z: 1.9, yaw: 1.7, clip: 'h_sit' }, { x: 8.2, z: 3.4, yaw: 3.0, clip: 'h_sit' },
  { x: 7.15, z: -6.85, yaw: 1.57, clip: 'h_smith' }, { x: -8.1, z: -6.3, yaw: -2.3, clip: 'h_pray' },
];
export const START = { x: 0.9, z: -5.2 };
const tiers = []; // extra pieces that appear as each station is raised: { station, level, objects, fires }
let portal;

/** Shows what has been built so far. */
export function dressRefuge() { for (const t of tiers) { const on = save.base[t.station] >= t.level; for (const o of t.objects) o.visible = on; for (const f of t.fires) f.on = on; } }
export function updateRefuge(dt) { portal.update(dt); }

function tier(station, level, build) {
  const objects = [], fires = [];
  build((name, x, y, z, s = 1, turn = 0) => { const m = prop(name); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = turn; areaGroup().add(m); objects.push(m); }, (...a) => fires.push(addFire(...a)));
  tiers.push({ station, level, objects, fires });
}

export function buildRefuge(open) {
  beginArea(0, 0, 18);
  addFloor(-HALF_W, HALF_W - 0.3, -HALF_D, HALF_D - 0.3);
  paving(-HALF_W - 0.5, HALF_W + 0.5, -HALF_D - 0.5, HALF_D + 0.5);
  seal(0, 0, 7.6);
  // Bronze border around the seal, studded like a hinge.
  const R = 5.1;
  for (const s of [-1, 1]) {
    put('strip', 0, 0.02, s * R, R * 2 + 0.16, 0.05, 0.16); put('strip', s * R, 0.02, 0, 0.16, 0.05, R * 2 + 0.16);
    for (let i = -3; i <= 3; i++) { put('stud', i * 1.6, 0.05, s * R, 0.34, 0.5, 0.34); put('stud', s * R, 0.05, i * 1.6, 0.34, 0.5, 0.34, Q); }
  }

  const gate = (u, y, w) => Math.abs(u) < 1.55 + w * 0.3 && y < 3.0;
  const breach = (u, y, w) => Math.abs(u - 6.2) < 0.7 + w * 0.3 + y * 0.18 && y > 1.5;
  wall(HALF_W * 2, (u, y, w, h, d, out, shade) => block(u, y, -HALF_D - 0.45 + out, w, h, d, 0, 0, 0, shade), gate);
  wall(HALF_D * 2, (u, y, w, h, d, out, shade) => block(-HALF_W - 0.45 + out, y, u, w, h, d, Q, 0, 0, shade), breach);
  // Gate: stone jambs, an arch of wedge blocks, and the way down to the crypt.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) block(s * 1.95, 0.36 + i * 0.7, -HALF_D - 0.2, 0.75, 0.68, 1.2, 0, 0, 0, 1.15);
  for (let i = 0; i <= 6; i++) { const a = (i / 6 - 0.5) * 2.5; block(Math.sin(a) * 2.0, 2.35 + Math.cos(a) * 1.35, -HALF_D - 0.2, 0.86, 0.62, 1.25, 0, 0, -a * 0.8, 1.2); }
  portal = new Portal(0, -HALF_D - 0.35, 0, 0x3f9dff, 'soul', 1.05); portal.show(true);
  interactables.push({ x: 0, z: -9.6, range: 2.6, label: 'Descend into the crypt', use: () => open('descend') });

  for (const x of [-12.3, -7.6, -3.7, 3.7, 7.6, 12.3]) pillar(x, -HALF_D + 0.25, 3.3);
  for (const z of [-5.6, -0.8, 3.6, 9.9]) pillar(-HALF_W + 0.25, z, 3.3);
  pillar(8.6, 5.6, 0.75); pillar(-6.9, 6.8, 1.0);
  put('shaft', -5.0, 0.46, 8.2, 1, 1.5, 1, 2.2, Q); addCollider(-5.0, 8.2, 0.85, 0.7);

  // Parapet: low blocks with gaps along the two open edges.
  
  parapet(-HALF_W, HALF_W, (u, w, h) => block(u, h / 2 - 0.05, HALF_D + 0.15, w, h, 0.7, rnd(-0.04, 0.04), 0, 0, rnd(0.8, 1.1)));
  parapet(-HALF_D, HALF_D, (u, w, h) => block(HALF_W + 0.15, h / 2 - 0.05, u, w, h, 0.7, Q + rnd(-0.04, 0.04), 0, 0, rnd(0.8, 1.1)));

  // Tombs against the west wall.
  for (const z of [-3.2, 6.6]) {
    block(-11.35, 0.18, z, 2.5, 0.36, 1.5); block(-11.35, 0.62, z, 2.2, 0.6, 1.2); block(-11.3, 1.02, z + 0.08, 2.4, 0.22, 1.38, 0.05);
    put('strip', -11.35, 0.88, z, 2.26, 0.06, 1.26); addCollider(-11.35, z, 1.25, 0.75);
    for (const [dx, h] of [[-0.6, 0.3], [-0.42, 0.18], [0.5, 0.24]]) { put('candle', -11.3 + dx, 1.13 + h / 2, z + dx * 0.5, 1, h, 1); addFire(-11.3 + dx, 1.16 + h, z + dx * 0.5, { size: 0.2 }); }
  }
  for (const [x, z, s] of [[-9.4, -10.2, 1.3], [-9.9, -9.7, 1], [5.6, -10.2, 1.2], [11, -9.4, 1], [11.9, 9.6, 1.2]]) { put('urn', x, 0, z, s, s, s, rnd(0, 6)); addCollider(x, z, 0.26 * s, 0.26 * s); }
  pile(-11.9, 8.6, 14, 1.1); pile(9.2, 6.1, 16, 1.4); pile(-6.2, 7.5, 18, 1.5); pile(12, -10.2, 12, 1.2); pile(-3, 10.2, 10, 1.6);
  banner(-5.65, -HALF_D + 0.16, 0); banner(5.65, -HALF_D + 0.16, 0); banner(-HALF_W + 0.16, 1.4, Q);
  brazier(-2.9, -9.2); brazier(2.9, -9.2); brazier(-9.6, 4.6, 0.95);
  placeFissure(3.6, 8.4, 5, 0.6); addFire(3.6, 0.3, 8.4, { size: 0, power: 15, range: 6.5 });

  // Forge: a furnace of piled stone, an anvil and a rack.
  block(9.6, 0.5, -8.4, 2.2, 1.0, 1.5); block(9.6, 1.35, -8.7, 1.7, 0.75, 1.0); block(9.6, 2.1, -8.8, 1.2, 0.8, 0.85); addCollider(9.6, -8.4, 1.1, 0.8);
  addFire(9.6, 1.0, -7.75, { size: 0.9, power: 34 }); put('anvil', 8.1, 0, -6.85, 1, 1, 1, 0.1); addCollider(8.1, -6.85, 0.42, 0.3);
  interactables.push({ x: 8.3, z: -6.6, range: 2.3, label: 'Work the forge', use: () => open('forge') });
  tier('forge', 2, (add) => { add('chest', 11.4, 0, -7.0, 0.9, -1.2); });
  tier('forge', 3, (add, fire) => { add('anvil', 11.0, 0, -5.2, 0.9, 0.8); fire(9.6, 2.5, -8.8, { size: 0.55, power: 16 }); });
  tier('forge', 4, (add) => { add('statue', 11.7, 0, -9.4, 0.85, -0.6); });
  tier('forge', 5, (add, fire) => { fire(8.7, 1.05, -8.1, { size: 0.6, power: 20 }); fire(10.5, 1.05, -8.1, { size: 0.6, power: 0 }); });

  // Vault: the great chest under the west banner.
  block(-11.5, 0.14, 1.1, 2.3, 0.28, 2.6); put('chest', -11.6, 0.28, 1.1, 1.7, 1.7, 1.7, Q); put('lid', -11.98, 0.94, 1.1, 1.7, 1.7, 1.7, Q); addCollider(-11.6, 1.1, 0.75, 0.95);
  interactables.push({ x: -10.4, z: 1.1, range: 2.1, label: 'Open the vault', use: () => open('vault') });
  tier('vault', 2, (add) => add('chest', -11.7, 0, -0.9, 1.1, Q)); tier('vault', 3, (add) => { add('lid', -11.95, 0.42, -0.9, 1.1, Q); add('chest', -11.7, 0, 3.1, 1.1, Q); });
  tier('vault', 4, (add) => add('lid', -11.95, 0.42, 3.1, 1.1, Q)); tier('vault', 5, (add, fire) => { add('statue', -11.9, 0, 4.7, 0.8, Q); fire(-11.0, 0.3, 2.4, { size: 0.2 }); });

  // Soul shrine: skills, flasks and changing hero.
  block(-9.6, 0.16, -7.6, 1.7, 0.32, 1.7, 0.785); block(-9.6, 0.42, -7.6, 1.25, 0.24, 1.25, 0.785); put('strip', -9.6, 0.55, -7.6, 1.0, 0.05, 1.0, 0.785);
  put('bowl', -9.6, 0.56, -7.6, 1, 1, 1); addFire(-9.6, 0.84, -7.6, { size: 1, power: 24, soul: true }); addCollider(-9.6, -7.6, 0.8, 0.8);
  interactables.push({ x: -9.6, z: -7.6, range: 2.5, label: 'Kneel at the soul shrine', use: () => open('shrine') });
  tier('shrine', 2, (add, fire) => { for (const [x, z] of [[-10.8, -8.8], [-8.4, -8.8], [-10.8, -6.4]]) fire(x, 0.2, z, { size: 0.28, soul: true }); });
  tier('shrine', 3, (add) => add('statue', -11.7, 0, -9.7, 0.9, 0.7)); tier('shrine', 4, (add, fire) => { fire(-9.6, 1.5, -7.6, { size: 0.7, power: 0, soul: true }); add('skull', -8.9, 0.32, -7.0, 1.1, 0.9); });
  tier('shrine', 5, (add, fire) => { fire(-11.7, 2.35, -9.4, { size: 0.35, power: 14, soul: true }); });

  // Hearth: a fire, and beds for the ones staying behind.
  for (let i = 0; i < 9; i++) { const a = i * 0.698; put('rubble', 8.2 + Math.sin(a) * 0.62, 0.1, 1.6 + Math.cos(a) * 0.62, 0.34, 0.34, 0.34, a); }
  addFire(8.2, 0.16, 1.6, { size: 1.0, power: 32 }); addCollider(8.2, 1.6, 0.6, 0.6); put('bed', 11.2, 0, -1.6, 1, 1, 1, Q); addCollider(11.2, -1.6, 0.95, 0.5);
  interactables.push({ x: 9.6, z: 0.2, range: 1.7, label: 'Tend the hearth', use: () => open('hearth') });
  tier('hearth', 2, (add) => add('bed', 11.2, 0, 0.6, 1, Q)); tier('hearth', 3, (add) => add('bed', 11.2, 0, 2.8, 1, Q));
  tier('hearth', 4, (add, fire) => { fire(8.2, 0.5, 1.6, { size: 0.9, power: 14 }); add('chest', 12, 0, 4.2, 0.8, -Q); }); tier('hearth', 5, (add) => add('statue', 12, 0, -3.4, 0.8, -Q));
  endArea();
  dressRefuge();
}
