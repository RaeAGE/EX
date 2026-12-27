import * as THREE from 'three';
import { scene } from './world.js';
import { hurtHero, vitals, woundCircle } from './combat.js';
import { sparks, dust, mote } from './effects.js';
import { shakeCamera } from './world.js';
import { resolveCollisions } from './ground.js';
import { playSound } from './audio.js';

// Danger drawn on the floor (warning shapes, shockwaves, venom pools) and things that fly.
const MARKS = 60, BOLTS = 8, PILLARS = 44, SHOTS = 16, RING = 2, CONE = 1, LINE = 4;
const marks = [], bolts = [], pillars = [], shots = [], probe = new THREE.Vector3();
let goo, silk;
const GRAVE = 0x33ff73, FLAME = 0xff6a14;

const markMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  uniforms: { mode: { value: 0 }, t: { value: 0 }, fade: { value: 1 }, arc: { value: 1 }, tint: { value: new THREE.Color() } },
  vertexShader: 'varying vec2 p; void main(){ p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 p; uniform float mode, t, fade, arc; uniform vec3 tint;
    void main() {
      float r = length(p), a = 0.0;
      if (mode > 3.5) { // a lane: edges plus a fill that runs down it
        float edge = max(smoothstep(0.8, 0.95, abs(p.x)), smoothstep(0.985, 0.995, abs(p.y))), along = 0.5 - p.y * 0.5;
        gl_FragColor = vec4(tint, (0.1 + edge * 0.6 + step(along, t) * 0.24) * fade);
        #include <colorspace_fragment>
        return;
      }
      if (mode < 1.5) { // warning: outline plus a fill that grows until the blow lands
        float gap = mode > 0.5 ? abs(atan(p.x, -p.y)) - arc : -1.0;
        if (r > 1.0 || gap > 0.0) discard;
        float rim = smoothstep(0.93, 0.98, r) + (mode > 0.5 ? smoothstep(-0.05, -0.02, gap) : 0.0);
        a = 0.1 + min(rim, 1.0) * 0.62 + step(r, t) * 0.2 + smoothstep(t - 0.07, t, r) * step(r, t) * 0.4;
      } else if (mode < 2.5) { // shockwave: a bright band at radius t
        a = smoothstep(t - 0.2, t - 0.015, r) * (1.0 - smoothstep(t, t + 0.012, r));
      } else { // venom pool
        float w = r + 0.09 * sin(atan(p.y, p.x) * 5.0 + 1.0) + 0.05 * sin(atan(p.y, p.x) * 11.0 + t * 2.0);
        a = (1.0 - smoothstep(0.72, 0.8, w)) * (0.5 + 0.3 * smoothstep(0.5, 0.75, w) + 0.1 * sin(p.x * 14.0 + t * 3.0) * sin(p.y * 13.0 - t * 2.0));
      }
      gl_FragColor = vec4(tint, a * fade);
      #include <colorspace_fragment>
    }`,
});

export function initHazards() {
  const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  for (let i = 0; i < MARKS; i++) {
    const mesh = new THREE.Mesh(flat, markMaterial());
    mesh.visible = false; mesh.renderOrder = 3; mesh.position.y = 0.05 + i * 0.0004;
    scene.add(mesh); marks.push({ mesh, kind: '', age: 0, life: 1, radius: 1, owner: null, hit: false, damage: 0, tick: 0 });
  }
  goo = new THREE.MeshBasicMaterial({ color: 0x9dff3c, toneMapped: false });
  silk = new THREE.MeshBasicMaterial({ color: 0xe6f2ea });
  for (let i = 0; i < BOLTS; i++) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), goo);
    mesh.visible = false; scene.add(mesh); bolts.push({ mesh, vx: 0, vz: 0, vy: 0, damage: 0, trail: 0 });
  }
  // Arrows and soul bolts share a pool; `homing` ones are drawn as a ball of fire.
  const shaft = new THREE.CylinderGeometry(0.016, 0.016, 0.95, 5).rotateX(Math.PI / 2), ball = new THREE.IcosahedronGeometry(0.17, 1);
  for (let i = 0; i < SHOTS; i++) {
    const mesh = new THREE.Mesh(shaft, new THREE.MeshBasicMaterial({ toneMapped: false })); mesh.visible = false; scene.add(mesh);
    shots.push({ mesh, shaft, ball, vx: 0, vz: 0, speed: 0, damage: 0, homing: 0, age: 0, trail: 0, owner: null, color: 0 });
  }
  // A column of grave-fire: open cone, bright at the foot.
  const column = new THREE.CylinderGeometry(0.42, 1, 3.4, 18, 1, true).translate(0, 1.7, 0);
  for (let i = 0; i < PILLARS; i++) {
    const mesh = new THREE.Mesh(column, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, tint: { value: new THREE.Color() } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 u; uniform float t; uniform vec3 tint;
        void main() {
          float n = sin(u.x * 31.4 + u.y * 7.0 - t * 21.0) * 0.5 + sin(u.x * 69.1 - u.y * 11.0 + t * 27.0) * 0.3 + sin(u.x * 12.6 + u.y * 17.0 - t * 34.0) * 0.4;
          float tongue = smoothstep(0.0, 0.55, 1.0 - u.y * 1.25 + n * 0.42 - t * 0.35); // ragged tops, like fire
          float a = tongue * smoothstep(0.0, 0.1, u.y) * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.5, t);
          float heat = tongue * (1.0 - u.y) * (1.0 - t * 0.6);
          gl_FragColor = vec4(mix(tint * 0.24, tint + vec3(0.1), smoothstep(0.1, 0.75, heat)) * a, a);
          #include <colorspace_fragment>
        }` }));
    mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh); pillars.push({ mesh, delay: 0, age: 9, radius: 1, damage: 0, hit: false, color: GRAVE, friendly: false });
  }
}

function mark(kind, mode, x, z, radius, yaw, life, color, owner) {
  const m = marks.find((k) => !k.mesh.visible) || marks[0];
  Object.assign(m, { kind, age: 0, life, radius, owner, hit: false, tick: 0 });
  m.mesh.position.x = x; m.mesh.position.z = z; m.mesh.rotation.y = yaw; m.mesh.scale.set(radius, 1, radius);
  const u = m.mesh.material.uniforms;
  u.mode.value = mode; u.t.value = 0; u.fade.value = 1; u.tint.value.setHex(color);
  m.mesh.visible = true;
  return m;
}

/** Warns about a circular blow landing in `time` seconds. */
export function warnCircle(x, z, radius, time, owner) { return mark('warn', 0, x, z, radius, 0, time, owner === null ? 0xffa030 : 0xff2a12, owner); }
/** Warns about a sweep. `arc` is its full angle. */
export function warnCone(x, z, radius, yaw, arc, time, owner) {
  const m = mark('warn', CONE, x, z, radius, yaw, time, 0xff2a12, owner);
  m.mesh.material.uniforms.arc.value = arc / 2;
  return m;
}
/** A ring that runs along the floor. Jump over it or roll through it. */
export function shockwave(x, z, radius, damage, owner) { mark('ring', RING, x, z, radius, 0, Math.max(0.75, radius * 0.085), (owner && owner.def.tint) || 0x7dffb0, owner).damage = damage; }
export function venomPool(x, z, burning = false) { mark('pool', 3, x, z, burning ? 1.35 : 1.15, Math.random() * 6, burning ? 3.2 : 4.5, burning ? 0xff5a10 : 0x7ed321, null); }
/** Webbing: whoever stands in it can barely walk. Rolling still works. */
export function webPool(x, z) { mark('web', 3, x, z, 1.55, Math.random() * 6, 6, 0xaec6bd, null); }
/** A harmless ring that spreads across the floor. */
export function flourish(x, z, radius, color, life = 0.45) { mark('show', RING, x, z, radius, 0, life, color, null); }
/** Warns about a lane `length` long and `width` wide starting at x,z. */
export function warnLine(x, z, yaw, length, width, time, owner) {
  const m = mark('warn', LINE, x + Math.sin(yaw) * length / 2, z + Math.cos(yaw) * length / 2, 1, yaw, time, 0xff2a12, owner);
  m.mesh.scale.set(width / 2, 1, length / 2);
  return m;
}

/** Fires an arrow, or a soul bolt that steers when `homing` is above 0. */
export function shoot(x, y, z, yaw, speed, damage, { homing = 0, owner = null, color = 0xffc070 } = {}) {
  const s = shots.find((k) => !k.mesh.visible); if (!s) return;
  Object.assign(s, { vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, speed, damage, homing, owner, color, age: 0, trail: 0 });
  s.mesh.geometry = homing ? s.ball : s.shaft; s.mesh.material.color.setHex(color);
  s.mesh.position.set(x, y, z); s.mesh.rotation.y = yaw; s.mesh.visible = true;
}

/** An explosion. It hurts everyone near it, monsters included. */
export function blast(x, z, radius, damage, foeDamage, color = FLAME) {
  column(x, z, radius * 0.6, color); flourish(x, z, radius * 1.25, color);
  sparks(x, 0.5, z, 24, color, 7); dust(x, z, 0, 0, 8); shakeCamera(0.16); playSound('blast');
  if (damage && Math.hypot(vitals.position.x - x, vitals.position.z - z) < radius + 0.25) hurtHero(damage, x, z, { knock: 7, heavy: true });
  if (foeDamage) woundCircle(x, z, radius, foeDamage, 6);
}
/** A pillar of fire that is only for show. */
export function column(x, z, radius, color) {
  const p = pillars.find((k) => !k.mesh.visible && k.delay <= 0); if (!p) return;
  Object.assign(p, { delay: 0, age: 0, radius, damage: 0, hit: true }); p.mesh.material.uniforms.tint.value.setHex(color); p.mesh.material.uniforms.t.value = 0;
  p.mesh.position.set(x, 0, z); p.mesh.scale.set(radius, 1, radius); p.mesh.visible = true;
}

/** Lobs venom so it comes down on tx,tz. */
export function spit(x, y, z, tx, tz, damage, web = false) {
  const b = bolts.find((k) => !k.mesh.visible); if (!b) return;
  const time = Math.max(0.35, Math.hypot(tx - x, tz - z) / 9);
  b.mesh.position.set(x, y, z); b.mesh.visible = true;
  b.vx = (tx - x) / time; b.vz = (tz - z) / time; b.vy = (0.1 - y + 5.5 * time * time) / time; b.damage = damage; b.trail = 0; b.web = web; b.color = web ? 0xe6f2ea : 0x7ed321; b.mesh.material = web ? silk : goo;
}

/** Grave-fire bursts out of the floor at x,z after `delay`. */
export function eruption(x, z, radius, damage, delay, owner) {
  const p = pillars.find((k) => !k.mesh.visible && k.delay <= 0); if (!p) return;
  warnCircle(x, z, radius, delay, owner);
  p.color = (owner && owner.def.tint) || GRAVE; p.mesh.material.uniforms.tint.value.setHex(p.color); p.delay = delay; p.age = 0; p.radius = radius; p.damage = damage; p.hit = false;
  p.mesh.position.set(x, 0, z); p.mesh.scale.set(radius, 1, radius);
}

/** Removes an attacker's warnings when it is interrupted. */
export function cancelWarnings(owner) { for (const m of marks) if (m.owner === owner && m.kind === 'warn') m.mesh.visible = false; }

export function clearHazards() {
  for (const m of marks) m.mesh.visible = false;
  for (const b of bolts) b.mesh.visible = false;
  for (const s of shots) s.mesh.visible = false;
  for (const p of pillars) { p.mesh.visible = false; p.delay = 0; }
}

export function updateHazards(dt) {
  const hx = vitals.position.x, hz = vitals.position.z;
  for (const m of marks) {
    if (!m.mesh.visible) continue;
    m.age += dt;
    const f = m.age / m.life, u = m.mesh.material.uniforms, d = Math.hypot(hx - m.mesh.position.x, hz - m.mesh.position.z);
    if (f >= 1) { m.mesh.visible = false; continue; }
    if (m.kind === 'warn') u.t.value = f;
    else if (m.kind === 'show') { u.t.value = 1 - (1 - f) ** 2; u.fade.value = 1 - f; }
    else if (m.kind === 'ring') {
      u.t.value = f; u.fade.value = 1 - f * f;
      if (!m.hit && Math.abs(d - f * m.radius) < 0.45) { m.hit = hurtHero(m.damage, m.mesh.position.x, m.mesh.position.z, { knock: 5, low: true }) !== 'missed'; }
    } else {
      u.t.value = m.age; u.fade.value = Math.min(1, m.age * 5, (m.life - m.age) * 1.5);
      if (d < m.radius * 0.8 && vitals.position.y < 0.3 && !vitals.safe) { if (m.kind === 'web') vitals.slow = 0.15; else vitals.poison = Math.max(vitals.poison, 0.6); }
    }
  }
  for (const b of bolts) {
    if (!b.mesh.visible) continue;
    const p = b.mesh.position;
    b.vy -= 11 * dt; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
    const near = Math.hypot(hx - p.x, hz - p.z) < 0.55 && Math.abs(p.y - vitals.position.y - 0.9) < 0.95;
    if ((b.trail -= dt) <= 0) { b.trail = 0.04; sparks(p.x, p.y, p.z, 1, b.color, 0.6); }
    if (near) {
      const result = hurtHero(b.damage, p.x - b.vx, p.z - b.vz, { knock: 2, poison: b.web ? 0 : 3 }); if (b.web && result === 'hit') webPool(p.x, p.z);
      if (result !== 'missed') { b.mesh.visible = false; sparks(p.x, p.y, p.z, 10, b.color, 3); continue; }
    }
    if (p.y < 0.08) { b.mesh.visible = false; if (b.web) webPool(p.x, p.z); else venomPool(p.x, p.z); sparks(p.x, 0.1, p.z, 8, b.color, 2.4); playSound('splat'); }
  }
  updateShots(dt, hx, hz);
  for (const p of pillars) {
    if (p.delay > 0) {
      p.delay -= dt;
      if (p.delay <= 0) { p.mesh.visible = true; p.age = 0; sparks(p.mesh.position.x, 0.1, p.mesh.position.z, 10, p.color, 5); dust(p.mesh.position.x, p.mesh.position.z, 0, 0, 3); playSound('burst'); }
      continue;
    }
    if (!p.mesh.visible) continue;
    p.age += dt * 1.5; p.mesh.material.uniforms.t.value = p.age;
    if (!p.hit && p.age < 0.5 && Math.hypot(hx - p.mesh.position.x, hz - p.mesh.position.z) < p.radius + 0.25) p.hit = hurtHero(p.damage, p.mesh.position.x, p.mesh.position.z, { knock: 6, heavy: true }) !== 'missed';
    if (p.age >= 1) p.mesh.visible = false;
  }
}

function updateShots(dt, hx, hz) {
  for (const s of shots) {
    if (!s.mesh.visible) continue;
    const p = s.mesh.position; s.age += dt;
    if (s.homing) { // steer toward the hero, but not enough to be unavoidable
      const want = Math.atan2(hx - p.x, hz - p.z), now = Math.atan2(s.vx, s.vz), gap = Math.atan2(Math.sin(want - now), Math.cos(want - now)), yaw = now + Math.max(-s.homing * dt, Math.min(s.homing * dt, gap));
      s.vx = Math.sin(yaw) * s.speed; s.vz = Math.cos(yaw) * s.speed;
    }
    p.x += s.vx * dt; p.z += s.vz * dt;
    if ((s.trail -= dt) <= 0) { s.trail = s.homing ? 0.03 : 0.05; if (s.homing) mote(p.x, p.y - 0.1, p.z, s.color, 0.34); else sparks(p.x, p.y, p.z, 1, s.color, 0.5); }
    if (Math.hypot(hx - p.x, hz - p.z) < 0.5 && vitals.position.y < 1.1) {
      const result = hurtHero(s.damage, p.x - s.vx, p.z - s.vz, { knock: 2.5 });
      if (result !== 'missed') { s.mesh.visible = false; sparks(p.x, p.y, p.z, 8, s.color, 3); continue; }
    }
    probe.set(p.x, 0, p.z); resolveCollisions(probe, 0.1);
    if (Math.hypot(probe.x - p.x, probe.z - p.z) > 0.05 || s.age > (s.homing ? 3.4 : 2.4)) { s.mesh.visible = false; sparks(p.x, p.y, p.z, 5, s.color, 2); playSound('tick'); }
  }
}
