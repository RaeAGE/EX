import * as THREE from 'three';
import { scene, camera, viewFocus } from './world.js';

// Fire, embers, sparks, dust and ground mist. One instanced quad mesh draws every
// particle, so all of it costs a single draw call.
const MAX_QUADS = 520, POOL = 190, LIGHTS = 7, FIRE_RANGE = 17, FLAMES = 8, EMBERS = 5;
// Any number of fires can burn, but only the nearest few cast light: each light costs every pixel on screen.
const fires = [], pool = [], mists = [], lights = [], lit = [];
let quads, time = 0, nextParticle = 0;

const pos = new THREE.Vector3(), scl = new THREE.Vector3(), mat = new THREE.Matrix4(), col = new THREE.Color();
const FIRE = { hot: new THREE.Color(1.6, 1.0, 0.38), cool: new THREE.Color(1.0, 0.15, 0.02), light: 0xff8636 };
const SOUL = { hot: new THREE.Color(0.7, 1.25, 1.6), cool: new THREE.Color(0.03, 0.25, 1.0), light: 0x3f9dff };
const GRAVE = { hot: new THREE.Color(0.7, 1.7, 1.0), cool: new THREE.Color(0.02, 0.7, 0.28), light: 0x35ff8a };

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function mistTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 46; i++) {
    const a = Math.random() * 6.28, d = Math.random() * 74, R = 22 + Math.random() * 32;
    const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, r = g.createRadialGradient(x, y, 0, x, y, R);
    r.addColorStop(0, 'rgba(255,255,255,.13)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  }
  return new THREE.CanvasTexture(c);
}

export function initEffects() {
  quads = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
    map: dotTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), MAX_QUADS);
  quads.frustumCulled = false; quads.renderOrder = 5;
  mat.makeScale(0, 0, 0);
  for (let i = 0; i < MAX_QUADS; i++) { quads.setMatrixAt(i, mat); quads.setColorAt(i, col.set(0)); }
  scene.add(quads);
  for (let i = 0; i < LIGHTS; i++) { const l = new THREE.PointLight(0xffffff, 0, 9.5, 1.7); scene.add(l); lights.push(l); lit.push(null); }
  for (let i = 0; i < POOL; i++) pool.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1, life: 1, size: 1, grow: 0, gravity: 0, r: 0, g: 0, b: 0 });

  const tex = mistTexture();
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), new THREE.MeshBasicMaterial({
      map: tex, color: 0x4f78b0, transparent: true, opacity: 0.3, depthWrite: false, fog: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(-9 + (i % 3) * 9, 0.18 + i * 0.09, i < 3 ? -6 : 5);
    m.renderOrder = 2;
    mists.push({ mesh: m, x: m.position.x, z: m.position.z, seed: i * 2.1 });
    scene.add(m);
  }
}

/** A flame at x,y,z. `soul` burns blue (or green, if 'grave'); `power` 0 means no light of its own (candles). */
export function addFire(x, y, z, { size = 1, power = 0, offX = 0, offZ = 0, soul = false, range = 9.5 } = {}) {
  const look = soul === 'grave' ? GRAVE : soul ? SOUL : FIRE;
  const fire = { x, y, z, size, power, range, on: true, near: 0, lx: x + offX, lz: z + offZ, look, seed: fires.length * 7.31, flames: !size ? 0 : power ? FLAMES : 2, embers: power && size ? EMBERS : 0 };
  fires.push(fire);
  return fire; // set `on` false to put it out
}

function emit(x, y, z, vx, vy, vz, life, size, grow, gravity, r, g, b) {
  const p = pool[nextParticle]; nextParticle = (nextParticle + 1) % POOL;
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.age = 0; p.life = life;
  p.size = size; p.grow = grow; p.gravity = gravity; p.r = r; p.g = g; p.b = b;
}
const spread = (n) => (Math.random() - 0.5) * n;

/** The colours of a kind of fire: true for blue soul-fire, 'grave' for green, false for plain. */
export const lookOf = (soul) => (soul === 'grave' ? GRAVE : soul ? SOUL : FIRE);
/** Kicks up dust, thrown along dirX/dirZ. */
export function dust(x, z, dirX, dirZ, amount) {
  for (let i = 0; i < amount; i++) {
    const k = 0.6 + Math.random();
    emit(x + spread(0.9), 0.12, z + spread(0.9), dirX * k + spread(1.2), 0.4, dirZ * k + spread(1.2), 0.35 + Math.random() * 0.35, 0.4 + Math.random() * 0.5, 1.4, 0, 0.014, 0.017, 0.022);
  }
}

/** Throws hot sparks out from a point. */
export function sparks(x, y, z, amount, color, force = 4) {
  col.setHex(color);
  const { r, g, b } = col;
  for (let i = 0; i < amount; i++) {
    const a = Math.random() * 6.28, f = force * (0.4 + Math.random() * 0.8);
    emit(x, y, z, Math.cos(a) * f, 1.5 + Math.random() * force * 0.8, Math.sin(a) * f, 0.35 + Math.random() * 0.45, 0.07 + Math.random() * 0.06, -0.6, -11, r * 1.6 + 0.3, g * 1.6 + 0.2, b * 1.6 + 0.05);
  }
}

/** Hands the real lights to the fires nearest the camera's focus, nearest first. */
function shareLights() {
  for (let i = 0; i < LIGHTS; i++) lit[i] = null;
  for (const f of fires) {
    f.near = Math.hypot(f.x - viewFocus.x, f.z - viewFocus.z);
    if (!f.on || !f.power || f.near > 16) continue;
    let hold = f;
    for (let i = 0; i < LIGHTS && hold; i++) if (!lit[i] || hold.near < lit[i].near) { const swap = lit[i]; lit[i] = hold; hold = swap; }
  }
}

/** A tongue of fire thrown along dirX/dirZ. */
export function flameJet(x, y, z, dirX, dirZ, reach) {
  const f = reach * (1.5 + Math.random() * 0.7), side = spread(0.5), s = 0.35 + Math.random() * 0.3;
  emit(x + spread(0.2), y, z + spread(0.2), (dirX + dirZ * side) * f, spread(0.8), (dirZ - dirX * side) * f, 0.5, s, 2.6, 0.6, 0.95, 0.3 + Math.random() * 0.12, 0.05);
}
/** A slow rising mote, for portals, loot and healing. */
export function mote(x, y, z, color, size = 0.09) { col.setHex(color); emit(x + spread(0.5), y, z + spread(0.5), spread(0.3), 0.9 + Math.random() * 0.8, spread(0.3), 0.8 + Math.random() * 0.5, size, -0.7, 0, col.r * 1.4, col.g * 1.4, col.b * 1.4); }

function setQuad(i, x, y, z, w, h) {
  pos.set(x, y, z); scl.set(w, h, 1);
  mat.compose(pos, camera.quaternion, scl);
  quads.setMatrixAt(i, mat);
  quads.setColorAt(i, col);
}

/** Repeats a mist sheet every 27 units, so the same few follow the hero through every room. */
const wrap = (v, f) => v + Math.round((f - v) / 27) * 27;

export function updateEffects(dt) {
  time += dt;
  let n = 0;
  shareLights();
  for (let i = 0; i < LIGHTS; i++) {
    const t = lit[i], l = lights[i];
    if (!t) { l.intensity = 0; continue; }
    const s = t.seed;
    l.position.set(t.lx, t.y + 0.45, t.lz); l.color.setHex(t.look.light); l.distance = t.range;
    l.intensity = t.power * (1 - THREE.MathUtils.smoothstep(t.near, 11, 16)) * (1 + Math.sin(time * 9.1 + s) * 0.08 + Math.sin(time * 23.7 + s * 3) * 0.06 + Math.sin(time * 3.3 + s * 2) * 0.07);
  }
  for (let i = 0; i < fires.length; i++) {
    const t = fires[i], s = t.seed, S = t.size;
    if (!t.on || t.near > FIRE_RANGE || n > MAX_QUADS - POOL - 20) continue;
    for (let k = 0; k < t.flames; k++) {
      const p = (time * 1.35 + k / t.flames + s) % 1, w = (0.62 - p * 0.5) * (0.6 + Math.min(p * 5, 0.4)) * S;
      col.copy(t.look.hot).lerp(t.look.cool, p).multiplyScalar(0.62 * (1 - p * p));
      setQuad(n++, t.x + Math.sin(time * 6 + k * 2.4 + s) * 0.1 * p * S, t.y + p * 0.9 * S, t.z + Math.cos(time * 5 + k + s) * 0.08 * p * S, w, w * 1.6);
    }
    for (let k = 0; k < t.embers; k++) {
      const p = (time * 0.33 + k * 0.23 + s) % 1;
      col.copy(t.look.cool).multiplyScalar((1 - p) * (1.1 + 0.6 * Math.sin(time * 17 + k * 5)));
      setQuad(n++, t.x + Math.sin(p * 7 + k * 2 + s) * 0.6 * p, t.y + 0.3 + p * 2.6, t.z + Math.cos(p * 6 + k * 3) * 0.55 * p, 0.06, 0.06);
    }
  }
  for (let i = 0; i < POOL; i++) {
    const p = pool[i];
    if (p.age >= p.life) continue;
    p.age += dt; p.vy += p.gravity * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.4; }
    const f = Math.min(p.age / p.life, 1), size = Math.max(0, p.size * (1 + p.grow * f));
    col.setRGB(p.r, p.g, p.b).multiplyScalar(1 - f);
    setQuad(n++, p.x, p.y, p.z, size, size);
  }
  quads.count = n;
  quads.instanceMatrix.needsUpdate = quads.instanceColor.needsUpdate = true;

  for (let i = 0; i < mists.length; i++) {
    const m = mists[i];
    m.mesh.position.x = wrap(m.x, viewFocus.x) + Math.sin(time * 0.11 + m.seed) * 2.5;
    m.mesh.position.z = wrap(m.z, viewFocus.z) + Math.cos(time * 0.09 + m.seed) * 2;
    m.mesh.rotation.z = time * 0.025 * (i % 2 ? 1 : -1) + m.seed;
  }
}
