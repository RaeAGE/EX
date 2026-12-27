import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { scene, viewFocus } from './world.js';
import { addFire } from './effects.js';
import { addCollider } from './ground.js';

// The builder's kit: every stone, brazier and bone in the refuge and the crypt is placed with these.
// Pieces are queued with put() and drawn together, one set per area, so far-off areas cost nothing.
export const Q = Math.PI / 2;
let seed = 20;
export const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };
const dummy = new THREE.Object3D(), tint = new THREE.Color();
let batches = {}, kinds, group = null;
export const areas = [];
export let materials, textures;

/** Starts a new area; everything placed until endArea() belongs to it. */
export function beginArea(x, z, reach) { group = new THREE.Group(); scene.add(group); batches = {}; areas.push({ group, x, z, reach }); return group; }
export const areaGroup = () => group;
/** Starts a set of pieces inside the current area that can be shown or hidden together. Finish with endArea(), then backTo(). */
let waiting = null;
export function subArea() { waiting = batches; batches = {}; const inner = new THREE.Group(); group.add(inner); group = inner; return inner; }
export function backTo(outer) { group = outer; batches = waiting; }
export function endArea() {
  for (const [name, list] of Object.entries(batches)) {
    const [geometry, material] = kinds[name], mesh = new THREE.InstancedMesh(geometry, materials[material], list.length);
    list.forEach(([m, shade], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, shade > 4 ? tint.setHex(shade) : tint.setScalar(shade)); });
    mesh.castShadow = name !== 'strip' && name !== 'stud'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false;
    group.add(mesh);
  }
}
/** Hides areas the camera can't see. */
export function cullAreas() { for (const a of areas) a.group.visible = Math.hypot(viewFocus.x - a.x, viewFocus.z - a.z) < a.reach + 15; }

export async function loadKit(manager) {
  const loader = new THREE.TextureLoader(manager), tex = textures = {};
  const models = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder), props = Promise.all(['props', 'home'].map((n) => models.loadAsync(`./assets/${n}.glb`)));
  await Promise.all(['floor_color', 'floor_normal', 'floor_orm', 'rock_color', 'rock_normal', 'seal', 'ui_wood'].map(async (n) => {
    const t = tex[n] = await loader.loadAsync(`./assets/${n}.webp`);
    if (/color|seal|wood/.test(n)) t.colorSpace = THREE.SRGBColorSpace;
    if (n !== 'seal') t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (/floor/.test(n)) t.anisotropy = 8;
  }));
  const rock = (o) => new THREE.MeshStandardMaterial({ map: tex.rock_color, normalMap: tex.rock_normal, roughness: 0.88, ...o });
  materials = {
    rock: rock({}), carved: rock({ vertexColors: true }), bone: rock({ vertexColors: true, color: 0xffe9c4, roughness: 0.75 }), wood: new THREE.MeshStandardMaterial({ map: tex.rock_color, vertexColors: true, roughness: 0.85, color: 0xffffff }),
    bronze: new THREE.MeshStandardMaterial({ map: tex.rock_color, color: 0xffa95c, metalness: 0.85, roughness: 0.4 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x3a3f4a, metalness: 0.8, roughness: 0.55 }),
    clay: new THREE.MeshStandardMaterial({ map: tex.rock_color, color: 0xb08a72, roughness: 0.8 }),
    deck: new THREE.MeshStandardMaterial({ map: tex.ui_wood, roughness: 0.8, color: new THREE.Color(3.4, 3.1, 2.8) }), bulb: new THREE.MeshBasicMaterial({ color: 0xffc46a, toneMapped: false }),
    wax: new THREE.MeshStandardMaterial({ color: 0xcfc2a0, roughness: 0.7, emissive: 0x4a2408 }),
    floor: new THREE.MeshStandardMaterial({ map: tex.floor_color, normalMap: tex.floor_normal, roughnessMap: tex.floor_orm, color: 0x9aa0aa, vertexColors: true }),
    flags: new THREE.MeshStandardMaterial({ map: tex.floor_color, normalMap: tex.floor_normal, roughnessMap: tex.floor_orm, color: 0xe0b48c, vertexColors: true }),
    seal: new THREE.MeshStandardMaterial({ map: tex.seal, color: 0xa58a68, opacity: 0.8, transparent: true, metalness: 0.85, roughness: 0.42, polygonOffset: true, polygonOffsetFactor: -1, depthWrite: false }),
  };
  kinds = shapes();
  for (const file of await props) file.scene.traverse((o) => { if (o.isMesh) { const g = o.geometry; o.updateWorldMatrix(true, false); if (!o.matrixWorld.equals(new THREE.Matrix4())) { for (const k of ['position', 'normal']) g.attributes[k] = floats(g.attributes[k]); g.applyMatrix4(o.matrixWorld); } kinds[o.name || o.parent.name] = [g, /skull|giant|bones/.test(o.name || o.parent.name) ? 'bone' : /statue|spike/.test(o.name || o.parent.name) ? 'carved' : 'wood']; } });
}
/** Packed model data back to plain numbers, so it can be moved about. */
function floats(a) { const out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { out[i * 3] = a.getX(i); out[i * 3 + 1] = a.getY(i); out[i * 3 + 2] = a.getZ(i); } return new THREE.BufferAttribute(out, 3); }
/** A single, movable copy of a prop. */
export function prop(name) { const [g, m] = kinds[name], mesh = new THREE.Mesh(g, materials[m]); mesh.castShadow = mesh.receiveShadow = true; return mesh; }

/** Queues one copy of a shape. `shade` is a brightness, or a hex colour to dye it. */
export function put(kind, x, y, z, sx, sy, sz, turn = 0, tiltX = 0, tiltZ = 0, shade = 1) {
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
    candle: [new THREE.CylinderGeometry(0.045, 0.055, 1, 7), 'wax'], bulb: [new THREE.SphereGeometry(0.055, 8, 6), 'bulb'], cord: [new THREE.CylinderGeometry(0.012, 0.012, 1, 4), 'iron'],
  };
}

export const block = (...a) => put(`block${Math.floor(rnd(0, 3))}`, ...a);

/** Flat stone floor. The pattern lines up between rooms. */
export function paving(minX, maxX, minZ, maxZ, y = 0, surface = materials.floor) {
  const g = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, Math.ceil(maxX - minX), Math.ceil(maxZ - minZ)).rotateX(-Q).translate((minX + maxX) / 2, y, (minZ + maxZ) / 2);
  return lay(g, surface);
}
export function roundPaving(x, z, r) { return lay(new THREE.RingGeometry(0.01, r, 48, 14).rotateX(-Q).translate(x, 0, z)); }
function lay(g, surface = materials.floor) {
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 6.4, -p.getZ(i) / 6.4);
  const shade = new Float32Array(p.count * 3); // damp, soot and wear, so no two stretches of floor look alike
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), n = Math.sin(x * 0.61 + Math.sin(z * 0.43) * 2.1) * Math.cos(z * 0.57 + Math.sin(x * 0.37) * 1.7), k = 0.82 + n * 0.3 + Math.sin(x * 2.3 + z * 1.9) * 0.07;
    shade[i * 3] = k * (1 + n * 0.06); shade[i * 3 + 1] = k; shade[i * 3 + 2] = k * (1 - n * 0.05);
  }
  g.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const m = new THREE.Mesh(g, surface); m.receiveShadow = true; group.add(m); return m;
}
export function seal(x, z, size) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Q), materials.seal); m.position.set(x, 0.006, z); m.rotation.y = Math.PI / 4; m.receiveShadow = true; group.add(m); }

/** Courses of rough blocks along a wall. `gap(u, y)` returns true where there is an opening. */
export function wall(length, along, gap) {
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

export function brazier(x, z, scale = 1, soul = false) {
  put('bowl', x, 0.78 * scale, z, scale, scale, scale);
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; put('leg', x + Math.sin(a) * 0.27 * scale, 0.44 * scale, z + Math.cos(a) * 0.27 * scale, scale, 0.95 * scale, scale, a, -0.28); }
  addCollider(x, z, 0.36 * scale, 0.36 * scale);
  return addFire(x, 1.02 * scale, z, { size: 1.05 * scale, power: soul ? 26 : 38, soul });
}

export function pillar(x, z, height, solid = true) {
  block(x, 0.2, z, 1.35, 0.4, 1.35); block(x, 0.52, z, 1.12, 0.26, 1.12);
  put('band', x, 0.72, z, 1, 0.1, 1);
  put('shaft', x, 0.65 + height / 2, z, 1, height, 1, rnd(0, 1));
  if (height > 2.5) { put('band', x, height + 0.5, z, 1, 0.14, 1); block(x, height + 0.78, z, 1.25, 0.4, 1.25); }
  else put('rubble', x, 0.65 + height, z, 0.95, 0.5, 0.95, rnd(0, 6), 0.3);
  if (solid) addCollider(x, z, 0.66, 0.66);
}

export function banner(x, z, turn) {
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
  group.add(mesh);
  put('leg', x, 3.84, z, 1, 1.8, 1, turn, 0, Q);
}

/** Low broken parapet along an open edge. `skip(u)` leaves a doorway. */
export function parapet(from, to, at, skip = () => false) {
  for (let u = from; u < to;) { const w = rnd(0.9, 1.9), h = rnd() < 0.24 ? 0.14 : rnd(0.32, 0.55), mid = u + w / 2; if (!skip(mid, w)) at(mid, w - 0.04, h); u += w; }
}
export function pile(x, z, n, r, kind = 'rubble') {
  for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), d = Math.sqrt(rnd()) * r, s = rnd(0.12, 0.5) * (1.25 - d / r * 0.7); put(kind, x + Math.cos(a) * d, s * 0.22, z + Math.sin(a) * d, s, s, s, rnd(0, 6), rnd(0, 6), 0, rnd(0.8, 1.15)); }
}
export function candles(x, y, z, n = 3) { for (let i = 0; i < n; i++) { const h = rnd(0.12, 0.3), dx = rnd(-0.35, 0.35), dz = rnd(-0.25, 0.25); put('candle', x + dx, y + h / 2, z + dz, 1, h, 1); addFire(x + dx, y + h + 0.03, z + dz, { size: 0.2 }); } }
