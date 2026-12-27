import * as THREE from 'three';
import { scene } from './world.js';
import { foes, vitals, might, hooks, wound, woundCircle, hitStop } from './combat.js';
import { flourish, column } from './hazards.js';
import { sparks, mote } from './effects.js';
import { showBanner } from './hud.js';
import { rideOut } from './bosscraft.js';
import { playSound } from './audio.js';

// The special powers carried by Epic and Legendary gear, and everything you see when they go off.
const BOLTS = 6, KINKS = 9, SOULS = 6, BLADES = 3;
const bolts = [], souls = [], blades = [], active = new Set(), v = new THREE.Vector3();
let hits = 0, base = 30, time = 0, risen = false, bladeTick = 0, stepped = false, rideAt = 0, tideAt = 0;
const pyres = []; // the slain, about to burst: { x, z, wait }

export function initAbilities() {
  for (let i = 0; i < BOLTS; i++) { // lightning: a jagged strip redrawn a few times as it fades
    const g = new THREE.BufferGeometry(), index = [];
    for (let k = 0; k < KINKS - 1; k++) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(KINKS * 6), 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(index);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 7; scene.add(mesh); bolts.push({ mesh, age: 9, a: new THREE.Vector3(), b: new THREE.Vector3(), jag: 0 });
  }
  const glow = (color) => new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const soul = new THREE.IcosahedronGeometry(0.15, 1);
  for (let i = 0; i < SOULS; i++) { const mesh = new THREE.Mesh(soul, glow(0x8fe8ff)); mesh.visible = false; scene.add(mesh); souls.push({ mesh, age: 0, yaw: 0, target: null }); }
  const edge = new THREE.OctahedronGeometry(0.5); edge.scale(0.16, 0.05, 1.5);
  for (let i = 0; i < BLADES; i++) { const mesh = new THREE.Mesh(edge, glow(0x9fd8ff)); mesh.visible = false; scene.add(mesh); blades.push(mesh); }
  hooks.onHit = onHit; hooks.onGuard = onGuard; hooks.onLethal = onLethal; hooks.onHurt = onHurt;
}

/** Called when a run starts, with the powers the hero is wearing. `power` is a typical blow, to scale from. */
export function setAbilities(set, power) {
  active.clear(); for (const a of set) active.add(a);
  base = power; hits = 0; risen = false; stepped = false; rideAt = tideAt = 0; pyres.length = 0; might.lastStand = active.has('bulwark'); might.leech = active.has('leech') ? 0.04 : 0;
  for (const s of souls) s.mesh.visible = false; for (const b of blades) b.visible = active.has('blades'); for (const b of bolts) b.mesh.visible = false;
}
export const hasAbility = (id) => active.has(id);

function lightning(x1, y1, z1, x2, y2, z2) {
  const b = bolts.find((k) => !k.mesh.visible) || bolts[0];
  b.a.set(x1, y1, z1); b.b.set(x2, y2, z2); b.age = 0; b.jag = 0; b.mesh.visible = true;
}
function drawBolt(b) {
  const P = b.mesh.geometry.attributes.position, width = 0.075 * (1 - b.age / 0.3);
  for (let i = 0; i < KINKS; i++) {
    const f = i / (KINKS - 1), loose = Math.sin(f * Math.PI) * 0.42; v.lerpVectors(b.a, b.b, f);
    v.x += (Math.random() - 0.5) * loose; v.y += (Math.random() - 0.5) * loose + Math.sin(f * Math.PI) * 0.35; v.z += (Math.random() - 0.5) * loose;
    P.setXYZ(i * 2, v.x, v.y + width, v.z); P.setXYZ(i * 2 + 1, v.x + width * 0.7, v.y - width, v.z - width * 0.7);
  }
  P.needsUpdate = true;
}

function onHit(foe, amount, blow) {
  hits++;
  if (active.has('storm') && hits % 7 === 0) {
    let from = foe, x = vitals.position.x, y = 1.3, z = vitals.position.z; const done = new Set();
    playSound('zap');
    for (let n = 0; n < 4 && from; n++) {
      lightning(x, y, z, from.position.x, from.def.height * 0.6, from.position.z); sparks(from.position.x, 1.1, from.position.z, 8, 0x9fc8ff, 4);
      done.add(from); x = from.position.x; y = from.def.height * 0.6; z = from.position.z; if (n) wound(from, base * 1.1, 0, 0, 1); else wound(from, base * 0.6);
      let next = null, near = 6;
      for (const f of foes) { if (!f.targetable || done.has(f)) continue; const d = Math.hypot(f.position.x - x, f.position.z - z); if (d < near) { near = d; next = f; } }
      from = next;
    }
  }
  if (active.has('frost')) { foe.freeze(); sparks(foe.position.x, 1.1, foe.position.z, 4, 0x9fe8ff, 2.5); }
  if (active.has('thread') && hits % 6 === 0) { flourish(foe.position.x, foe.position.z, 1.8, 0xe6f2ea, 0.4); sparks(foe.position.x, 1, foe.position.z, 14, 0xe6f2ea, 3); playSound('web'); if (foe.def.boss) foe.chill = 2; else foe.stun(1.4); }
  if (blow.heavy) {
    if (active.has('oath') && time > rideAt) { rideAt = time + 1.1; rideOut(vitals.position.x, vitals.position.z, vitals.yaw, base * 1.1); }
    if (active.has('wildfire') && !(foe.scorched > time)) { foe.scorched = time + 0.5; column(foe.position.x, foe.position.z, 0.85, 0xff6a14); woundCircle(foe.position.x, foe.position.z, 1.7, base * 0.75, 1); playSound('burst'); }
    if (active.has('quake') && !stepped) { stepped = true; setTimeout(() => { stepped = false; }, 700); const { x, z } = vitals.position; flourish(x, z, 7, 0x4dffa0, 0.55); flourish(x, z, 4.6, 0xd0ffe2, 0.4); woundCircle(x, z, 6.4, base * 0.6, 3); playSound('slam'); }
  }
}
function onGuard(parried) {
  if (!active.has('thorns')) return;
  const { x, z } = vitals.position; flourish(x, z, parried ? 4.2 : 3, 0xffd27a, 0.4); woundCircle(x, z, parried ? 3.8 : 2.7, base * (parried ? 1.5 : 0.7), 7); sparks(x, 1, z, 16, 0xffd27a, 6); playSound('thorns');
}
/** Drowned Vestment: being hurt lets the water out. */
function onHurt() {
  if (!active.has('tide') || time < tideAt) return;
  tideAt = time + 5; const { x, z } = vitals.position; flourish(x, z, 5, 0x46c8ff, 0.5); flourish(x, z, 3.2, 0xbfeaff, 0.35); column(x, z, 1.4, 0x2a90d0); sparks(x, 0.6, z, 26, 0x8fdcff, 6); woundCircle(x, z, 4, base * 1.8, 9); playSound('splash');
}
function onLethal() {
  if (!active.has('phoenix') || risen) return false;
  risen = true; vitals.hp = vitals.max * 0.5; vitals.poison = 0; const { x, z } = vitals.position;
  column(x, z, 2.2, 0xff7a1a); flourish(x, z, 7, 0xffa03a, 0.8); flourish(x, z, 4, 0xfff0b0, 0.5); woundCircle(x, z, 6, base * 4, 9); sparks(x, 1.2, z, 40, 0xffb040, 9);
  hitStop(0.35); showBanner('Undying', 'Your heart refuses to stop'); playSound('phoenix');
  return true;
}
/** From player.js when a dodge begins. */
export function onDodge(x, z) { if (!active.has('gravestep')) return; column(x, z, 1, 0x33ff73); flourish(x, z, 2.5, 0x4dffa0); woundCircle(x, z, 2.2, base * 0.85, 4); playSound('burst'); }
/** From run.js when a monster falls. */
export function onSlain(foe) {
  if (active.has('ashen')) pyres.push({ x: foe.position.x, z: foe.position.z, wait: 0.28 });
  if (!active.has('souls')) return;
  const s = souls.find((k) => !k.mesh.visible); if (!s) return;
  s.mesh.position.set(foe.position.x, 1, foe.position.z); s.mesh.visible = true; s.age = 0; s.yaw = Math.random() * 6.28; s.target = null; playSound('soul');
}

export function updateAbilities(dt) {
  time += dt;
  for (const b of bolts) {
    if (!b.mesh.visible) continue;
    b.age += dt; if (b.age > 0.3) { b.mesh.visible = false; continue; }
    if ((b.jag -= dt) <= 0) { b.jag = 0.045; drawBolt(b); }
    b.mesh.material.opacity = 1 - b.age / 0.3;
  }
  for (const s of souls) {
    if (!s.mesh.visible) continue;
    const p = s.mesh.position; s.age += dt;
    if (!s.target || !s.target.targetable) { let near = 14; s.target = null; for (const f of foes) { if (!f.targetable) continue; const d = Math.hypot(f.position.x - p.x, f.position.z - p.z); if (d < near) { near = d; s.target = f; } } }
    if (s.target && s.age > 0.35) { const want = Math.atan2(s.target.position.x - p.x, s.target.position.z - p.z), gap = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw)); s.yaw += Math.max(-9 * dt, Math.min(9 * dt, gap)); }
    p.x += Math.sin(s.yaw) * 8 * dt; p.z += Math.cos(s.yaw) * 8 * dt; p.y = 1 + Math.sin(time * 6) * 0.15;
    if (Math.random() < dt * 40) mote(p.x, p.y, p.z, 0x8fe8ff, 0.07);
    if (s.target && Math.hypot(s.target.position.x - p.x, s.target.position.z - p.z) < s.target.def.radius + 0.3) { wound(s.target, base * 1.3, Math.sin(s.yaw), Math.cos(s.yaw), 3); sparks(p.x, p.y, p.z, 14, 0x8fe8ff, 4); playSound('hit'); s.mesh.visible = false; } else if (s.age > 5) s.mesh.visible = false;
  }
  for (let i = pyres.length - 1; i >= 0; i--) { const p = pyres[i]; if ((p.wait -= dt) > 0) continue; pyres.splice(i, 1); column(p.x, p.z, 1.2, 0xff6a14); flourish(p.x, p.z, 2.9, 0xff8a2a); sparks(p.x, 0.5, p.z, 16, 0xff8a2a, 5); woundCircle(p.x, p.z, 2.5, base * 1.1, 4); playSound('burst'); }
  if (!active.has('blades')) return;
  bladeTick -= dt; const cut = bladeTick <= 0; if (cut) bladeTick = 0.28;
  for (let i = 0; i < BLADES; i++) {
    const a = time * 3.1 + i * 2.094, m = blades[i]; m.visible = !vitals.dead;
    m.position.set(vitals.position.x + Math.sin(a) * 1.75, 1 + vitals.position.y + Math.sin(time * 4 + i) * 0.1, vitals.position.z + Math.cos(a) * 1.75); m.rotation.set(0, a + Math.PI / 2, 0.5);
    if (cut && !vitals.dead) for (const f of foes) if (f.targetable && Math.hypot(f.position.x - m.position.x, f.position.z - m.position.z) < f.def.radius + 0.55) { wound(f, base * 0.24, Math.sin(a), Math.cos(a), 0.6); sparks(m.position.x, 1.1, m.position.z, 3, 0x9fd8ff, 2.5); }
  }
}
export function restAbilities() { active.clear(); pyres.length = 0; for (const b of blades) b.visible = false; for (const s of souls) s.mesh.visible = false; for (const b of bolts) b.mesh.visible = false; might.lastStand = false; might.leech = 0; }
