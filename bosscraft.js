import * as THREE from 'three';
import { scene, shakeCamera } from './world.js';
import { vitals, hurtHero, foes, wound } from './combat.js';
import { warnLine, shockwave, flourish, column, eruption, venomPool, spit } from './hazards.js';
import { dust, sparks, mote } from './effects.js';
import { crackFloor } from './trail.js';
import { resolveCollisions } from './ground.js';
import { spawnFoe } from './monsters.js';
import { playSound } from './audio.js';

// Attack events that belong to the bosses and the monsters of their stages, and the ways they arrive.
const LANCES = 8, spot = new THREE.Vector3(), eye = new THREE.Vector3(), lances = [];
/** Called once at load, so the first lance never stutters. */
export function makeLances() {
  const shape = new THREE.ConeGeometry(0.34, 5.5, 8, 1, true).rotateX(Math.PI / 2).translate(0, 1.05, 0);
  for (let i = 0; i < LANCES; i++) {
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ color: 0xa8c8ff, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
    mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh); lances.push({ mesh, wait: 0, age: 1, x: 0, z: 0, sin: 0, cos: 0, damage: 0, hit: false, friend: false, struck: new Set() });
  }
}
export function clearCraft() { for (const l of lances) { l.wait = 0; l.age = 1; l.mesh.visible = false; } }
/** Ghost lances: they wait for their warning to fill, then tear down the lane. */
export function updateCraft(dt) {
  for (const l of lances) {
    if (l.wait > 0) { l.wait -= dt; if (l.wait <= 0) { l.age = 0; l.hit = false; l.mesh.visible = true; playSound('heavy'); } continue; }
    if (l.age >= 1) continue;
    l.age += dt * 2.6; const u = -11 + l.age * 22, x = l.x + l.sin * u, z = l.z + l.cos * u;
    l.mesh.position.set(x, 0, z); l.mesh.material.opacity = 0.8 * Math.min(1, (1 - l.age) * 3); if (Math.random() < 0.7) sparks(x, 0.3, z, 2, 0xa8c8ff, 3);
    const dx = vitals.position.x - x, dz = vitals.position.z - z, along = dx * l.sin + dz * l.cos, off = Math.abs(dx * l.cos - dz * l.sin);
    if (l.friend) { for (const f of foes) if (f.targetable && !l.struck.has(f)) { const fx = f.position.x - x, fz = f.position.z - z; if (Math.abs(fx * l.sin + fz * l.cos) < 2.4 && Math.abs(fx * l.cos - fz * l.sin) < f.def.radius + 0.9) { l.struck.add(f); wound(f, l.damage, l.sin, l.cos, 6); } } }
    else if (!l.hit && Math.abs(along) < 2.4 && off < 0.85) l.hit = hurtHero(l.damage, x, z, { knock: 7, heavy: true }) !== 'missed';
    if (l.age >= 1) l.mesh.visible = false;
  }
}

/** Rider's Oath: a ghost lancer on the hero's side. */
export function rideOut(x, z, yaw, damage) {
  const l = lances.find((k) => k.wait <= 0 && k.age >= 1); if (!l) return;
  const sin = Math.sin(yaw), cos = Math.cos(yaw); l.struck.clear(); Object.assign(l, { wait: 0, age: 0.36, sin, cos, x: x + sin * 3.5, z: z + cos * 3.5, damage, friend: true }); l.mesh.rotation.y = yaw; l.mesh.visible = true; playSound('gallop', 0.7);
}

export const CRAFT = {
  /** Calls a pack to the boss's side with a shockwave. */
  call(m, e) {
    e.list.forEach((kind, i) => { const a = m.yaw + 1.3 + i * 6.283 / e.list.length; spot.set(m.position.x + Math.sin(a) * 4.2, 0, m.position.z + Math.cos(a) * 4.2); resolveCollisions(spot, 0.6); spawnFoe(kind, spot.x, spot.z, m.power, { health: e.health || 0.7, minion: true }); });
    shockwave(m.position.x, m.position.z, e.ring, e.damage * m.power, m); shakeCamera(0.35); crackFloor(m.position.x, m.position.z, 7, m.def.tint); sparks(m.position.x, 1.5, m.position.z, 30, m.def.tint, 8); playSound(m.def.voice);
  },
  /** Lanes cross the floor; the first always goes through the hero. */
  lances(m, e) {
    const wait = (e.until - e.at) / m.tempo;
    for (let i = 0; i < e.count; i++) {
      const l = lances.find((k) => k.wait <= 0 && k.age >= 1); if (!l) return;
      const yaw = i ? Math.random() * 6.28 : m.yaw, off = i ? (Math.random() - 0.5) * 9 : 0;
      Object.assign(l, { wait: wait + i * 0.06, sin: Math.sin(yaw), cos: Math.cos(yaw), damage: e.damage * m.power, friend: false }); l.x = vitals.position.x + l.cos * off; l.z = vitals.position.z - l.sin * off; l.mesh.rotation.y = yaw;
      warnLine(l.x - l.sin * 11, l.z - l.cos * 11, yaw, 22, 1.5, l.wait, null);
    }
  },
  /** Lobs a web that sticks to the floor and drags at the feet. */
  web(m, e) {
    const a = Math.random() * 6.28, r = e.spread * (0.4 + Math.random() * 0.6); spot.set(vitals.position.x + Math.cos(a) * r, 0, vitals.position.z + Math.sin(a) * r); resolveCollisions(spot, 0.5);
    spit(m.position.x, 2.2, m.position.z, spot.x, spot.z, 6 * m.power, true); playSound('web');
  },
  toll(m, e) { shockwave(m.position.x, m.position.z, e.reach, e.damage * m.power, m); flourish(m.position.x, m.position.z, 2.5, m.def.tint, 0.4); shakeCamera(0.1); playSound('bell'); },
  /** Bursts out of the water. */
  surge(m, e) {
    const { x, z } = m.position; flourish(x, z, e.reach * 1.6, m.def.tint, 0.5); sparks(x, 0.4, z, 34, 0x8fdcff, 7); column(x, z, e.reach * 0.6, m.def.tint); shakeCamera(m.def.boss ? 0.32 : 0.08); playSound('splash'); if (m.def.boss) { playSound('slam'); shockwave(x, z, 7.5, e.damage * 0.45 * m.power, m); }
    if (Math.hypot(vitals.position.x - x, vitals.position.z - z) < e.reach + 0.2) hurtHero(e.damage * m.power, x, z, { knock: 8, heavy: true });
  },
  /** The undertow: feet are dragged toward the caller. Run, or roll. */
  pull(m, e) {
    const dx = m.position.x - vitals.position.x, dz = m.position.z - vitals.position.z, d = Math.hypot(dx, dz) || 1; if (d > e.reach || d < 1.8 || vitals.safe) return;
    vitals.pullX = dx / d * e.force; vitals.pullZ = dz / d * e.force; mote(vitals.position.x - dx / d, 0.1, vitals.position.z - dz / d, m.def.tint, 0.14); if (Math.random() < 0.35) flourish(m.position.x, m.position.z, 6, m.def.tint, 0.5);
  },
  /** A ring of fire with a gap in it. The rings that follow share its centre, and the last one fills it. */
  closing(m, e) {
    if (e === m.attack.events.find((k) => k.kind === 'closing')) eye.copy(vitals.position);
    const turn = Math.random() * 6.28, slots = e.count + e.gap;
    for (let i = 0; i < e.count; i++) { const a = turn + i / slots * 6.283; eruption(eye.x + Math.sin(a) * e.reach, eye.z + Math.cos(a) * e.reach, 1.25, e.damage * m.power, 0.95, m); }
    if (e.reach <= 5.6) eruption(eye.x, eye.z, 2.1, e.damage * m.power, 1.7, m);
    playSound('quake');
  },
  ember(m) { venomPool(m.position.x, m.position.z, true); },
};

const splash = (m, n) => { sparks(m.position.x, 0.2, m.position.z, n, 0x8fdcff, 4); };
/** How the new ones arrive. */
export const ARRIVALS = {
  muster: { length: 2.5, rate: 1.1, at: 0, begin(m) { m.uniforms.gone.value = 1; column(m.position.x, m.position.z, 1.8, m.def.tint); flourish(m.position.x, m.position.z, 5, m.def.tint, 0.8); playSound('raise'); playSound('neigh'); m.felt = false; },
    update(m) { m.uniforms.gone.value = Math.max(0, 1 - m.time / 1.1); if (!m.felt && m.time > 1.72) { m.felt = true; shakeCamera(0.3); crackFloor(m.position.x + Math.sin(m.yaw) * 1.4, m.position.z + Math.cos(m.yaw) * 1.4, 5, m.def.tint); playSound('slam'); } } },
  descend: { length: 2.6, rate: 1.25, at: 0, begin(m) { m.position.y = 10; m.felt = false; playSound('screech'); },
    update(m) { const p = m.position; p.y = Math.max(0, 10 - Math.max(0, m.time - 0.35) ** 2 * 34); if (!m.felt && p.y === 0) { m.felt = true; shakeCamera(0.35); dust(p.x, p.z, 0, 0, 16); crackFloor(p.x, p.z, 6, m.def.tint); playSound('slam'); } } },
  surface: { length: 1.7, rate: 1.4, at: 0, begin(m) { m.position.y = -3.4 * (m.def.boss ? 1 : 0.45); playSound('splash'); if (m.def.boss) { shakeCamera(0.25); playSound('water'); } splash(m, 20); },
    update(m, dt) { const deep = -3.4 * (m.def.boss ? 1 : 0.45); m.position.y = Math.min(0, deep + m.time * -deep * 0.95); if (Math.random() < dt * 24) splash(m, 3); } },
  glide: { length: 3.2, rate: 1.1, at: 0, begin(m) { m.position.y = 9; m.felt = false; playSound('roar'); playSound('wings'); },
    update(m) { const f = Math.min(1, m.time / 2.1), p = m.position; p.y = 9 * (1 - f * f * (3 - 2 * f)); if (!m.felt && f === 1) { m.felt = true; m.play('idle', 0.3); shakeCamera(0.35); dust(p.x, p.z, 0, 0, 18); flourish(p.x, p.z, 7, m.def.tint, 0.7); playSound('slam'); } } },
  swoop: { length: 1.2, rate: 1.2, at: 0, begin(m) { m.position.y = 6; playSound('caw'); }, update(m) { const f = Math.min(1, m.time / 1.1); m.position.y = 6 * (1 - f) ** 2; } },
};
