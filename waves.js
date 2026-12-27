import * as THREE from 'three';
import { scene } from './world.js';
import { foes, vitals, healHero } from './combat.js';
import { resolveCollisions } from './dungeon.js';
import { showBanner } from './hud.js';
import { sparks } from './effects.js';
import { clearMonsters } from './monsters.js';
import { clearHazards } from './hazards.js';
import { playSound } from './audio.js';

// Sends the crypt's dead in rising waves, and lets them drop life when they fall.
const WAVES = [
  ['hollow', 'hollow', 'hollow'], ['hollow', 'widow', 'hollow', 'widow'], ['hollow', 'hollow', 'hollow', 'widow', 'widow'], ['widow', 'widow', 'widow', 'hollow', 'hollow', 'hollow'],
  ['colossus', 'hollow'], ['hollow', 'hollow', 'hollow', 'hollow', 'widow', 'widow', 'hollow'], ['widow', 'widow', 'widow', 'hollow', 'hollow', 'hollow', 'hollow', 'widow'], ['colossus', 'widow', 'hollow', 'widow', 'hollow'],
];
const ORBS = 6, ORB_HEAL = 0.14;
const orbs = [], queue = [], spot = new THREE.Vector3();
let wave = 0, rest = 2, spawnTimer = 0, power = 1, time = 0;

export function initWaves() {
  const geo = new THREE.IcosahedronGeometry(0.13, 1), mat = new THREE.MeshBasicMaterial({ color: 0xff2f28, toneMapped: false });
  for (let i = 0; i < ORBS; i++) { const mesh = new THREE.Mesh(geo, mat); mesh.visible = false; scene.add(mesh); orbs.push({ mesh, age: 0 }); }
  for (const f of foes) f.onDeath = drop;
}

function drop(foe) {
  if (Math.random() > foe.def.orb) return;
  for (let n = foe.def.boss ? 3 : 1; n > 0; n--) {
    const o = orbs.find((k) => !k.mesh.visible); if (!o) return;
    o.mesh.position.set(foe.position.x + (Math.random() - 0.5) * 1.2, 0.5, foe.position.z + (Math.random() - 0.5) * 1.2); o.mesh.visible = true; o.age = 0;
  }
}

export const currentWave = () => wave;
export function startWaves() {
  wave = 0; rest = 2.2; power = 1; queue.length = 0;
  clearMonsters(); clearHazards();
  for (const o of orbs) o.mesh.visible = false;
}

function nextWave() {
  const list = WAVES[wave % WAVES.length];
  power = 1 + Math.floor(wave / WAVES.length) * 0.22; wave++;
  queue.push(...list); spawnTimer = 0.4;
  showBanner(`Wave ${wave}`, list.includes('colossus') ? 'The Crypt Colossus wakes' : '');
  playSound('wave');
}

function place(kind) {
  const foe = foes.find((f) => f.kind === kind && !f.active); if (!foe) return false;
  for (let i = 0; i < 12; i++) { // near enough to matter, not on top of the hero
    const a = Math.random() * 6.28, r = kind === 'colossus' ? 5.5 : 3.8 + Math.random() * 2.6;
    spot.set(vitals.position.x + Math.cos(a) * r, 0, vitals.position.z + Math.sin(a) * r);
    resolveCollisions(spot, foe.def.radius);
    if (Math.hypot(spot.x - vitals.position.x, spot.z - vitals.position.z) > 3) break;
  }
  foe.spawn(spot.x, spot.z, power);
  return true;
}

export function updateWaves(dt) {
  time += dt;
  if (queue.length) { if ((spawnTimer -= dt) <= 0 && place(queue[0])) { queue.shift(); spawnTimer = 0.55; } }
  else if (!vitals.dead && !foes.some((f) => f.active)) { if ((rest -= dt) <= 0) { rest = 3; if (wave) healHero(vitals.max * 0.1); nextWave(); } }
  for (const o of orbs) {
    if (!o.mesh.visible) continue;
    o.age += dt;
    const p = o.mesh.position, dx = vitals.position.x - p.x, dz = vitals.position.z - p.z, d = Math.hypot(dx, dz);
    p.y = 0.5 + Math.sin(time * 4 + p.x) * 0.09;
    if (d < 2.4 && o.age > 0.35 && vitals.hp < vitals.max) { const k = Math.min(1, dt * 9 / Math.max(d, 0.3)); p.x += dx * k; p.z += dz * k; }
    if (d < 0.6 && vitals.hp < vitals.max) { o.mesh.visible = false; healHero(vitals.max * ORB_HEAL); sparks(p.x, 0.9, p.z, 10, 0xff3a30, 2.5); playSound('heal'); }
    else if (o.age > 16) o.mesh.visible = false;
  }
}
