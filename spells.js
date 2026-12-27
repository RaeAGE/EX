import * as THREE from 'three';
import { scene, shakeCamera } from './world.js';
import { foes, vitals, might, hooks, strikeFoe, strikeCircle, nearestFoe, hitStop, wound } from './combat.js';
import { resolveCollisions } from './ground.js';
import { flourish, column, warnCircle } from './hazards.js';
import { crackFloor } from './trail.js';
import { sparks, dust, mote } from './effects.js';
import { playSound } from './audio.js';

// The Cinder Mage's fire: bolts from the staff, and three spells paid for with mana.
export const SPELLS = [
  { id: 'wave', name: 'Flame Wave', cost: 30, text: 'A wall of fire rolls out in front of you.', move: { clip: 'h_push', rate: 1, from: 0, fire: 0.13, next: 0.3, end: 0.4, reach: 5, cast: 'wave', color: 0xff7a1a } },
  { id: 'meteor', name: 'Meteor', cost: 45, text: 'A burning rock falls on the nearest foe.', move: { clip: 'h_call', rate: 2.7, from: 0.62, fire: 1.95, next: 2.15, end: 2.6, reach: 9, cast: 'meteor', color: 0xff7a1a } },
  { id: 'ward', name: 'Fire Shield', cost: 35, text: 'Halves damage and burns whoever comes close.', move: { clip: 'h_call', rate: 2.3, from: 1.75, fire: 2.3, next: 2.45, end: 2.8, reach: 3, cast: 'ward', color: 0xffa040 } },
];
export const mana = { now: 100, max: 100, on: false, denied: 0 };
const REGEN = 7, PER_BOLT = 4, WARD_TIME = 7, WAVE_REACH = 6.2, WAVE_ARC = 1.9, FALL = 0.62;
const WAVE = { damage: 40, knock: 7, stagger: 30, heavy: true, color: 0xff7a1a, sound: 'burn' }, ROCK = { damage: 96, knock: 9, stagger: 60, heavy: true, color: 0xff8a2a, sound: 'burn' };
const bolts = [], struck = new Set(), probe = new THREE.Vector3(), back = new THREE.Vector3(), clock = { value: 0 };
const wave = { mesh: null, age: 9, yaw: 0, x: 0, z: 0 }, rock = { mesh: null, stone: null, age: 9, x: 0, z: 0, burn: 0, tick: 0 }, ward = { mesh: null, left: 0, tick: 0 };

const NOISE = `float h(vec2 s){ return fract(sin(dot(s, vec2(41.3, 289.1))) * 43758.5); }
  float n(vec2 s){ vec2 i = floor(s), f = fract(s); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  vec3 fire(float k){ return mix(mix(vec3(0.5, 0.04, 0.0), vec3(1.0, 0.32, 0.04), smoothstep(0.0, 0.45, k)), vec3(1.0, 0.8, 0.36), smoothstep(0.55, 1.05, k)); }`;
const flame = (body, side = THREE.FrontSide) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side, uniforms: { time: clock, t: { value: 0 } },
  vertexShader: 'varying vec2 u; varying float rim; void main(){ u = uv; vec4 p = modelViewMatrix * vec4(position, 1.0); rim = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec2 u; varying float rim; uniform float time, t; ${NOISE} void main(){ ${body}
#include <colorspace_fragment>
}`,
});

export function initSpells() {
  // A bolt is a teardrop of fire: round at the front, ragged at the tail.
  const shape = []; for (let i = 0; i <= 12; i++) { const f = i / 12; shape.push(new THREE.Vector2(0.001 + 0.17 * Math.sin(Math.PI * Math.min(1, f ** 0.55)) * (1 - f * 0.35), 0.17 - f * 0.95)); }
  const drop = new THREE.LatheGeometry(shape, 20).rotateX(Math.PI / 2);
  const burning = flame('float tail = 1.0 - u.y; float k = n(vec2(u.x * 8.0, u.y * 4.0 + time * 10.0)) * 0.6 + n(vec2(u.x * 17.0, u.y * 8.0 + time * 16.0)) * 0.4; float a = smoothstep(0.05, 0.5, tail * 1.3 - 0.12 + (k - 0.5) * 1.3); gl_FragColor = vec4(fire(tail * 1.15 - 0.12 - rim * 0.5 + (k - 0.5) * 0.9), a * (1.0 - rim * 0.45));');
  for (let i = 0; i < 9; i++) { const mesh = new THREE.Mesh(drop, burning); mesh.visible = false; mesh.renderOrder = 7; scene.add(mesh); bolts.push({ mesh, yaw: 0, age: 0, blow: null, target: null, trail: 0, size: 1 }); }
  const wall = new THREE.CylinderGeometry(1.06, 1, 1, 48, 6, true, -WAVE_ARC / 2, WAVE_ARC).translate(0, 0.5, 0);
  wave.mesh = new THREE.Mesh(wall, flame('float k = n(vec2(u.x * 16.0, u.y * 2.6 - time * 5.0)) * 0.62 + n(vec2(u.x * 38.0, u.y * 5.0 - time * 8.0)) * 0.38; float edge = smoothstep(0.0, 0.14, u.x) * smoothstep(1.0, 0.86, u.x); float a = smoothstep(0.0, 0.42, 1.02 - u.y * 1.1 + (k - 0.62) * 1.3) * edge * smoothstep(1.0, 0.6, t); gl_FragColor = vec4(fire((1.0 - u.y) * 1.0 + (k - 0.5) * 1.0 - t * 0.2), a);', THREE.DoubleSide));
  rock.mesh = new THREE.Group(); const lump = new THREE.IcosahedronGeometry(0.5, 4), P = lump.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i) * 7, y = P.getY(i) * 7, z = P.getZ(i) * 7, k = 0.9 + 0.1 * Math.sin(x * 1.3 + y) + 0.09 * Math.sin(y * 1.9 - z * 1.4) + 0.05 * Math.sin(z * 3.1 + x * 2.3); P.setXYZ(i, P.getX(i) * k, P.getY(i) * k, P.getZ(i) * k); } lump.computeVertexNormals();
  rock.stone = new THREE.Mesh(lump, new THREE.ShaderMaterial({ // black crust with molten seams
    uniforms: { time: clock }, vertexShader: 'varying vec3 o, w; void main(){ o = position; w = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 o, w; uniform float time; ${NOISE} void main(){ float a = n(o.xy * 7.0 + o.z * 5.0), b = n(o.yz * 7.0 - o.x * 5.0 + 9.0), seam = 1.0 - smoothstep(0.0, 0.13, abs(a - b)); float lit = 0.35 + 0.65 * max(0.0, dot(w, normalize(vec3(0.3, 1.0, 0.2)))); vec3 c = mix(vec3(0.055, 0.03, 0.025) * lit * (0.6 + a), fire(0.55 + 0.35 * b), seam); gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}` }));
  const tail = new THREE.Mesh(drop, burning); tail.scale.set(3.7, 3.7, 4.4); tail.position.z = -0.35; rock.mesh.add(rock.stone, tail);
  ward.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), flame('float k = n(vec2(u.x * 14.0, u.y * 7.0 - time * 1.6)) * 0.6 + n(vec2(u.x * 30.0, u.y * 13.0 - time * 2.6)) * 0.4; float a = (pow(rim, 1.5) * 1.1 + smoothstep(0.46, 0.7, k) * 0.6) * smoothstep(0.0, 0.25, t) * (0.72 + 0.28 * sin(time * 5.0)); gl_FragColor = vec4(fire(0.34 + rim * 0.2 + (k - 0.5) * 0.9), a * 0.8);'));
  for (const m of [wave.mesh, rock.mesh, ward.mesh]) { m.visible = false; m.traverse((o) => { o.frustumCulled = false; o.renderOrder = 7; }); scene.add(m); }
}

/** Whether this hero has mana, and a full measure of it. Puts out anything still burning. */
export function resetMana(on) { mana.on = on; mana.now = mana.max; clearSpells(); }
export function clearSpells() { for (const b of bolts) b.mesh.visible = false; wave.age = rock.age = 9; rock.burn = ward.left = 0; vitals.ward = 1; if (wave.mesh) wave.mesh.visible = rock.mesh.visible = ward.mesh.visible = false; }

/** Pays for a spell and returns its move, or null when there isn't enough mana. */
export function beginSpell(i) {
  if (!mana.on) return null;
  const s = SPELLS[i]; if (mana.now < s.cost) { mana.denied = 0.4; playSound('fizzle'); return null; }
  mana.now -= s.cost; return s.move;
}

/** Sends a bolt of fire from x,y,z. It bends a little toward whoever is ahead. */
export function fireBolt(x, y, z, yaw, blow) {
  const b = bolts.find((k) => !k.mesh.visible); if (!b) return;
  Object.assign(b, { yaw, age: 0, blow, trail: 0, size: blow.size || 1, target: nearestFoe(x, z, 13, yaw, 1.1) });
  b.mesh.position.set(x, y, z); b.mesh.rotation.y = yaw; b.mesh.scale.setScalar(b.size); b.mesh.visible = true;
  sparks(x, y, z, 7, 0xffa040, 3); playSound(blow.splash ? 'bigbolt' : 'firebolt');
}

export function castSpell(id, x, z, yaw) {
  if (id === 'wave') { Object.assign(wave, { age: 0, yaw, x, z }); wave.mesh.visible = true; struck.clear(); playSound('flamewave'); shakeCamera(0.07); dust(x, z, Math.sin(yaw), Math.cos(yaw), 6); } else if (id === 'meteor') {
    const foe = nearestFoe(x, z, 10, yaw, 6.3); rock.x = foe ? foe.position.x : x + Math.sin(yaw) * 4; rock.z = foe ? foe.position.z : z + Math.cos(yaw) * 4;
    rock.age = 0; rock.burn = 0; rock.mesh.visible = true; warnCircle(rock.x, rock.z, 2.5, FALL, null); playSound('meteorfall');
  } else { ward.left = WARD_TIME; ward.tick = 0; ward.mesh.visible = true; flourish(x, z, 3, 0xffa040); sparks(x, 1, z, 24, 0xffa040, 5); playSound('ward'); }
}

function burst(b) {
  const p = b.mesh.position; b.mesh.visible = false; sparks(p.x, p.y, p.z, b.blow.splash ? 22 : 11, 0xffa040, b.blow.splash ? 6 : 4);
  if (b.blow.splash) { flourish(p.x, p.z, b.blow.splash * 1.4, 0xff8a2a, 0.35); for (let i = 0; i < 7; i++) mote(p.x + Math.random() - 0.5, 0.4 + Math.random(), p.z + Math.random() - 0.5, 0xff7a1a, 0.42); shakeCamera(0.07); struck.clear(); strikeCircle(p.x, p.z, b.blow.splash, b.blow, struck); }
  playSound(b.blow.splash ? 'boltburst' : 'bolthit');
}

function updateBolts(dt) {
  for (const b of bolts) {
    if (!b.mesh.visible) continue;
    const p = b.mesh.position; b.age += dt;
    if (b.target && b.target.targetable) { const want = Math.atan2(b.target.position.x - p.x, b.target.position.z - p.z), gap = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)); if (Math.abs(gap) < 1.4) b.yaw += THREE.MathUtils.clamp(gap, -3.2 * dt, 3.2 * dt); }
    p.x += Math.sin(b.yaw) * 15.5 * dt; p.z += Math.cos(b.yaw) * 15.5 * dt; b.mesh.rotation.y = b.yaw; b.mesh.rotation.z += dt * 9;
    if ((b.trail -= dt) <= 0) { b.trail = 0.028; mote(p.x - Math.sin(b.yaw) * 0.4, p.y, p.z - Math.cos(b.yaw) * 0.4, 0xff7a1a, 0.16 * b.size); }
    let hit = null; for (const f of foes) if (f.targetable && Math.hypot(f.position.x - p.x, f.position.z - p.z) < f.def.radius + 0.2 * b.size) { hit = f; break; }
    if (hit) { mana.now = Math.min(mana.max, mana.now + PER_BOLT); if (!b.blow.splash) strikeFoe(hit, b.blow, Math.sin(b.yaw), Math.cos(b.yaw)); burst(b); continue; }
    probe.set(p.x, 0, p.z); resolveCollisions(probe, 0.08); if (Math.hypot(probe.x - p.x, probe.z - p.z) > 0.04 || b.age > 0.95) burst(b);
  }
}

export function updateSpells(dt) {
  clock.value += dt; if (mana.denied > 0) mana.denied -= dt;
  if (!mana.on) return;
  if (!vitals.dead) mana.now = Math.min(mana.max, mana.now + REGEN * dt);
  updateBolts(dt);
  if (wave.age < 1) {
    wave.age += dt / 0.62; const f = Math.min(1, wave.age), front = 0.7 + (WAVE_REACH - 0.7) * (1 - (1 - f) ** 1.7), m = wave.mesh;
    m.position.set(wave.x, 0, wave.z); m.rotation.y = wave.yaw; m.scale.set(front, 1.5 + f * 0.9, front); m.material.uniforms.t.value = f; m.visible = f < 1;
    for (const foe of foes) {
      if (!foe.targetable || struck.has(foe)) continue; const dx = foe.position.x - wave.x, dz = foe.position.z - wave.z, d = Math.hypot(dx, dz) || 1e-4, gap = Math.atan2(dx, dz) - wave.yaw;
      if (d - foe.def.radius < front && Math.abs(Math.atan2(Math.sin(gap), Math.cos(gap))) < WAVE_ARC / 2 + Math.atan2(foe.def.radius, d)) { struck.add(foe); strikeFoe(foe, WAVE, dx / d, dz / d); }
    }
    for (let i = 0; i < 2; i++) { const a = wave.yaw + (Math.random() - 0.5) * WAVE_ARC; mote(wave.x + Math.sin(a) * front, 0.3 + Math.random(), wave.z + Math.cos(a) * front, 0xff8a2a, 0.13); }
  }
  if (rock.age < 1) {
    rock.age += dt / FALL; const left = 1 - Math.min(1, rock.age); rock.mesh.position.set(rock.x - 5 * left, 0.35 + 12 * left, rock.z - 3 * left); back.set(rock.x, 0.35, rock.z); if (left > 0) rock.mesh.lookAt(back);
    rock.stone.rotation.x += dt * 7; mote(rock.mesh.position.x, rock.mesh.position.y, rock.mesh.position.z, 0xff7a1a, 0.4);
    if (left <= 0) {
      rock.mesh.visible = false; rock.burn = 2.4; rock.tick = 0.4; struck.clear(); strikeCircle(rock.x, rock.z, 2.5, ROCK, struck); crackFloor(rock.x, rock.z, 5.4, 0xff6a14); column(rock.x, rock.z, 1.7, 0xff6a14); flourish(rock.x, rock.z, 4.4, 0xffb060);
      sparks(rock.x, 0.4, rock.z, 40, 0xffa040, 9); dust(rock.x, rock.z, 0, 0, 14); shakeCamera(0.3); hitStop(0.07); playSound('meteorhit');
    }
  }
  if (rock.burn > 0) { // the ground keeps burning
    rock.burn -= dt; if ((rock.tick -= dt) <= 0) { rock.tick = 0.4; const a = Math.random() * 6.28, r = Math.random() * 1.6; column(rock.x + Math.cos(a) * r, rock.z + Math.sin(a) * r, 0.5, 0xff6a14); for (const f of foes) if (f.targetable && Math.hypot(f.position.x - rock.x, f.position.z - rock.z) < 2.3 + f.def.radius) wound(f, 7 * might.damage, 0, 0, 0, 'burn'); }
  }
  ward.mesh.visible = ward.left > 0; vitals.ward = ward.left > 0 ? 0.5 : 1;
  if (ward.left > 0) {
    ward.left -= dt; const { x, y, z } = vitals.position, s = Math.min(1, (WARD_TIME - ward.left) * 6); ward.mesh.position.set(x, y + 0.98, z); ward.mesh.scale.set(1.02 * s, 1.2 * s, 1.02 * s); ward.mesh.material.uniforms.t.value = Math.min(1, ward.left);
    if (Math.random() < dt * 22) { const a = Math.random() * 6.28; mote(x + Math.cos(a), 0.2 + Math.random() * 1.6, z + Math.sin(a), 0xffa040, 0.1); }
    if ((ward.tick -= dt) <= 0) { ward.tick = 0.5; for (const f of foes) { const dx = f.position.x - x, dz = f.position.z - z, d = Math.hypot(dx, dz) || 1; if (f.targetable && d < 1.9 + f.def.radius) { wound(f, 9 * might.damage, dx / d, dz / d, 1.5, 'burn'); sparks(f.position.x, 1, f.position.z, 4, 0xffa040, 3); } } }
  }
}
hooks.onStruck = () => { if (ward.left > 0) { playSound('wardhit'); flourish(vitals.position.x, vitals.position.z, 2.2, 0xffa040, 0.3); } };
