import * as THREE from 'three';
import { scene } from './world.js';
import { hurtHero, vitals } from './combat.js';
import { sparks, dust } from './effects.js';
import { playSound } from './audio.js';

// Danger drawn on the floor (warning shapes, shockwaves, venom pools) and things that fly.
const MARKS = 14, BOLTS = 5, PILLARS = 7, RING = 2, CONE = 1;
const marks = [], bolts = [], pillars = [];

const markMaterial = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  uniforms: { mode: { value: 0 }, t: { value: 0 }, fade: { value: 1 }, arc: { value: 1 }, tint: { value: new THREE.Color() } },
  vertexShader: 'varying vec2 p; void main(){ p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec2 p; uniform float mode, t, fade, arc; uniform vec3 tint;
    void main() {
      float r = length(p), a = 0.0;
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
    mesh.visible = false; mesh.renderOrder = 3; mesh.position.y = 0.02 + i * 0.0006;
    scene.add(mesh); marks.push({ mesh, kind: '', age: 0, life: 1, radius: 1, owner: null, hit: false, damage: 0, tick: 0 });
  }
  const goo = new THREE.MeshBasicMaterial({ color: 0x9dff3c, toneMapped: false });
  for (let i = 0; i < BOLTS; i++) {
    const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), goo);
    mesh.visible = false; scene.add(mesh); bolts.push({ mesh, vx: 0, vz: 0, vy: 0, damage: 0, trail: 0 });
  }
  // A column of grave-fire: open cone, bright at the foot.
  const column = new THREE.CylinderGeometry(0.42, 1, 3.4, 18, 1, true).translate(0, 1.7, 0);
  for (let i = 0; i < PILLARS; i++) {
    const mesh = new THREE.Mesh(column, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 u; uniform float t;
        void main() {
          float n = sin(u.x * 31.4 + u.y * 7.0 - t * 21.0) * 0.5 + sin(u.x * 69.1 - u.y * 11.0 + t * 27.0) * 0.3 + sin(u.x * 12.6 + u.y * 17.0 - t * 34.0) * 0.4;
          float tongue = smoothstep(0.0, 0.55, 1.0 - u.y * 1.25 + n * 0.42 - t * 0.35); // ragged tops, like fire
          float a = tongue * smoothstep(0.0, 0.1, u.y) * smoothstep(0.0, 0.1, t) * smoothstep(1.0, 0.5, t);
          float heat = tongue * (1.0 - u.y) * (1.0 - t * 0.6);
          gl_FragColor = vec4(mix(vec3(0.0, 0.22, 0.09), vec3(0.2, 1.0, 0.45), smoothstep(0.1, 0.75, heat)) * a, a);
          #include <colorspace_fragment>
        }` }));
    mesh.visible = false; mesh.renderOrder = 6; scene.add(mesh); pillars.push({ mesh, delay: 0, age: 9, radius: 1, damage: 0, hit: false });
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
export function warnCircle(x, z, radius, time, owner) { return mark('warn', 0, x, z, radius, 0, time, 0xff2a12, owner); }
/** Warns about a sweep. `arc` is its full angle. */
export function warnCone(x, z, radius, yaw, arc, time, owner) {
  const m = mark('warn', CONE, x, z, radius, yaw, time, 0xff2a12, owner);
  m.mesh.material.uniforms.arc.value = arc / 2;
  return m;
}
/** A ring that runs along the floor. Jump over it or roll through it. */
export function shockwave(x, z, radius, damage, owner) { mark('ring', RING, x, z, radius, 0, 0.75, 0x7dffb0, owner).damage = damage; }
export function venomPool(x, z) { mark('pool', 3, x, z, 1.15, Math.random() * 6, 4.5, 0x7ed321, null); }

/** Lobs venom so it comes down on tx,tz. */
export function spit(x, y, z, tx, tz, damage) {
  const b = bolts.find((k) => !k.mesh.visible); if (!b) return;
  const time = Math.max(0.35, Math.hypot(tx - x, tz - z) / 9);
  b.mesh.position.set(x, y, z); b.mesh.visible = true;
  b.vx = (tx - x) / time; b.vz = (tz - z) / time; b.vy = (0.1 - y + 5.5 * time * time) / time; b.damage = damage; b.trail = 0;
}

/** Grave-fire bursts out of the floor at x,z after `delay`. */
export function eruption(x, z, radius, damage, delay, owner) {
  const p = pillars.find((k) => !k.mesh.visible && k.delay <= 0); if (!p) return;
  warnCircle(x, z, radius, delay, owner);
  p.delay = delay; p.age = 0; p.radius = radius; p.damage = damage; p.hit = false;
  p.mesh.position.set(x, 0, z); p.mesh.scale.set(radius, 1, radius);
}

/** Removes an attacker's warnings when it is interrupted. */
export function cancelWarnings(owner) { for (const m of marks) if (m.owner === owner && m.kind === 'warn') m.mesh.visible = false; }

export function clearHazards() {
  for (const m of marks) m.mesh.visible = false;
  for (const b of bolts) b.mesh.visible = false;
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
    else if (m.kind === 'ring') {
      u.t.value = f; u.fade.value = 1 - f * f;
      if (!m.hit && Math.abs(d - f * m.radius) < 0.45) { m.hit = hurtHero(m.damage, m.mesh.position.x, m.mesh.position.z, { knock: 5, low: true }) !== 'missed'; }
    } else {
      u.t.value = m.age; u.fade.value = Math.min(1, m.age * 5, (m.life - m.age) * 1.5);
      if (d < m.radius * 0.8 && vitals.position.y < 0.3 && !vitals.safe) vitals.poison = Math.max(vitals.poison, 0.6);
    }
  }
  for (const b of bolts) {
    if (!b.mesh.visible) continue;
    const p = b.mesh.position;
    b.vy -= 11 * dt; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
    const near = Math.hypot(hx - p.x, hz - p.z) < 0.55 && Math.abs(p.y - vitals.position.y - 0.9) < 0.95;
    if ((b.trail -= dt) <= 0) { b.trail = 0.04; sparks(p.x, p.y, p.z, 1, 0x7ed321, 0.6); }
    if (near) {
      const result = hurtHero(b.damage, p.x - b.vx, p.z - b.vz, { knock: 2, poison: 3 });
      if (result !== 'missed') { b.mesh.visible = false; sparks(p.x, p.y, p.z, 10, 0x7ed321, 3); continue; }
    }
    if (p.y < 0.08) { b.mesh.visible = false; venomPool(p.x, p.z); sparks(p.x, 0.1, p.z, 8, 0x7ed321, 2.4); playSound('splat'); }
  }
  for (const p of pillars) {
    if (p.delay > 0) {
      p.delay -= dt;
      if (p.delay <= 0) { p.mesh.visible = true; p.age = 0; sparks(p.mesh.position.x, 0.1, p.mesh.position.z, 10, 0x4dffa0, 5); dust(p.mesh.position.x, p.mesh.position.z, 0, 0, 3); playSound('burst'); }
      continue;
    }
    if (!p.mesh.visible) continue;
    p.age += dt * 1.5; p.mesh.material.uniforms.t.value = p.age;
    if (!p.hit && p.age < 0.5 && Math.hypot(hx - p.mesh.position.x, hz - p.mesh.position.z) < p.radius + 0.25) p.hit = hurtHero(p.damage, p.mesh.position.x, p.mesh.position.z, { knock: 6, heavy: true }) !== 'missed';
    if (p.age >= 1) p.mesh.visible = false;
  }
}
