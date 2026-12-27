import { shakeCamera } from './world.js';
import { foes, vitals, hurtHero } from './combat.js';
import { warnLine, warnCircle, shoot, blast, eruption, flourish, column, shockwave, venomPool } from './hazards.js';
import { dust, sparks, flameJet } from './effects.js';
import { crackFloor } from './trail.js';
import { resolveCollisions } from './ground.js';
import { spawnFoe } from './monsters.js';
import { playSound } from './audio.js';
import { Vector3 } from 'three';

// What monsters do that is more than swinging: how they arrive, elite traits, and special attack events.
const spot = new Vector3(), graves = [];

/** Elite traits. `rim` is the glow around the body. */
export const TRAITS = {
  swift: { name: 'Swift', rim: [0.25, 0.9, 1.9] }, molten: { name: 'Molten', rim: [2.0, 0.55, 0.08] },
  warded: { name: 'Warded', rim: [1.1, 0.4, 2.0] }, vampiric: { name: 'Vampiric', rim: [1.9, 0.08, 0.16] },
};

const none = () => {};
/** How each kind of monster enters. */
export const ENTRY = {
  claw: { length: 1.35, rate: 1.9, at: 1.0, begin: none, update(m, dt) { if (m.time < 0.8 && Math.random() < dt * 16) dust(m.position.x, m.position.z, 0, 0, 1); } },
  drop: { length: 1.3, rate: 1.3, at: 0, begin(m) { m.position.y = 7; },
    update(m) { const p = m.position, before = p.y; p.y = Math.max(0, 7 - m.time * m.time * 26); if (before > 0 && p.y === 0) { dust(p.x, p.z, 0, 0, 8); shakeCamera(0.05); playSound('thud'); } } },
  quake: { length: 2.4, rate: 1.3, at: 0, begin(m) { m.position.y = -3.2; shakeCamera(0.2); playSound('quake'); crackFloor(m.position.x, m.position.z, 6, 0x22ff88); },
    update(m, dt) { const p = m.position; p.y = Math.min(0, -3.2 + m.time * 2.2); if (Math.random() < dt * 20) dust(p.x + (Math.random() - 0.5) * 2, p.z + (Math.random() - 0.5) * 2, 0, 0, 1); } },
  form: { length: 1.15, rate: 1, at: 0, begin(m) { m.uniforms.gone.value = 1; column(m.position.x, m.position.z, m.def.radius * 1.3, 0x33ff73); flourish(m.position.x, m.position.z, 2, 0x4dffa0); playSound('raise'); },
    update(m) { m.uniforms.gone.value = Math.max(0, 1 - m.time / 0.8); } },
};

/** Remembers where someone fell so a Bonecaller can bring them back. */
export function remember(x, z) { graves.push([x, z]); if (graves.length > 6) graves.shift(); }
export function forgetGraves() { graves.length = 0; }

export const SPECIAL = {
  clip(m, e) { m.play(e.clip, 0.05, 1, e.from || 0); m.clipRate = e.rate || 1; },
  sound(m, e) { playSound(e.name); },
  /** Turns to the hero and shows the lane the shot will take. */
  takeAim(m, e) {
    m.yaw = Math.atan2(vitals.position.x + (e.lead || 0) * vitals.velocityX - m.position.x, vitals.position.z + (e.lead || 0) * vitals.velocityZ - m.position.z);
    for (const off of e.fan || [0]) warnLine(m.position.x, m.position.z, m.yaw + off, e.length || 11, e.width || 0.45, (e.until - e.at) / m.tempo, m);
    playSound(e.sound || 'draw');
  },
  loose(m, e) {
    for (const off of e.fan || [0]) shoot(m.position.x + Math.sin(m.yaw) * 0.7, e.height || 1.25, m.position.z + Math.cos(m.yaw) * 0.7, m.yaw + off, e.speed, e.damage * m.power, { owner: m, homing: e.homing || 0, color: e.color });
    playSound(e.sound || 'loose');
  },
  detonate(m) {
    m.targetable = false; m.hp = 0; blast(m.position.x, m.position.z, 2.5, 34 * m.power, 75 * m.power); venomPool(m.position.x, m.position.z, true);
    m.set('dead'); m.time = 0.95; m.fuse = 0; if (m.onDeath) m.onDeath(m);
  },
  /** Brings back the fallen at half strength, from their graves if there are any. */
  raise(m, e) {
    for (let i = 0; i < e.count; i++) {
      const g = graves.pop(), a = Math.random() * 6.28;
      spot.set(g ? g[0] : m.position.x + Math.cos(a) * 2.5, 0, g ? g[1] : m.position.z + Math.sin(a) * 2.5); resolveCollisions(spot, 0.45);
      spawnFoe('hollow', spot.x, spot.z, m.power, { health: 0.5 });
    }
    flourish(m.position.x, m.position.z, 4, 0x4dffa0, 0.7);
  },
  /** Vanishes and reappears somewhere away from the hero. */
  blink(m, e) {
    column(m.position.x, m.position.z, 0.7, 0x33ff73);
    let best = -1, bx = m.position.x, bz = m.position.z;
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * 6.28; spot.set(m.position.x + Math.cos(a) * e.reach, 0, m.position.z + Math.sin(a) * e.reach); resolveCollisions(spot, 0.5);
      const d = Math.min(8, Math.hypot(spot.x - vitals.position.x, spot.z - vitals.position.z)); if (d > best) { best = d; bx = spot.x; bz = spot.z; }
    }
    m.position.x = bx; m.position.z = bz; m.uniforms.gone.value = 0; column(bx, bz, 0.7, 0x33ff73); playSound('blink');
  },
  howl(m) { flourish(m.position.x, m.position.z, 7, 0xff4a2a, 0.8); playSound('howl'); for (const f of foes) if (f.active && f.hp > 0) f.rage = 6; },
  coil(m, e) { m.coiled = e.time; playSound('rattle'); },
  lash(m, e) { shockwave(m.position.x, m.position.z, e.reach, e.damage * m.power, m); playSound('heavy'); },
  /** One lick of a drake's breath. */
  flame(m, e) {
    const sin = Math.sin(m.yaw), cos = Math.cos(m.yaw), out = e.from || 1.5, x = m.position.x + sin * out, z = m.position.z + cos * out;
    m.turn(Math.atan2(vitals.position.x - m.position.x, vitals.position.z - m.position.z), 0.1, 0.9);
    for (let i = 0; i < 4; i++) flameJet(x, e.y || 0.75, z, sin, cos, e.reach);
    const dx = vitals.position.x - x, dz = vitals.position.z - z, d = Math.hypot(dx, dz), gap = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - m.yaw), Math.cos(Math.atan2(dx, dz) - m.yaw)));
    if (d < e.reach && gap < e.arc / 2) hurtHero(e.damage * m.power, x, z, { knock: 1.4 });
    if (e.first) playSound('breath');
  },
  land(m, e) { blast(m.position.x, m.position.z, e.reach, e.damage * m.power, 0); if (m.def.boss) { shakeCamera(0.4); crackFloor(m.position.x, m.position.z, 6, m.def.tint); } for (let i = 0; i < (e.pools || 1); i++) { const a = m.yaw + i * 2.09; venomPool(m.position.x + Math.sin(a) * e.reach * 0.62, m.position.z + Math.cos(a) * e.reach * 0.62, true); } },
  /** Lines of grave-fire that march outward like the spokes of a wheel. */
  spokes(m, e) {
    const turn = e.toward ? Math.atan2(vitals.position.x - m.position.x, vitals.position.z - m.position.z) : Math.random() * 6.28;
    for (let k = 0; k < e.arms; k++) for (let i = 0; i < e.steps; i++) {
      const a = turn + (e.fan ? (k - (e.arms - 1) / 2) * e.fan : k / e.arms * 6.283) + i * (e.curl || 0), r = 2 + i * 1.75;
      eruption(m.position.x + Math.sin(a) * r, m.position.z + Math.cos(a) * r, 0.95, e.damage * m.power, 0.75 + i * 0.17, m);
    }
    playSound('quake');
  },
  summon(m) {
    const list = m.phase > 2 ? ['bomber', 'bomber', 'archer', 'hound'] : m.phase === 2 ? ['archer', 'hound', 'digger'] : ['hollow', 'hound', 'hollow'];
    list.forEach((kind, i) => { const a = m.yaw + 1.2 + i * 1.6; spot.set(m.position.x + Math.sin(a) * 4.5, 0, m.position.z + Math.cos(a) * 4.5); resolveCollisions(spot, 0.6); spawnFoe(kind, spot.x, spot.z, m.power, { health: 0.6 }); });
    shockwave(m.position.x, m.position.z, 8, 14 * m.power, m); shakeCamera(0.4); crackFloor(m.position.x, m.position.z, 8, 0x22ff88); sparks(m.position.x, 1.5, m.position.z, 30, 0x4dffa0, 8); playSound('roar');
  },
  ring(m, e) { warnCircle(m.position.x, m.position.z, e.reach, (e.until - e.at) / m.tempo, m); },
};
