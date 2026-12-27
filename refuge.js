
import { addFire } from './effects.js';
import { addCollider, addFloor, interactables } from './ground.js';
import { beginArea, endArea, areaGroup, paving, put, block, wall, parapet, pillar, brazier, banner, pile, candles, rnd, prop, Q, subArea, backTo, materials } from './kit.js';
import { Portal } from './fixtures.js';
import { save } from './save.js';
import { furnish, HEARTH } from './hideout.js';

// The refuge: a ruined stone hall, 26 x 22 units, centred on the origin. North (-z) and west (-x) have
// walls; the two sides facing the camera end in a broken parapet so nothing hides the hero.
const HALF_W = 13, HALF_D = 11;
/** Where resting heroes spend their time: position, facing and what they do there. */
const toFire = (x, z, clip) => ({ x, z, yaw: Math.atan2(HEARTH.x - x, HEARTH.z - z), clip });
export const REST_SPOTS = [
  toFire(HEARTH.x - 1.75, HEARTH.z + 0.5, 'h_sit'), toFire(HEARTH.x + 0.5, HEARTH.z + 1.9, 'h_sit'),
  { x: 7.15, z: -6.85, yaw: 1.57, clip: 'h_smith' }, { x: -8.1, z: -6.3, yaw: -2.3, clip: 'h_pray' },
];
export const START = { x: 0.9, z: -5.2 };
const tiers = []; // extra pieces that appear as each station is raised: { station, level, objects, fires }
let portal;

/** Shows what has been built so far. */
export function dressRefuge() { for (const t of tiers) { const on = save.base[t.station] >= t.level; for (const o of t.objects) o.visible = on; for (const f of t.fires) f.on = on; } }
export function updateRefuge(dt) { portal.update(dt); }

function tier(station, level, build, extra) {
  const objects = [], fires = [];
  if (extra) { const home = areaGroup(), layer = subArea(); extra(); endArea(); objects.push(layer); backTo(home); }
  if (build) build((name, x, y, z, s = 1, turn = 0) => { const m = prop(name); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = turn; areaGroup().add(m); objects.push(m); }, (...a) => fires.push(addFire(...a)));
  tiers.push({ station, level, objects, fires });
}

export function buildRefuge(open) {
  beginArea(0, 0, 18);
  addFloor(-HALF_W, HALF_W - 0.3, -HALF_D, HALF_D - 0.3);
  paving(-HALF_W - 0.5, HALF_W + 0.5, -HALF_D - 0.5, HALF_D + 0.5, 0, materials.flags);
  const gate = (u, y, w) => Math.abs(u) < 1.55 + w * 0.3 && y < 3.0;
  wall(HALF_W * 2, (u, y, w, h, d, out, shade) => block(u, y, -HALF_D - 0.45 + out, w, h, d, 0, 0, 0, shade), gate);
  wall(HALF_D * 2, (u, y, w, h, d, out, shade) => block(-HALF_W - 0.45 + out, y, u, w, h, d, Q, 0, 0, shade), () => false);
  // Gate: stone jambs, an arch of wedge blocks, and the way down to the crypt.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) block(s * 1.95, 0.36 + i * 0.7, -HALF_D - 0.2, 0.75, 0.68, 1.2, 0, 0, 0, 1.15);
  for (let i = 0; i <= 6; i++) { const a = (i / 6 - 0.5) * 2.5; block(Math.sin(a) * 2.0, 2.35 + Math.cos(a) * 1.35, -HALF_D - 0.2, 0.86, 0.62, 1.25, 0, 0, -a * 0.8, 1.2); }
  portal = new Portal(0, -HALF_D - 0.35, 0, 0x3f9dff, 'soul', 1.05); portal.show(true);
  interactables.push({ x: 0, z: -9.6, range: 2.6, label: 'Descend into the crypt', use: () => open('descend') });

  for (const x of [-12.3, -7.6, -3.7, 3.7, 7.6, 12.3]) pillar(x, -HALF_D + 0.25, 3.3);
  for (const z of [-5.6, -0.8, 3.6, 9.9]) pillar(-HALF_W + 0.25, z, 3.3);

  // Parapet: low blocks with gaps along the two open edges.
  
  parapet(-HALF_W, HALF_W, (u, w, h) => block(u, h / 2 - 0.05, HALF_D + 0.15, w, h, 0.7, rnd(-0.04, 0.04), 0, 0, rnd(0.8, 1.1)));
  parapet(-HALF_D, HALF_D, (u, w, h) => block(HALF_W + 0.15, h / 2 - 0.05, u, w, h, 0.7, Q + rnd(-0.04, 0.04), 0, 0, rnd(0.8, 1.1)));

  for (const [x, z, s] of [[-9.4, -10.2, 1.3], [-9.9, -9.7, 1], [11.9, -9.6, 1]]) { put('urn', x, 0, z, s, s, s, rnd(0, 6)); addCollider(x, z, 0.26 * s, 0.26 * s); }
  banner(-5.65, -HALF_D + 0.16, 0); banner(9.95, -HALF_D + 0.16, 0); banner(-HALF_W + 0.16, 1.4, Q);
  brazier(-2.9, -9.2); brazier(2.9, -9.2);

  // Forge: a furnace of piled stone, an anvil and a rack.
  block(9.6, 0.5, -8.4, 2.2, 1.0, 1.5); block(9.6, 1.35, -8.7, 1.7, 0.75, 1.0); block(9.6, 2.1, -8.8, 1.2, 0.8, 0.85); addCollider(9.6, -8.4, 1.1, 0.8);
  addFire(9.6, 1.0, -7.75, { size: 0.9, power: 34 }); put('anvil', 8.1, 0, -6.85, 1, 1, 1, 0.1); addCollider(8.1, -6.85, 0.42, 0.3);
  interactables.push({ x: 8.3, z: -6.6, range: 2.3, label: 'Work the forge', use: () => open('forge') });
  tier('forge', 2, (add) => { add('rack', 11.7, 0, -6.2, 1, -1.3); });
  tier('forge', 3, (add, fire) => { add('barrel', 11.6, 0, -4.4); add('crate', 10.6, 0, -4.0, 0.9, 0.4); fire(9.6, 2.5, -8.8, { size: 0.55, power: 16 }); });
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

  furnish(tier);
  interactables.push({ x: HEARTH.x + 1.2, z: HEARTH.z - 1.2, range: 1.6, label: 'Tend the hearth', use: () => open('hearth') });
  endArea();
  dressRefuge();
}
