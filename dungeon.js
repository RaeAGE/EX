import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { scene } from './world.js';
import { addFire } from './effects.js';
import { placeFissure } from './trail.js';

// A ruined stone hall, 26 x 22 units, centred on the origin. North (-z) and west (-x) have
// walls; the two sides facing the camera end in a broken parapet so nothing hides the hero.
const HALF_W = 13, HALF_D = 11, Q = Math.PI / 2;

/** Boxes the hero cannot enter: { minX, maxX, minZ, maxZ } */
export const colliders = [];
/** Things with an Interact prompt: { x, z, range, label, use() } */
export const interactables = [];

let seed = 20;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
const dummy = new THREE.Object3D(), tint = new THREE.Color();
const batches = {};
let materials;

function addCollider(x, z, hx, hz) { colliders.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz }); }

/** Pushes a circle out of every wall and prop. Edits `pos` in place. */
export function resolveCollisions(pos, radius) {
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const nx = Math.max(c.minX, Math.min(pos.x, c.maxX)), nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2), push = (radius - d) / d;
      pos.x += dx * push; pos.z += dz * push;
    } else { // centre is inside the box: leave by the nearest side
      const l = pos.x - c.minX, r = c.maxX - pos.x, n = pos.z - c.minZ, s = c.maxZ - pos.z, m = Math.min(l, r, n, s);
      if (m === l) pos.x = c.minX - radius; else if (m === r) pos.x = c.maxX + radius;
      else if (m === n) pos.z = c.minZ - radius; else pos.z = c.maxZ + radius;
    }
  }
  pos.x = Math.max(-HALF_W + radius, Math.min(HALF_W - 0.3 - radius, pos.x));
  pos.z = Math.max(-HALF_D + radius, Math.min(HALF_D - 0.3 - radius, pos.z));
}

/** Queues one copy of a shape; all copies of a kind are drawn together. */
function put(kind, x, y, z, sx, sy, sz, turn = 0, tiltX = 0, tiltZ = 0, shade = 1) {
  dummy.position.set(x, y, z); dummy.rotation.set(tiltX, turn, tiltZ); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
  (batches[kind] = batches[kind] || []).push([dummy.matrix.clone(), shade]);
}

function shapes() {
  const block = (offset) => { // same block, different patch of rock
    const g = new RoundedBoxGeometry(1, 1, 1, 1, 0.055), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.7 + offset, uv.getY(i) * 0.42 + offset * 1.7);
    return g;
  };
  const lathe = (points, sides) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);
  const rubble = new THREE.IcosahedronGeometry(0.5, 1), p = rubble.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.28 * Math.sin(p.getX(i) * 9 + p.getY(i) * 13) * Math.cos(p.getZ(i) * 11); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k); }
  rubble.computeVertexNormals();
  const stud = new THREE.OctahedronGeometry(0.5); stud.scale(0.7, 0.3, 1.6);
  return {
    block0: [block(0), 'rock'], block1: [block(0.31), 'rock'], block2: [block(0.63), 'rock'],
    shaft: [new THREE.CylinderGeometry(0.44, 0.5, 1, 10), 'rock'], rubble: [rubble, 'rock'],
    strip: [new THREE.BoxGeometry(1, 1, 1), 'bronze'], stud: [stud, 'bronze'], band: [new THREE.CylinderGeometry(0.53, 0.53, 1, 10), 'bronze'],
    bowl: [lathe([[0.02, 0], [0.2, 0.02], [0.4, 0.16], [0.5, 0.36], [0.54, 0.38], [0.52, 0.42], [0.44, 0.36], [0.1, 0.24]], 14), 'bronze'],
    leg: [new THREE.CylinderGeometry(0.03, 0.045, 1, 6), 'bronze'], bar: [new THREE.CylinderGeometry(0.045, 0.045, 1, 6), 'iron'],
    urn: [lathe([[0.001, 0], [0.16, 0], [0.27, 0.18], [0.3, 0.36], [0.22, 0.54], [0.13, 0.6], [0.17, 0.68], [0.12, 0.66]], 12), 'clay'],
    candle: [new THREE.CylinderGeometry(0.045, 0.055, 1, 7), 'wax'],
  };
}

const block = (...a) => put(`block${Math.floor(rnd(0, 3))}`, ...a);

/** Courses of rough blocks along a wall. `gap(u, y)` returns true where there is an opening. */
function wall(length, along, gap) {
  let y = 0;
  [0.85, 0.72, 0.78, 0.66, 0.74, 0.62].forEach((h, row, all) => {
    for (let u = -length / 2 - rnd(0, 0.8); u < length / 2 + 0.4;) {
      const w = rnd(1.0, 2.1), mid = u + w / 2;
      const ruined = row >= all.length - 2 && rnd() < (row === all.length - 1 ? 0.45 : 0.14);
      if (!ruined && !gap(mid, y + h / 2, w)) along(mid, y + h / 2, w - 0.035, h - 0.03, rnd(0.9, 1.05), rnd(-0.07, 0.05), rnd(0.72, 1.1));
      u += w;
    }
    y += h;
  });
}

function brazier(x, z, scale = 1, soul = false) {
  put('bowl', x, 0.78 * scale, z, scale, scale, scale);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; put('leg', x + Math.sin(a) * 0.27 * scale, 0.44 * scale, z + Math.cos(a) * 0.27 * scale, scale, 0.95 * scale, scale, a, -0.28); }
  addCollider(x, z, 0.36 * scale, 0.36 * scale);
  addFire(x, 1.02 * scale, z, { size: 1.05 * scale, power: soul ? 26 : 38, soul });
}

function pillar(x, z, height, solid = true) {
  block(x, 0.2, z, 1.35, 0.4, 1.35); block(x, 0.52, z, 1.12, 0.26, 1.12);
  put('band', x, 0.72, z, 1, 0.1, 1);
  put('shaft', x, 0.65 + height / 2, z, 1, height, 1, rnd(0, 1));
  if (height > 2.5) { put('band', x, height + 0.5, z, 1, 0.14, 1); block(x, height + 0.78, z, 1.25, 0.4, 1.25); }
  else put('rubble', x, 0.65 + height, z, 0.95, 0.5, 0.95, rnd(0, 6), 0.3);
  if (solid) addCollider(x, z, 0.66, 0.66);
}

function banner(x, z, turn) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#6d1a16'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(0,0,0,${rnd(0.05, 0.22)})`; g.fillRect(rnd(0, 256), 0, rnd(6, 34), 512); }
  g.strokeStyle = '#c08a4c'; g.lineWidth = 7; g.strokeRect(16, -10, 224, 600);
  g.fillStyle = '#c08a4c'; // three blades under a broken crown
  for (const k of [-1, 0, 1]) { g.save(); g.translate(128, 330); g.rotate(k * 0.42); g.beginPath(); g.moveTo(-9, 0); g.lineTo(-9, -120); g.lineTo(0, -158); g.lineTo(9, -120); g.lineTo(9, 0); g.fill(); g.fillRect(-24, 0, 48, 9); g.fillRect(-5, 9, 10, 30); g.restore(); }
  g.beginPath(); g.moveTo(74, 148); g.lineTo(66, 92); g.lineTo(96, 122); g.lineTo(112, 74); g.lineTo(130, 118); g.lineTo(160, 96); g.lineTo(182, 148); g.fill();
  const f = g.createLinearGradient(0, 200, 0, 512); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,.6)'); g.fillStyle = f; g.fillRect(0, 0, 256, 512);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 256; i += rnd(12, 30)) { g.beginPath(); g.moveTo(i, 512); g.lineTo(i + rnd(6, 14), 512 - rnd(20, 130)); g.lineTo(i + rnd(16, 30), 512); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.9, 6, 1), new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide }));
  const p = mesh.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 5) * 0.06);
  mesh.geometry.computeVertexNormals();
  mesh.position.set(x, 2.35, z); mesh.rotation.y = turn; mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  put('leg', x, 3.84, z, 1, 1.8, 1, turn, 0, Q);
}

function floorAndSeal(tex) {
  for (const k of ['floor_color', 'floor_normal', 'floor_orm']) { tex[k].wrapS = tex[k].wrapT = THREE.RepeatWrapping; tex[k].repeat.set(26 / 6.4, 22 / 6.4); tex[k].anisotropy = 8; }
  const plane = (w, d, material, y) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Q), material);
    m.position.y = y; m.receiveShadow = true; scene.add(m); return m;
  };
  plane(HALF_W * 2 + 1, HALF_D * 2 + 1, new THREE.MeshStandardMaterial({ map: tex.floor_color, normalMap: tex.floor_normal, roughnessMap: tex.floor_orm, color: 0x8c9099 }), 0);
  const seal = plane(7.6, 7.6, new THREE.MeshStandardMaterial({ map: tex.seal, color: 0xa58a68, opacity: 0.8, transparent: true, metalness: 0.85, roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -1, depthWrite: false }), 0.006);
  seal.rotation.y = Math.PI / 4; // reads upright from the camera
  // Bronze border around the seal, studded like a hinge.
  const R = 5.1;
  for (const s of [-1, 1]) {
    put('strip', 0, 0.02, s * R, R * 2 + 0.16, 0.05, 0.16); put('strip', s * R, 0.02, 0, 0.16, 0.05, R * 2 + 0.16);
    for (let i = -3; i <= 3; i++) { put('stud', i * 1.6, 0.05, s * R, 0.34, 0.5, 0.34); put('stud', s * R, 0.05, i * 1.6, 0.34, 0.5, 0.34, Q); }
  }
}

export async function buildDungeon(manager, openHeroSelect) {
  const loader = new THREE.TextureLoader(manager), tex = {};
  await Promise.all(['floor_color', 'floor_normal', 'floor_orm', 'rock_color', 'rock_normal', 'seal'].map(async (n) => {
    tex[n] = await loader.loadAsync(`./assets/${n}.webp`);
    if (/color|seal/.test(n)) tex[n].colorSpace = THREE.SRGBColorSpace;
  }));
  tex.rock_color.wrapS = tex.rock_color.wrapT = tex.rock_normal.wrapS = tex.rock_normal.wrapT = THREE.RepeatWrapping;
  materials = {
    rock: new THREE.MeshStandardMaterial({ map: tex.rock_color, normalMap: tex.rock_normal, roughness: 0.88 }),
    bronze: new THREE.MeshStandardMaterial({ map: tex.rock_color, color: 0xffa95c, metalness: 0.85, roughness: 0.4 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3f4a, metalness: 0.8, roughness: 0.55 }),
    clay: new THREE.MeshStandardMaterial({ map: tex.rock_color, color: 0xb08a72, roughness: 0.8 }),
    wax: new THREE.MeshStandardMaterial({ color: 0xcfc2a0, roughness: 0.7, emissive: 0x4a2408 }),
  };
  floorAndSeal(tex);

  const gate = (u, y, w) => Math.abs(u) < 1.55 + w * 0.3 && y < 3.0;
  const breach = (u, y, w) => Math.abs(u - 6.2) < 0.7 + w * 0.3 + y * 0.18 && y > 1.5;
  wall(HALF_W * 2, (u, y, w, h, d, out, shade) => block(u, y, -HALF_D - 0.45 + out, w, h, d, 0, 0, 0, shade), gate);
  wall(HALF_D * 2, (u, y, w, h, d, out, shade) => block(-HALF_W - 0.45 + out, y, u, w, h, d, Q, 0, 0, shade), breach);
  // Gate: stone jambs, an arch of wedge blocks, an iron portcullis and cold light beyond.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) block(s * 1.95, 0.36 + i * 0.7, -HALF_D - 0.2, 0.75, 0.68, 1.2, 0, 0, 0, 1.15);
  for (let i = 0; i <= 6; i++) { const a = (i / 6 - 0.5) * 2.5; block(Math.sin(a) * 2.0, 2.35 + Math.cos(a) * 1.35, -HALF_D - 0.2, 0.86, 0.62, 1.25, 0, 0, -a * 0.8, 1.2); }
  for (let i = -3; i <= 3; i++) put('bar', i * 0.42, 1.55, -HALF_D - 0.25, 1, 3.4, 1);
  for (let i = 0; i < 4; i++) put('bar', 0, 0.5 + i * 0.8, -HALF_D - 0.25, 1, 3.1, 1, 0, 0, Q);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.6), new THREE.MeshBasicMaterial({ color: 0x0a2144, fog: false }));
  glow.position.set(0, 1.6, -HALF_D - 0.9); scene.add(glow);

  for (const x of [-12.3, -7.6, -3.7, 3.7, 7.6, 12.3]) pillar(x, -HALF_D + 0.25, 3.3);
  for (const z of [-5.6, -0.8, 3.6, 9.9]) pillar(-HALF_W + 0.25, z, 3.3);
  pillar(8.6, 4.4, 0.75); pillar(-6.9, 6.8, 1.0); pillar(8.8, -5.6, 0.55);
  // Fallen column drums beside their stumps.
  put('shaft', 10.3, 0.46, 5.6, 1, 1.9, 1, 0.7, Q); addCollider(10.3, 5.6, 0.95, 0.85);
  put('shaft', -5.0, 0.46, 8.2, 1, 1.5, 1, 2.2, Q); addCollider(-5.0, 8.2, 0.85, 0.7);

  // Parapet: low blocks with gaps along the two open edges.
  const edge = (len, at) => { for (let u = -len; u < len;) { const w = rnd(0.9, 1.9), h = rnd() < 0.24 ? 0.14 : rnd(0.32, 0.55); at(u + w / 2, w - 0.04, h); u += w; } };
  edge(HALF_W, (u, w, h) => block(u, h / 2 - 0.05, HALF_D + 0.15, w, h, 0.7, rnd(-0.04, 0.04), 0, 0, rnd(0.8, 1.1)));
  edge(HALF_D, (u, w, h) => block(HALF_W + 0.15, h / 2 - 0.05, u, w, h, 0.7, Q + rnd(-0.04, 0.04), 0, 0, rnd(0.8, 1.1)));

  // Tombs against the west wall.
  for (const z of [-3.2, 6.6]) {
    block(-11.35, 0.18, z, 2.5, 0.36, 1.5); block(-11.35, 0.62, z, 2.2, 0.6, 1.2); block(-11.3, 1.02, z + 0.08, 2.4, 0.22, 1.38, 0.05);
    put('strip', -11.35, 0.88, z, 2.26, 0.06, 1.26); addCollider(-11.35, z, 1.25, 0.75);
    for (const [dx, h] of [[-0.6, 0.3], [-0.42, 0.18], [0.5, 0.24]]) { put('candle', -11.3 + dx, 1.13 + h / 2, z + dx * 0.5, 1, h, 1); addFire(-11.3 + dx, 1.16 + h, z + dx * 0.5, { size: 0.2 }); }
  }
  for (const [x, z, s] of [[-9.4, -10.2, 1.3], [-9.9, -9.7, 1], [5.6, -10.2, 1.2], [10.4, -10, 1.4], [11, -9.4, 1], [11.9, 9.6, 1.2], [-11.9, 1.4, 1.2]]) { put('urn', x, 0, z, s, s, s, rnd(0, 6)); addCollider(x, z, 0.26 * s, 0.26 * s); }
  const pile = (x, z, n, r) => { for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), d = Math.sqrt(rnd()) * r, s = rnd(0.12, 0.5) * (1.25 - d / r * 0.7); put('rubble', x + Math.cos(a) * d, s * 0.22, z + Math.sin(a) * d, s, s, s, rnd(0, 6), rnd(0, 6), 0, rnd(0.8, 1.15)); } };
  pile(-11.9, 6.0 + 2.6, 14, 1.1); pile(9.2, 4.9, 20, 1.6); pile(-6.2, 7.5, 18, 1.5); pile(9.3, -5.2, 14, 1.4); pile(12, -10.2, 12, 1.2); pile(-3, 10.2, 10, 1.6); pile(3.8, -8.6, 7, 1.2);

  banner(-5.65, -HALF_D + 0.16, 0); banner(5.65, -HALF_D + 0.16, 0); banner(-HALF_W + 0.16, 1.4, Q);
  brazier(-2.9, -9.2); brazier(2.9, -9.2); brazier(-9.6, 4.6, 0.95); brazier(6.7, -6.6, 0.95);

  placeFissure(6.4, 7.2, 6.2, 0.6);
  const lava = new THREE.PointLight(0xff4a12, 16, 6.5, 1.6); lava.position.set(6.4, 0.8, 7.2); scene.add(lava);

  // Soul shrine: where you change heroes.
  block(-9.6, 0.16, -7.6, 1.7, 0.32, 1.7, 0.785); block(-9.6, 0.42, -7.6, 1.25, 0.24, 1.25, 0.785);
  put('strip', -9.6, 0.55, -7.6, 1.0, 0.05, 1.0, 0.785);
  put('bowl', -9.6, 0.56, -7.6, 1, 1, 1); addFire(-9.6, 0.84, -7.6, { size: 1, power: 24, soul: true });
  addCollider(-9.6, -7.6, 0.8, 0.8);
  interactables.push({ x: -9.6, z: -7.6, range: 2.4, label: 'Change hero', use: openHeroSelect });

  const kinds = shapes();
  for (const [name, list] of Object.entries(batches)) {
    const [geometry, material] = kinds[name], mesh = new THREE.InstancedMesh(geometry, materials[material], list.length);
    list.forEach(([m, shade], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, tint.setScalar(shade)); });
    mesh.castShadow = name !== 'strip' && name !== 'stud'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
}
