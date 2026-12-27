import * as THREE from 'three';
import { scene } from './world.js';
import { vitals, healHero } from './combat.js';
import { interactables, resolveCollisions } from './ground.js';
import { sparks, mote } from './effects.js';
import { RARITY, forgeItem, rollRarity } from './items.js';
import { packSize } from './save.js';
import { showToast } from './hud.js';
import { playSound } from './audio.js';

// What falls on the floor. Materials and life fly to you; gear waits under a beam in its rarity's colour.
const ORBS = 34, GEAR = 6, ORB_HEAL = 0.12;
const LOOKS = { iron: 0xb8c6da, stone: 0x7f9cd0, ember: 0xff8a2a, heart: 0x4fe39a, life: 0xff2f28 };
const orbs = [], gear = [], spot = new THREE.Vector3();
let time = 0;

/** What this run has gathered so far. Lost on death, kept if you extract. */
export const pack = { bag: { iron: 0, stone: 0, ember: 0, heart: 0 }, items: [], xp: 0, slain: 0, kills: {} };
export function emptyPack() { for (const k in pack.bag) pack.bag[k] = 0; pack.items.length = 0; pack.xp = 0; pack.slain = 0; pack.kills = {}; }

const beamMaterial = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { tint: { value: new THREE.Color() }, t: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 u; uniform vec3 tint; uniform float t; void main(){ float a = pow(1.0 - u.y, 1.6) * (0.55 + 0.15 * sin(u.y * 22.0 - t * 5.0)); gl_FragColor = vec4(tint * a, a);\n#include <colorspace_fragment>\n}' });

export function initLoot() {
  const shard = new THREE.OctahedronGeometry(0.13); shard.scale(0.75, 1.2, 0.75); const life = new THREE.IcosahedronGeometry(0.13, 1), mats = {};
  for (const k in LOOKS) mats[k] = new THREE.MeshBasicMaterial({ color: LOOKS[k], toneMapped: false });
  for (let i = 0; i < ORBS; i++) { const mesh = new THREE.Mesh(shard, mats.iron); mesh.visible = false; scene.add(mesh); orbs.push({ mesh, kind: 'iron', age: 0, vx: 0, vy: 0, vz: 0, shard, life, mats }); }
  const tube = new THREE.CylinderGeometry(0.1, 0.26, 5, 12, 1, true).translate(0, 2.5, 0), token = new THREE.OctahedronGeometry(0.24);
  for (let i = 0; i < GEAR; i++) {
    const beam = new THREE.Mesh(tube, beamMaterial()), gem = new THREE.Mesh(token, new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.25, emissiveIntensity: 1.2 }));
    beam.visible = gem.visible = false; beam.renderOrder = 6; gem.castShadow = true; scene.add(beam, gem);
    const g = { beam, gem, item: null }; g.prompt = { x: 0, z: 0, range: 1.5, on: false, label: () => (!g.item ? '' : pack.items.length >= packSize() ? (worst(g.item) ? `Pack full. Swap ${worst(g.item).name} for ${g.item.name}` : `Pack full. Leave ${g.item.name}`) : `Take ${g.item.name}`), use: () => take(g) };
    interactables.push(g.prompt); gear.push(g);
  }
}

function throwOrb(kind, x, z) {
  const o = orbs.find((k) => !k.mesh.visible); if (!o) { if (kind !== 'life') pack.bag[kind]++; return; }
  const a = Math.random() * 6.28, f = 1 + Math.random() * 2.2;
  o.kind = kind; o.age = 0; o.vx = Math.cos(a) * f; o.vz = Math.sin(a) * f; o.vy = 4 + Math.random() * 2; o.mesh.geometry = kind === 'life' ? o.life : o.shard; o.mesh.material = o.mats[kind];
  o.mesh.position.set(x, 0.8, z); o.mesh.visible = true;
}
export function dropMaterials(x, z, bag) { for (const [kind, n] of Object.entries(bag)) for (let i = 0; i < n; i++) throwOrb(kind, x, z); }
export function dropLife(x, z, n = 1) { for (let i = 0; i < n; i++) throwOrb('life', x, z); }
export function dropGear(x, z, item) {
  const g = gear.find((k) => !k.item) || gear.reduce((a, b) => (a.item.rarity <= b.item.rarity ? a : b)), look = RARITY[item.rarity];
  const a = Math.random() * 6.28; spot.set(x + Math.cos(a) * 1.1, 0, z + Math.sin(a) * 1.1); resolveCollisions(spot, 0.45);
  g.item = item; g.gem.material.color.setHex(look.hex); g.gem.material.emissive.setHex(look.hex); g.beam.material.uniforms.tint.value.setHex(look.hex);
  g.gem.position.set(spot.x, 0.7, spot.z); g.beam.position.set(spot.x, 0, spot.z); g.beam.scale.set(1 + item.rarity * 0.25, 0.6 + item.rarity * 0.25, 1 + item.rarity * 0.25);
  g.gem.visible = g.beam.visible = true; g.prompt.x = spot.x; g.prompt.z = spot.z; g.prompt.on = true;
  playSound(item.rarity > 1 ? 'epic' : 'drop');
}
/** What an ordinary foe leaves. Lean on purpose: chests, elites and the boss are where gear comes from. */
export function dropFrom(foe, depth, { favour = '', luck = 0, bags = 1 } = {}) {
  const { x, z } = foe.position, elite = !!foe.trait, big = foe.def.mini;
  if (Math.random() < foe.def.orb) dropLife(x, z, big ? 3 : 1);
  if (foe.minion) return;
  const bag = { iron: 0, stone: 0, ember: 0 };
  if (Math.random() < 0.28) bag.iron = 1; if (Math.random() < 0.22) bag.stone = 1; if (Math.random() < 0.03 + depth * 0.006) bag.ember = 1;
  if (elite) { bag.iron += 2; bag.stone += 2; if (Math.random() < 0.35) bag.ember++; } if (big) { bag.iron += 5; bag.stone += 5; bag.ember += 2; }
  for (const k in bag) bag[k] *= bags;
  dropMaterials(x, z, bag);
  if (Math.random() < (big ? 1 : elite ? 0.22 : 0.022)) dropGear(x, z, forgeItem(depth, rollRarity((elite ? 1 : 0) + (big ? 2.5 : 0) + luck + depth * 0.25), { favour }));
}

/** What a full pack would give up for this find: its poorest piece, if that is no better. */
function worst(item) { const w = pack.items.reduce((a, b) => (b.rarity < a.rarity ? b : a), pack.items[0]); return w && w.rarity <= item.rarity ? w : null; }
function clear(g) { g.item = null; g.gem.visible = g.beam.visible = g.prompt.on = false; }
function take(g) {
  if (!g.item) return; const full = pack.items.length >= packSize(), out = full ? worst(g.item) : null; if (full && !out) { playSound('deny'); return; }
  if (out) pack.items.splice(pack.items.indexOf(out), 1);
  pack.items.push(g.item); showToast(g.item.name, RARITY[g.item.rarity].color); sparks(g.prompt.x, 0.8, g.prompt.z, 16, RARITY[g.item.rarity].hex, 4); playSound('take'); clear(g); if (out) dropGear(g.prompt.x, g.prompt.z, out);
}
export function clearLoot() { for (const o of orbs) o.mesh.visible = false; for (const g of gear) clear(g); }

export function updateLoot(dt) {
  time += dt;
  for (const o of orbs) {
    if (!o.mesh.visible) continue;
    const p = o.mesh.position, dx = vitals.position.x - p.x, dz = vitals.position.z - p.z, d = Math.hypot(dx, dz); o.age += dt;
    if (o.vy !== 0) { o.vy -= 14 * dt; p.x += o.vx * dt; p.z += o.vz * dt; p.y += o.vy * dt; if (p.y < 0.35) { p.y = 0.35; o.vy = 0; spot.copy(p); resolveCollisions(spot, 0.15); p.x = spot.x; p.z = spot.z; } }
    else p.y = 0.45 + Math.sin(time * 4 + p.x) * 0.08;
    o.mesh.rotation.y = time * 2.4;
    const wanted = o.kind !== 'life' || vitals.hp < vitals.max;
    if (d < 3 && o.age > 0.5 && wanted && !vitals.dead) { o.vy = 0; const k = Math.min(1, dt * 10 / Math.max(d, 0.3)); p.x += dx * k; p.z += dz * k; }
    if (d < 0.6 && o.age > 0.4 && wanted && !vitals.dead) {
      o.mesh.visible = false;
      if (o.kind === 'life') { healHero(vitals.max * ORB_HEAL); sparks(p.x, 0.9, p.z, 10, 0xff3a30, 2.5); playSound('heal'); } else { pack.bag[o.kind]++; playSound('coin'); }
    } else if (o.kind === 'life' && o.age > 18) o.mesh.visible = false;
  }
  for (const g of gear) {
    if (!g.item) continue;
    g.gem.rotation.y = time * 1.6; g.gem.position.y = 0.72 + Math.sin(time * 2.2) * 0.1; g.beam.material.uniforms.t.value = time;
    if (g.item.rarity > 1 && Math.random() < dt * 8) mote(g.prompt.x, 0.4, g.prompt.z, RARITY[g.item.rarity].hex);
  }
}
