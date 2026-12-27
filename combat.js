import * as THREE from 'three';
import { sparks } from './effects.js';
import { shakeCamera } from './world.js';
import { showNumber, setCombo, flashHurt } from './hud.js';
import { playSound } from './audio.js';

// Who hurts whom, and how hard. Monsters register themselves in `foes`.
export const foes = [];
/** The hero's vital signs. `z` is height off the floor, `safe` covers the middle of a roll. */
export const vitals = { hp: 100, max: 100, dead: false, safe: false, guarding: false, guardAge: 0, yaw: 0, position: new THREE.Vector3(), poison: 0, slow: 0, pullX: 0, pullZ: 0, ward: 1, onHurt: null };
export const comboMeter = { hits: 0, timer: 0 };
/** What level, skills, gear and blessings add up to for this run. */
export const might = { damage: 1, crit: 0.08, critDamage: 1.6, armor: 0, speed: 1, leech: 0, lastStand: false, orbs: 1 };
/** abilities.js listens here: a blow landed, a blow was guarded, and a death that might be refused. */
export const hooks = { onHit: null, onGuard: null, onLethal: null, onStruck: null, onHurt: null };

const COMBO_WINDOW = 2.4, PARRY_WINDOW = 0.2;
let freeze = 0, poisonTick = 0;

/** Brief slow-motion on impact. Returns the time the game world should advance by. */
export function worldTime(dt) {
  if (freeze <= 0) return dt;
  freeze -= dt;
  return dt * 0.06;
}
export function hitStop(seconds) { freeze = Math.max(freeze, seconds); }

const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function land(foe, blow, dirX, dirZ) {
  comboMeter.hits++; comboMeter.timer = COMBO_WINDOW;
  const crit = Math.random() < might.crit || foe.frozen > 0, bonus = 1 + Math.min(0.3, comboMeter.hits * 0.015);
  const amount = Math.max(1, Math.round(blow.damage * might.damage * bonus * (0.92 + Math.random() * 0.16) * (crit ? might.critDamage : 1) * (foe.scorn || 1)));
  const y = foe.def.height * 0.6;
  if (foe.hurt(amount, dirX, dirZ, blow.knock, blow.stagger * (crit ? 1.5 : 1)) === 'guarded') {
    showNumber(foe.position.x, foe.def.height + 0.15, foe.position.z, 'Guarded', 'chip');
    sparks(foe.position.x - dirX * 0.6, 1.1, foe.position.z - dirZ * 0.6, 8, 0xffe2a0, 4); hitStop(0.03); playSound('block');
    return;
  }
  showNumber(foe.position.x, foe.def.height + 0.15, foe.position.z, amount, foe.scorn < 1 ? 'chip' : crit ? 'crit' : 'hit');
  sparks(foe.position.x - dirX * foe.def.radius * 0.6, y, foe.position.z - dirZ * foe.def.radius * 0.6, crit ? 14 : 8, blow.color, crit ? 5 : 3.4);
  hitStop(blow.heavy || crit ? 0.085 : 0.045);
  shakeCamera(blow.heavy ? 0.1 : 0.035);
  playSound(blow.sound === 'burn' ? 'burn' : `hit_${blow.sound || 'swing_blade'}`.replace('swing_', '')); playSound(`on_${foe.def.feel || 'bone'}`); if (blow.heavy) playSound('weight'); if (crit) playSound('crit');
  setCombo(comboMeter.hits);
  if (might.leech) healHero(amount * might.leech, true);
  if (hooks.onHit) hooks.onHit(foe, amount, blow);
}

/** Damage that isn't a blade: ability magic, explosions, burning. */
export function wound(foe, amount, dirX = 0, dirZ = 0, knock = 0, kind = 'magic') {
  if (!foe.targetable) return;
  const n = Math.max(1, Math.round(amount * (foe.scorn || 1)));
  foe.hurt(n, dirX, dirZ, knock, n * 0.4, true);
  showNumber(foe.position.x, foe.def.height + 0.15, foe.position.z, n, kind);
}
/** Wounds every foe in a circle. */
export function woundCircle(x, z, radius, amount, knock = 4, except = null) {
  for (const foe of foes) {
    if (!foe.targetable || foe === except) continue;
    const dx = foe.position.x - x, dz = foe.position.z - z, d = Math.hypot(dx, dz) || 1e-4;
    if (d - foe.def.radius < radius) wound(foe, amount, dx / d, dz / d, knock);
  }
}

/** Long monsters can be hit along the body: the nearest part of `foe` to x,z goes in `near`. */
const near = { dx: 0, dz: 0, d: 0 };
function nearest(foe, x, z) {
  near.dx = foe.position.x - x; near.dz = foe.position.z - z; near.d = Math.hypot(near.dx, near.dz) || 1e-4;
  if (!foe.def.body) return near;
  for (const back of foe.def.body) {
    const dx = foe.position.x - Math.sin(foe.yaw) * back - x, dz = foe.position.z - Math.cos(foe.yaw) * back - z, d = Math.hypot(dx, dz) || 1e-4;
    if (d < near.d) { near.dx = dx; near.dz = dz; near.d = d; }
  }
  return near;
}

/** One blow on one monster, from something that flies or spreads. */
export const strikeFoe = (foe, blow, dirX, dirZ) => land(foe, blow, dirX, dirZ);

/** Hits every monster in a wedge in front of x,z that `struck` doesn't already hold. */
export function strikeArc(x, z, yaw, reach, arc, blow, struck) {
  let landed = 0;
  for (const foe of foes) {
    if (!foe.targetable || struck.has(foe)) continue;
    const { dx, dz, d } = nearest(foe, x, z);
    if (d - foe.def.radius > reach) continue;
    if (d > foe.def.radius + 0.35 && angleGap(Math.atan2(dx, dz), yaw) > arc / 2 + Math.atan2(foe.def.radius, d)) continue;
    struck.add(foe); landed++;
    land(foe, blow, dx / d, dz / d);
  }
  return landed;
}

/** Hits everything standing in a circle. */
export function strikeCircle(x, z, radius, blow, struck) {
  let landed = 0;
  for (const foe of foes) {
    if (!foe.targetable || struck.has(foe)) continue;
    const { dx, dz, d } = nearest(foe, x, z);
    if (d - foe.def.radius > radius) continue;
    struck.add(foe); landed++;
    land(foe, blow, dx / d, dz / d);
  }
  return landed;
}

/** The closest living monster inside `range`, preferring ones near the direction `yaw`. */
export function nearestFoe(x, z, range, yaw, cone) {
  let best = null, bestScore = Infinity;
  for (const foe of foes) {
    if (!foe.targetable) continue;
    const dx = foe.position.x - x, dz = foe.position.z - z, d = Math.hypot(dx, dz) - foe.def.radius;
    if (d > range) continue;
    const gap = angleGap(Math.atan2(dx, dz), yaw);
    if (gap > cone / 2) continue;
    const score = d + gap * 1.2;
    if (score < bestScore) { bestScore = score; best = foe; }
  }
  return best;
}

/**
 * A monster's blow reaches the hero. `from` is the attacker (null for hazards).
 * Returns 'missed', 'parried', 'blocked' or 'hit'.
 */
export function hurtHero(damage, x, z, { knock = 3, heavy = false, low = false, from = null, poison = 0 } = {}) {
  if (vitals.dead || vitals.safe || (low && vitals.position.y > 0.3)) return 'missed';
  const dx = vitals.position.x - x, dz = vitals.position.z - z, d = Math.hypot(dx, dz) || 1;
  damage *= (1 - might.armor) * vitals.ward; if (vitals.ward < 1 && hooks.onStruck) hooks.onStruck();
  const facing = angleGap(Math.atan2(-dx, -dz), vitals.yaw) < 1.25;
  if (vitals.guarding && facing) {
    if (from && vitals.guardAge < PARRY_WINDOW) {
      from.parried();
      sparks(vitals.position.x - dx / d * 0.5, 1.2, vitals.position.z - dz / d * 0.5, 20, 0xffe2a0, 5);
      hitStop(0.12); shakeCamera(0.08); playSound('parry');
      showNumber(vitals.position.x, 2.1, vitals.position.z, 'Parry', 'parry');
      if (hooks.onGuard) hooks.onGuard(true);
      return 'parried';
    }
    damage *= heavy ? 0.45 : 0.15;
    sparks(vitals.position.x - dx / d * 0.5, 1.1, vitals.position.z - dz / d * 0.5, 9, 0xffc27a, 3.5);
    playSound('block');
    takeDamage(Math.max(1, Math.round(damage)), 'chip');
    if (hooks.onGuard) hooks.onGuard(false);
    if (vitals.onHurt) vitals.onHurt(dx / d, dz / d, knock * (heavy ? 0.8 : 0.4), false);
    return 'blocked';
  }
  const amount = Math.max(1, Math.round(damage * (0.94 + Math.random() * 0.12)));
  if (poison) vitals.poison = Math.max(vitals.poison, poison);
  sparks(vitals.position.x, 1.1, vitals.position.z, 7, 0xff2a1a, 3);
  hitStop(heavy ? 0.09 : 0.05); shakeCamera(heavy ? 0.2 : 0.09);
  playSound('hurt'); flashHurt(heavy);
  comboMeter.hits = 0; setCombo(0);
  takeDamage(amount, 'taken');
  if (vitals.onHurt) vitals.onHurt(dx / d, dz / d, knock, heavy); if (hooks.onHurt && !vitals.dead) hooks.onHurt();
  return 'hit';
}

function takeDamage(amount, kind) {
  if (might.lastStand && vitals.hp < vitals.max / 3) amount = Math.max(1, Math.round(amount * 0.65));
  vitals.hp = Math.max(0, vitals.hp - amount);
  showNumber(vitals.position.x, 2.0, vitals.position.z, amount, kind);
  if (vitals.hp <= 0 && !(hooks.onLethal && hooks.onLethal())) vitals.dead = true;
}

export function healHero(amount, quiet = false) {
  const gained = Math.min(amount, vitals.max - vitals.hp);
  if (vitals.dead || gained <= 0) return;
  vitals.hp += gained;
  if (!quiet) showNumber(vitals.position.x, 2.1, vitals.position.z, `+${Math.round(gained)}`, 'heal');
}

export function resetVitals(max) {
  Object.assign(vitals, { hp: max, max, dead: false, safe: false, guarding: false, poison: 0, slow: 0, pullX: 0, pullZ: 0 });
  comboMeter.hits = 0; comboMeter.timer = 0; setCombo(0);
}

export function updateCombat(dt) {
  vitals.slow -= dt;
  if (comboMeter.timer > 0 && (comboMeter.timer -= dt) <= 0) { comboMeter.hits = 0; setCombo(0); }
  if (vitals.poison > 0 && !vitals.dead) {
    vitals.poison -= dt; poisonTick -= dt;
    if (poisonTick <= 0) { poisonTick = 0.5; takeDamage(2, 'venom'); }
  }
}
