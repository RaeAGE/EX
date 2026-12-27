import { AREAS } from './crypt.js';
import { colliders, addCollider } from './ground.js';
import { beginArea, endArea, subArea, backTo, areaGroup, put, block, pillar, pile, candles, rnd } from './kit.js';

// Each stage has three sets of ruins, and every visit uses a different one, so cover and lanes keep changing.
const sets = []; // per stage: [{ group, boxes }]
const last = [];
/** A broken waist-high wall, `length` long. */
function ruin(x, z, length, along) {
  const n = Math.round(length / 0.85);
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * length - length / 2, h = i === 0 || i === n - 1 ? 0.45 : rnd(0.6, 1.05); block(x + (along ? u : 0), h / 2, z + (along ? 0 : u), along ? length / n * 0.97 : 0.7, h, along ? 0.7 : length / n * 0.97, rnd(-0.05, 0.05), 0, 0, rnd(0.8, 1.1)); }
  pile(x + (along ? length / 2 : 0.6), z + (along ? 0.6 : length / 2), 6, 0.6); addCollider(x, z, along ? length / 2 : 0.38, along ? 0.38 : length / 2);
}
const stump = (x, z) => { pillar(x, z, rnd(0.6, 1.5)); pile(x + 0.7, z + 0.4, 7, 0.7); };
const spike = (x, z, s = 1.1) => { put('spike', x, -0.1, z, s, s, s, rnd(0, 6)); addCollider(x, z, 0.36 * s, 0.36 * s); };
const statue = (x, z, turn, s = 1) => { put('statue', x, 0, z, s, s, s, turn); addCollider(x, z, 0.5 * s, 0.5 * s); };
const tomb = (x, z) => { block(x, 0.32, z, 2.3, 0.64, 1.05); block(x, 0.72, z, 2.5, 0.18, 1.2, 0.08); addCollider(x, z, 1.2, 0.58); candles(x + 0.7, 0.81, z, 3); };

const PLANS = [
  [() => { ruin(-5.6, 2.9, 2.6, true); ruin(8.2, 1.9, 2.6, false); }, () => { stump(-1.4, 3.6); stump(8, -1.6); }, () => { statue(-1.6, 5.4, 2.4, 1); tomb(7.4, 4.4); }],
  [() => { ruin(-5.6, 1.6, 2.6, true); ruin(8.6, -2.4, 2.4, false); }, () => { stump(-3.6, 6.8); stump(8.4, -2.4); statue(3.4, -7.4, 0.3, 1.1); }, () => { tomb(-7.8, 1.8); tomb(8, -2.2); tomb(-3.8, 6.8); }],
  [() => { stump(0.6, 6.8); stump(5.4, -1.6); }, () => { ruin(0.2, 5.6, 2.6, true); ruin(-3.8, 3.4, 1.8, false); }, () => { statue(0.4, 6.6, 2.4, 1.1); tomb(5.8, -2); }],
  [() => { spike(0, -4.2, 1.3); spike(-5.8, 3); spike(-5, 12.6, 1.2); }, () => { ruin(0, -4.2, 2.6, true); ruin(4.6, 11.8, 2.6, true); }, () => { stump(0.2, -4); stump(6, -1); stump(-4.2, 11.8); }],
  [() => { spike(-5.4, 1.4, 1.4); spike(5.6, -2, 1.4); }, () => { ruin(-4.8, 4, 2.6, true); ruin(5, -4.6, 2.6, true); }, () => { stump(-5.2, -3.4); stump(5.2, 5.8); }],
];
export function buildLayouts() {
  AREAS.forEach((a, i) => {
    beginArea(a.x, a.z, 18); const home = areaGroup();
    sets[i] = PLANS[i].map((plan) => {
      const from = colliders.length, group = subArea(); plan(); endArea(); backTo(home); group.position.set(a.x, 0, a.z); group.visible = false;
      const boxes = colliders.slice(from); for (const c of boxes) { c.minX += a.x; c.maxX += a.x; c.minZ += a.z; c.maxZ += a.z; c.on = false; }
      return { group, boxes };
    });
    endArea();
  });
}
/** Puts up one of a stage's sets, never the one used last time. */
export function setLayout(stage) {
  let k = Math.floor(Math.random() * 3); if (k === last[stage]) k = (k + 1) % 3; last[stage] = k;
  sets[stage].forEach((s, i) => { s.group.visible = i === k; for (const c of s.boxes) c.on = i === k; });
  return k;
}
