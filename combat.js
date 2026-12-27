import * as THREE from 'three';
import { sparks } from './effects.js';
import { shakeCamera } from './world.js';
import { showNumber, setCombo, flashHurt } from './hud.js';
import { playSound } from './audio.js';

// Who hurts whom, and how hard. Monsters register themselves in `foes`.
export const foes = [];
/** The hero's vital signs. `z` is height off the floor, `safe` covers the middle of a roll. */
export const vitals = { hp: 100, max: 100, dead: false, safe: false, guarding: false, guardAge: 0, yaw: 0, position: new THREE.Vector3(), poison: 0, onHurt: null };
export const comboMeter = { hits: 0, timer: 0 };

const COMBO_WINDOW = 2.4, PARRY_WINDOW = 0.2, CRIT_CHANCE = 0.12, CRIT = 1.6;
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
  const crit = Math.random() < CRIT_CHANCE, bonus = 1 + Math.min(0.3, comboMeter.hits * 0.015);
  const amount = Math.max(1, Math.round(blow.damage * bonus * (0.92 + Math.random() * 0.16) * (crit ? CRIT : 1)));
  const y = foe.def.height * 0.6;
  foe.hurt(amount, dirX, dirZ, blow.knock, blow.stagger * (crit ? 1.5 : 1));
  showNumber(foe.position.x, foe.def.height + 0.15, foe.position.z, amount, crit ? 'crit' : 'hit');
  sparks(foe.position.x - dirX * foe.def.radius * 0.6, y, foe.position.z - dirZ * foe.def.radius * 0.6, crit ? 14 : 8, blow.color, crit ? 5 : 3.4);
  hitStop(blow.heavy || crit ? 0.085 : 0.045);
  shakeCamera(blow.heavy ? 0.1 : 0.035);
  playSound(blow.heavy ? 'crunch' : 'hit');
  setCombo(comboMeter.hits);
}

/** Hits every monster in a wedge in front of x,z that `struck` doesn't already hold. */
export function strikeArc(x, z, yaw, reach, arc, blow, struck) {
  let landed = 0;
  for (const foe of foes) {
    if (!foe.targetable || struck.has(foe)) continue;
    const dx = foe.position.x - x, dz = foe.position.z - z, d = Math.hypot(dx, dz) || 1e-4;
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
    const dx = foe.position.x - x, dz = foe.position.z - z, d = Math.hypot(dx, dz) || 1e-4;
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
  const facing = angleGap(Math.atan2(-dx, -dz), vitals.yaw) < 1.25;
  if (vitals.guarding && facing) {
    if (from && vitals.guardAge < PARRY_WINDOW) {
      from.parried();
      sparks(vitals.position.x - dx / d * 0.5, 1.2, vitals.position.z - dz / d * 0.5, 20, 0xffe2a0, 5);
      hitStop(0.12); shakeCamera(0.08); playSound('parry');
      showNumber(vitals.position.x, 2.1, vitals.position.z, 'Parry', 'parry');
      return 'parried';
    }
    damage *= heavy ? 0.45 : 0.15;
    sparks(vitals.position.x - dx / d * 0.5, 1.1, vitals.position.z - dz / d * 0.5, 9, 0xffc27a, 3.5);
    playSound('block');
    takeDamage(Math.max(1, Math.round(damage)), 'chip');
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
  if (vitals.onHurt) vitals.onHurt(dx / d, dz / d, knock, heavy);
  return 'hit';
}

function takeDamage(amount, kind) {
  vitals.hp = Math.max(0, vitals.hp - amount);
  showNumber(vitals.position.x, 2.0, vitals.position.z, amount, kind);
  if (vitals.hp <= 0) vitals.dead = true;
}

export function healHero(amount) {
  const gained = Math.min(amount, vitals.max - vitals.hp);
  if (vitals.dead || gained <= 0) return;
  vitals.hp += gained;
  showNumber(vitals.position.x, 2.1, vitals.position.z, `+${Math.round(gained)}`, 'heal');
}

export function resetVitals(max) {
  Object.assign(vitals, { hp: max, max, dead: false, safe: false, guarding: false, poison: 0 });
  comboMeter.hits = 0; comboMeter.timer = 0; setCombo(0);
}

export function updateCombat(dt) {
  if (comboMeter.timer > 0 && (comboMeter.timer -= dt) <= 0) { comboMeter.hits = 0; setCombo(0); }
  if (vitals.poison > 0 && !vitals.dead) {
    vitals.poison -= dt; poisonTick -= dt;
    if (poisonTick <= 0) { poisonTick = 0.5; takeDamage(2, 'venom'); }
  }
}
