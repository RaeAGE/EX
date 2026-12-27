import * as THREE from 'three';
import { addFire, mote } from './effects.js';
import { addCollider, addFloor, addRoundFloor, addGap } from './ground.js';
import { beginArea, endArea, areaGroup, paving, roundPaving, seal, put, block, wall, parapet, pillar, brazier, banner, pile, candles, rnd, textures, Q } from './kit.js';
import { Gate, Portal } from './fixtures.js';

// The crypt: five areas that climb away from the camera (north, west, north...), joined by short passages.
// Each area: centre, half sizes, where its chest and portal stand, and the gates that seal it.
export const AREAS = [
  { name: 'The Broken Gate', x: 0, z: -100, hw: 10, hd: 8, chest: [3.2, -1.5], start: [2.5, 5.2], portal: [-4.2, -4.9], altar: [0.6, -1.2] },
  { name: 'The Ossuary', x: 0, z: -124, hw: 11, hd: 10, chest: [3.5, 1], portal: [7.4, -6.6], start: [0, 8], altar: [1.4, 5] },
  { name: 'The Drowned Chapel', x: -28, z: -126, hw: 11, hd: 11, chest: [2.5, 2], portal: [7.6, -7.4], start: [8.8, 0], altar: [-1, 0] },
  { name: 'The Ember Span', x: -28, z: -160, hw: 9, hd: 16.5, chest: [2, 0], portal: [6.2, -12.4], start: [0, 14.4], altar: [-1.4, 0.4] },
  { name: 'The Colossus Throne', x: -28, z: -197, hw: 14, hd: 14, r: 14, chest: [2.5, 3], portal: [-3.6, 2.2], start: [0, 11.8], altar: [0, -1] },
];
const PASSAGE = 2, movers = [];
let time = 0, water = null, lavaTime = null;

/** Which area holds this point, or -1 when in a passage. */
export function areaAt(x, z, margin = 0) {
  for (let i = 0; i < AREAS.length; i++) {
    const a = AREAS[i], dx = Math.abs(x - a.x), dz = Math.abs(z - a.z);
    if (a.r ? Math.hypot(dx, dz) < a.r - margin : dx < a.hw - margin && dz < a.hd - margin) return i;
  }
  return -1;
}

/** Walls on the far sides, parapets on the near sides, with a doorway where a passage meets them. */
function shell(a, doors, { height = 6 } = {}) {
  const N = a.z - a.hd, S = a.z + a.hd, W = a.x - a.hw, E = a.x + a.hw;
  // Beside a doorway the wall is ruined down to waist height, so it never hides whoever walks through.
  const door = (side, rel, span) => { const d = doors[side]; return d !== undefined && Math.abs(rel - d) < PASSAGE + 0.3 + span * 0.35; };
  const low = (side, rel, y) => { const d = doors[side]; return d !== undefined && y > 1.3 && rel - d > 0 && rel - d < 7.5; };
  const top = height * 0.72;
  wall(a.hw * 2, (u, y, w, h, d, out, shade) => block(a.x + u, y, N - 0.45 + out, w, h, d, 0, 0, 0, shade), (u, y, w) => door('n', u, w) || low('n', u, y) || y > top);
  wall(a.hd * 2, (u, y, w, h, d, out, shade) => block(W - 0.45 + out, y, a.z + u, w, h, d, Q, 0, 0, shade), (u, y, w) => door('w', u, w) || low('w', u, y) || y > top);
  parapet(a.x - a.hw, a.x + a.hw, (u, w, h) => block(u, h / 2 - 0.05, S + 0.15, w, h, 0.7, rnd(-0.04, 0.04), 0, 0, rnd(0.8, 1.1)), (u, w) => door('s', u - a.x, w));
  parapet(a.z - a.hd, a.z + a.hd, (u, w, h) => block(E + 0.15, h / 2 - 0.05, u, w, h, 0.7, Q + rnd(-0.04, 0.04), 0, 0, rnd(0.8, 1.1)), (u, w) => door('e', u - a.z, w));
}
/** A short corridor. Overlaps the rooms at both ends so feet cross smoothly. */
function passage(x0, x1, z0, z1, northward) {
  const lap = 1.4;
  if (northward) {
    addFloor(x0, x1, z0 - lap, z1 + lap); paving(x0 - 0.6, x1 + 0.6, z0, z1);
    for (let z = z0 + 0.6; z < z1; z += 1.15) { block(x0 - 0.45, 0.5, z, 0.85, 1 + rnd(0, 1.1), 1.1, rnd(-0.04, 0.04)); block(x1 + 0.35, 0.16, z, 0.6, 0.32 + rnd(0, 0.2), 1.1, rnd(-0.05, 0.05)); }
  } else {
    addFloor(x0 - lap, x1 + lap, z0, z1); paving(x0, x1, z0 - 0.6, z1 + 0.6);
    for (let x = x0 + 0.6; x < x1; x += 1.15) { block(x, 0.5, z0 - 0.45, 1.1, 1 + rnd(0, 1.1), 0.85, rnd(-0.04, 0.04)); block(x, 0.16, z1 + 0.35, 1.1, 0.32 + rnd(0, 0.2), 0.6, rnd(-0.05, 0.05)); }
  }
}
/** Two squat posts with fire on top, framing a doorway. */
function posts(x, z, alongX, soul = false) {
  for (const s of [-1, 1]) {
    const px = x + (alongX ? s * 2.5 : 0), pz = z + (alongX ? 0 : s * 2.5);
    block(px, 0.55, pz, 0.95, 1.1, 0.95); block(px, 1.2, pz, 1.15, 0.24, 1.15); put('bowl', px, 1.3, pz, 0.8, 0.8, 0.8); addCollider(px, pz, 0.5, 0.5);
    addFire(px, 1.55, pz, { size: 0.75, power: s > 0 ? 26 : 14, soul });
  }
}
function urns(list) { for (const [x, z, s] of list) { put('urn', x, 0, z, s, s, s, rnd(0, 6)); addCollider(x, z, 0.24 * s, 0.24 * s); } }
/** Skulls heaped into a pyramid. */
function skulls(x, z, rows, turn = 0) {
  for (let y = 0; y < rows; y++) for (let i = 0; i < rows - y; i++) for (let k = 0; k < Math.min(2, rows - y); k++) {
    const u = (i - (rows - y - 1) / 2) * 0.25, v = (k - 0.5) * 0.2;
    put('skull', x + u * Math.cos(turn) + v * Math.sin(turn), y * 0.2, z - u * Math.sin(turn) + v * Math.cos(turn), 1, 1, 1, turn + rnd(-0.3, 0.3), 0, 0, rnd(0.7, 1.1));
  }
  addCollider(x, z, rows * 0.13, rows * 0.13);
}
function statue(x, z, turn, s = 1) { put('statue', x, 0, z, s, s, s, turn); addCollider(x, z, 0.5 * s, 0.5 * s); }

function brokenGate(a) {
  beginArea(a.x, a.z, 14); addFloor(a.x - a.hw, a.x + a.hw - 0.2, a.z - a.hd, a.z + a.hd - 0.2);
  paving(a.x - a.hw - 0.5, a.x + a.hw + 0.5, a.z - a.hd, a.z + a.hd + 0.5); shell(a, { n: 0 });
  for (const x of [-9.6, -5.2, 5.2]) pillar(a.x + x, a.z - 7.7, x > 0 ? 1.1 : 3.3);
  for (const z of [-3, 2, 7]) pillar(a.x - 9.7, a.z + z, 3.3);
  pillar(a.x - 4.6, a.z - 1.2, 0.8); pillar(a.x + 5.4, a.z + 1.6, 1.4);
  put('shaft', a.x - 3.0, 0.46, a.z + 0.6, 1, 2.0, 1, 0.9, Q); addCollider(a.x - 3.0, a.z + 0.6, 0.95, 0.7);
  statue(a.x - 7.6, a.z - 5.8, 0.8, 1.1); banner(a.x - 7.4, a.z - 7.84, 0); banner(a.x - 9.84, a.z + 4.5, Q);
  brazier(a.x - 7.4, a.z + 4.6); brazier(a.x + 7.6, a.z - 5.2, 0.95); posts(a.x, a.z - a.hd - 0.1, true);
  pile(a.x - 4.2, a.z - 0.6, 18, 1.4); pile(a.x + 5.8, a.z + 2.2, 14, 1.3); pile(a.x + 8.2, a.z + 6, 12, 1.4); pile(a.x - 1.5, a.z - 6.8, 9, 1);
  put('bones', a.x + 1.8, 0, a.z - 3.4, 1.3, 1.3, 1.3); put('bones', a.x - 6.4, 0, a.z + 1.4, 1.2, 1.2, 1.2, 2); skulls(a.x + 8.6, a.z - 1.2, 3, 0.8);
  Portal.ring(a.x + a.portal[0], a.z + a.portal[1], 0.785);
  urns([[a.x - 8.8, a.z + 0.4, 1.2], [a.x - 8.2, a.z - 0.4, 0.9], [a.x + 9, a.z - 6.8, 1.3]]);
  passage(a.x - PASSAGE, a.x + PASSAGE, -114, -108, true);
  a.gates = [null, new Gate(a.x, a.z - a.hd - 0.1, true)]; endArea();
}

function ossuary(a) {
  beginArea(a.x, a.z, 15); addFloor(a.x - a.hw, a.x + a.hw - 0.2, a.z - a.hd, a.z + a.hd);
  paving(a.x - a.hw, a.x + a.hw + 0.5, a.z - a.hd - 0.5, a.z + a.hd); shell(a, { s: 0, w: -2 });
  // The ribs of something that was buried here first.
  const gx = a.x - 0.6, gz = a.z - 2.6, turn = 0.62; put('giant', gx, -0.25, gz, 1.12, 1.12, 1.12, turn);
  for (let i = 1; i < 8; i += 2) { const z = (-3.2 + 0.8 * i) * 1.12, w = (0.7 + 1.55 * Math.sin((i + 0.7) / 9.2 * 3.14)) * 1.12 * 0.45; for (const s of [-1, 1]) addCollider(gx + s * w * Math.cos(turn) + z * Math.sin(turn), gz - s * w * Math.sin(turn) + z * Math.cos(turn), 0.16, 0.16); }
  for (const x of [-9, -4.6, 0, 4.6]) { put('skull', a.x + x, 2.2, a.z - 9.9, 2.4, 2.4, 2.4, 0); skulls(a.x + x + 1.6, a.z - 9.0, x === 0 ? 5 : 4, rnd(-0.1, 0.1)); }
  for (const z of [2.8, 6.6]) { skulls(a.x - 10.1, a.z + z, 5, Q); put('skull', a.x - 10.9, 2.3, a.z + z, 2.4, 2.4, 2.4, Q); }
  for (const [x, z] of [[6.6, 3.4], [-6.6, 5.6], [-7.2, -6.6]]) pillar(a.x + x, a.z + z, z < 0 ? 3.3 : 1.2);
  for (const [x, z, s] of [[3.8, 6.4, 1.4], [-3.2, 3.8, 1.2], [8.8, -2, 1.4], [-8, 0.6, 1.2], [5.2, -4.4, 1.3]]) put('bones', a.x + x, 0, a.z + z, s, s, s, rnd(0, 6));
  pile(a.x + 9, a.z + 7, 14, 1.5); pile(a.x - 5.8, a.z + 6.2, 10, 1.2); candles(a.x + 2.4, 0, a.z - 8.2, 5); candles(a.x - 9.2, 0, a.z + 4.7, 5);
  brazier(a.x + 8.4, a.z + 0.8, 0.95); brazier(a.x - 4.4, a.z - 8.4, 0.95); addFire(gx, 0.2, gz, { size: 0, power: 20, soul: 'grave', range: 6 }); posts(a.x - a.hw - 0.1, a.z - 2, false);
  Portal.ring(a.x + a.portal[0], a.z + a.portal[1], 0.785);
  passage(-17, -11, a.z - 4, a.z, false);
  a.gates = [new Gate(a.x, a.z + a.hd, true), new Gate(a.x - a.hw - 0.1, a.z - 2, false)]; endArea();
}

function chapel(a) {
  beginArea(a.x, a.z, 16); addFloor(a.x - a.hw, a.x + a.hw, a.z - a.hd, a.z + a.hd - 0.2);
  paving(a.x - a.hw - 0.5, a.x + a.hw, a.z - a.hd, a.z + a.hd + 0.5); shell(a, { n: 0, e: 0 });
  // Ankle-deep black water, with light coming down through the broken roof.
  water = new THREE.MeshStandardMaterial({ color: 0x0b2c3c, roughness: 0.16, metalness: 0, transparent: true, opacity: 0.6, normalMap: textures.rock_normal.clone(), normalScale: new THREE.Vector2(0.13, 0.13) });
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(a.hw * 2 - 1.2, a.hd * 2 - 1.2).rotateX(-Q), water); water.normalMap.repeat.set(5, 5); pool.position.set(a.x, 0.045, a.z); pool.receiveShadow = true; areaGroup().add(pool);
  const shaft = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 u; void main(){ float e = sin(u.x * 3.1416); gl_FragColor = vec4(vec3(0.24, 0.45, 0.8) * e * e * smoothstep(0.0, 0.25, u.y) * smoothstep(1.0, 0.5, u.y) * (0.75 + 0.25 * sin(u.x * 40.0)) * 0.34, 1.0); }' });
  for (const [x, z, w] of [[-5, -3.5, 2.6], [1.5, 1.5, 2], [5.4, -4.5, 2.4]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 9), shaft); m.position.set(a.x + x, 4.2, a.z + z); m.rotation.set(0, Math.PI / 4, 0.3); m.renderOrder = 4; areaGroup().add(m); }
  for (const x of [-9.4, -4.4]) pillar(a.x + x, a.z - 10.7, 3.3); for (const z of [-6.5, -1.5, 3.5, 9]) pillar(a.x - 10.7, a.z + z, 3.3);
  statue(a.x - 7.2, a.z - 8.8, 0.35, 1.45); block(a.x - 7.2, 0.2, a.z - 6.6, 3.4, 0.4, 1.3); block(a.x - 7.2, 0.62, a.z - 6.7, 2.6, 0.5, 0.9); addCollider(a.x - 7.2, a.z - 6.65, 1.6, 0.65); candles(a.x - 7.8, 0.87, a.z - 6.7, 4); candles(a.x - 6.6, 0.87, a.z - 6.7, 4);
  // Pews, knocked about by the flood.
  for (const [x, z, t] of [[-6.4, -2.4, 0.05], [-6.2, 1.2, -0.12], [-6.6, 5, 0.2], [4.6, 5.6, 0.5], [3.6, -4.6, -0.3]]) { block(a.x + x, 0.3, a.z + z, 2.7, 0.16, 0.55, t); block(a.x + x + Math.sin(t) * -0.3, 0.55, a.z + z - 0.3, 2.7, 0.7, 0.14, t); for (const s of [-1, 1]) block(a.x + x + s * 1.15 * Math.cos(t), 0.2, a.z + z - s * 1.15 * Math.sin(t), 0.2, 0.5, 0.6, t); addCollider(a.x + x, a.z + z, 1.3, 0.34); }
  statue(a.x + 9.4, a.z + 7.6, -0.8, 0.95); statue(a.x - 1.2, a.z + 9.2, 2.6, 0.95);
  brazier(a.x - 3.4, a.z - 5.6, 0.95, true); brazier(a.x + 3.8, a.z - 8.6, 0.95, true); brazier(a.x + 8.4, a.z + 3.2, 0.9, true); addFire(a.x - 7.2, 1.2, a.z - 6.2, { size: 0, power: 22, range: 7 }); posts(a.x, a.z - a.hd - 0.1, true, true);
  banner(a.x - 10.84, a.z + 1, Q); banner(a.x - 10.84, a.z - 4, Q); pile(a.x + 8.8, a.z - 3.6, 14, 1.4); pile(a.x + 1, a.z - 9.6, 9, 1); pile(a.x - 9, a.z + 7, 12, 1.2);
  Portal.ring(a.x + a.portal[0], a.z + a.portal[1], 0.785);
  passage(a.x - PASSAGE, a.x + PASSAGE, -143, -137, true);
  a.gates = [new Gate(a.x + a.hw, a.z, false), new Gate(a.x, a.z - a.hd - 0.1, true)]; endArea();
}

/** Rock faces under the edges you can see over. */
function cliff(x0, x1, z0, z1) {
  for (let y = 0; y < 3; y++) {
    for (let x = x0; x < x1;) { const w = Math.min(rnd(1, 2), x1 - x + 0.3); block(x + w / 2, -0.75 - y * 1.4, z1 + 0.05 - y * 0.12 + rnd(-0.1, 0.1), w, 1.42, 0.9, 0, 0, 0, 0.95 - y * 0.2); x += w; }
    for (let z = z0; z < z1;) { const w = Math.min(rnd(1, 2), z1 - z + 0.3); block(x1 + 0.05 - y * 0.12 + rnd(-0.1, 0.1), -0.75 - y * 1.4, z + w / 2, w, 1.42, 0.9, Q, 0, 0, 0.95 - y * 0.2); z += w; }
  }
}
function emberSpan(a) {
  beginArea(a.x, a.z, 20);
  const X = a.x, ground = [[X - 9, X + 9, -151, -143], [X - 7.5, X + 7.5, -167, -155.5], [X - 9, X + 9, -176.5, -171]];
  for (const [x0, x1, z0, z1] of ground) { addFloor(x0, x1, z0, z1); paving(x0 - 0.3, x1 + 0.3, z0 - 0.3, z1 + 0.3); cliff(x0, x1, z0, z1); }
  for (const [z0, z1] of [[-155.5, -151], [-171, -167]]) {
    addGap(X - 12, X + 12, z0, z1, [X - 3.6, X + 3.6]);
    for (const s of [-3.6, 3.6]) { addFloor(X + s - 1.6, X + s + 1.6, z0 - 1.4, z1 + 1.4); paving(X + s - 1.75, X + s + 1.75, z0, z1, 0.004); cliff(X + s - 1.75, X + s + 1.75, z0, z1);
      for (let z = z0 + 0.5; z < z1; z += 1.1) for (const k of [-1.65, 1.65]) block(X + s + k, 0.13, z, 0.36, 0.26 + rnd(0, 0.16), 0.95, rnd(-0.08, 0.08)); }
  }
  // The river of fire below.
  lavaTime = { value: 0 };
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(60, 62).rotateX(-Q), new THREE.ShaderMaterial({ uniforms: { t: lavaTime }, vertexShader: 'varying vec2 w; void main(){ w = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 w; uniform float t;
      float h(vec2 s){ return fract(sin(dot(s, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 s){ vec2 i = floor(s), f = fract(s); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 p = w * 0.34 + vec2(t * 0.05, t * 0.02); float a = n(p + n(p * 1.7 + t * 0.06) * 1.6), b = n(p * 2.6 - t * 0.04);
        float seam = 1.0 - smoothstep(0.0, 0.15, abs(a - 0.5) - b * 0.06); vec3 c = mix(vec3(0.035, 0.008, 0.006), vec3(0.75, 0.11, 0.01), seam) + vec3(0.6, 0.26, 0.04) * pow(seam, 6.0);
        c *= smoothstep(30.0, 15.0, length(w)); gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>
      }`.replace('#include', '\n#include').replace('fragment>', 'fragment>\n') }));
  lava.position.set(X, -5.2, a.z); areaGroup().add(lava);
  for (const [x, z] of [[-11, -153], [0, -153], [11, -162], [0, -169], [-11, -168]]) addFire(X + x, -2.6, z, { size: 0, power: 60, range: 11 });
  for (const [x, z, s, t] of [[-8, -149.6, 1.1, 0], [8, -150, 1.2, 2], [-6.7, -156.6, 0.9, 1], [6.8, -165.8, 1.1, 4], [-8.2, -172, 1.2, 3], [8.2, -171.8, 1, 5]]) { put('spike', X + x, -0.1, z, s, s, s, t); addCollider(X + x, z, 0.36 * s, 0.36 * s); }
  // North wall of the far ledge, and the low ends of the near one.
  wall(18, (u, y, w, h, d, out, shade) => block(X + u, y, -176.95 + out, w, h, d, 0, 0, 0, shade), (u, y, w) => Math.abs(u) < PASSAGE + 0.3 + w * 0.35 || (y > 1.3 && u > 0) || y > 3.6);
  parapet(X - 9, X + 9, (u, w, h) => block(u, h / 2 - 0.05, -142.85, w, h, 0.7), (u, w) => Math.abs(u - X) < PASSAGE + 0.3 + w * 0.35);
  statue(X - 7, -174.6, 0.5, 1.2); statue(X + 7.4, -146, -0.9, 1); pillar(X - 4.6, -161.2, 0.9); pillar(X + 4.4, -159.4, 0.6);
  brazier(X - 6.4, -146.2, 0.9); brazier(X + 6.2, -157.2, 0.9); brazier(X - 5.6, -165.4, 0.9); posts(X, -176.6, true, 'grave'); pile(X - 4, -160.6, 10, 1.1); pile(X + 5, -164, 8, 1); put('bones', X + 1.5, 0, -157.4, 1.3, 1.3, 1.3);
  Portal.ring(X + a.portal[0], a.z + a.portal[1], 0.785);
  passage(X - PASSAGE, X + PASSAGE, -183.6, -176.5, true);
  a.gates = [new Gate(X, -143, true), new Gate(X, -176.7, true)]; endArea();
}

function throne(a) {
  beginArea(a.x, a.z, 20); addRoundFloor(a.x, a.z, a.r - 0.3); roundPaving(a.x, a.z, a.r + 0.4); seal(a.x, a.z, 13);
  // Six pillars: cover from the Colossus, and something hard for him to run into.
  for (let i = 0; i < 6; i++) { const t = i * 1.0472 + 0.52, x = a.x + Math.sin(t) * 8.6, z = a.z + Math.cos(t) * 8.6; pillar(x, z, Math.cos(t) < 0.3 && Math.sin(t) < 0.6 ? 3.1 : 1.3); }
  for (let k = 0; k < 72; k++) { // a ring of masonry: tall behind, broken low in front
    const t = k / 72 * 6.2832, sin = Math.sin(t), cos = Math.cos(t), back = -cos * 0.72 - sin * 0.7, r = a.r + 0.55;
    if (cos > 0 && Math.abs(sin * r) < PASSAGE + 0.5) continue;
    const rows = back > 0.15 ? 4 : 1;
    for (let y = 0; y < rows; y++) if (rows === 1 ? rnd() < 0.85 : y < 3 || rnd() < 0.55) block(a.x + sin * r + rnd(-0.05, 0.05), rows === 1 ? 0.18 : 0.4 + y * 0.84, a.z + cos * r, 1.28, rows === 1 ? 0.5 : 0.82, 0.95, t, 0, 0, rnd(0.7, 1.05));
  }
  for (const t of [3.14, 3.7, 4.28]) statue(a.x + Math.sin(t) * 12.4, a.z + Math.cos(t) * 12.4, t - Math.PI, 1.5);
  for (const t of [2.75, 3.42, 4.0, 4.65]) { const x = a.x + Math.sin(t) * 12.6, z = a.z + Math.cos(t) * 12.6; put('bowl', x, 0.9, z, 1.2, 1.2, 1.2); block(x, 0.45, z, 0.7, 0.9, 0.7, t); addCollider(x, z, 0.45, 0.45); addFire(x, 1.25, z, { size: 1.15, power: 34, soul: 'grave', range: 12 }); }
  for (const t of [0.75, 1.6, 5.5]) { const x = a.x + Math.sin(t) * 12.2, z = a.z + Math.cos(t) * 12.2; brazier(x, z, 0.9); }
  for (let i = 0; i < 9; i++) { const t = 2.4 + i * 0.32; skulls(a.x + Math.sin(t) * 13.2, a.z + Math.cos(t) * 13.2, 3, t + Math.PI); }
  for (let i = 0; i < 10; i++) { const t = rnd(0, 6.28), r = rnd(5, 12); put('bones', a.x + Math.sin(t) * r, 0, a.z + Math.cos(t) * r, 1.2, 1.2, 1.2, t); }
  a.gates = [new Gate(a.x, a.z + a.r - 0.3, true), null]; endArea();
}

export function buildCrypt() {
  brokenGate(AREAS[0]); ossuary(AREAS[1]); chapel(AREAS[2]); emberSpan(AREAS[3]); throne(AREAS[4]);
  for (const a of AREAS) for (const g of a.gates) if (g) movers.push(g);
}
export function updateCrypt(dt, x, z) {
  time += dt; for (const g of movers) g.update(dt);
  if (water) { water.normalMap.offset.set(time * 0.012, time * 0.02); }
  if (lavaTime) { lavaTime.value = time; if (z < -140 && z > -180 && Math.random() < dt * 14) mote(x + (Math.random() - 0.5) * 18, -2.5, z + (Math.random() - 0.5) * 14, 0xff6a1a, 0.08); }
}
export function openAllGates() { for (const a of AREAS) for (const g of a.gates) if (g) g.set(false, true); }
