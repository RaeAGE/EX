import * as THREE from 'three';
import { camera, heroLight, SCREEN_UP, SCREEN_RIGHT, shakeCamera } from './world.js';
import { controls, consume } from './controls.js';
import { resolveCollisions, interactables } from './ground.js';
import { dust, sparks } from './effects.js';
import { traceBlades, crackFloor, setTrailColors } from './trail.js';
import { playSound } from './audio.js';
import { vitals, might, strikeArc, strikeCircle, nearestFoe, resetVitals } from './combat.js';
import { heroStats, ABILITIES } from './items.js';
import { setAbilities, onDodge } from './abilities.js';
import { heroSave } from './save.js';
import { drinkFlask } from './run.js';
import { SPELLS, beginSpell, castSpell, fireBolt, resetMana } from './spells.js';
import { tip } from './tips.js';

const BLOCK_SPEED = 1.7, RADIUS = 0.42, JUMP_SPEED = 6.5, GRAVITY = 18.5;
const DODGE_TIME = 0.56, ROLL_FROM = 0.14, ROLL_TO = 1.24; // the useful part of the roll clip
const SAFE_FROM = 0.03, SAFE_TO = 0.42;                    // when a roll can't be hit
const DASH_WINDOW = 0.28;                                  // how long after a roll a swing becomes a dash attack

export const player = {
  position: new THREE.Vector3(0, 0, 1.5),
  velocity: new THREE.Vector3(),
  yaw: Math.PI * 0.25,
  state: 'move',               // move, attack, dodge, block, jump, knocked, dead
  nearby: null,                // interactable in reach
  hero: null,
};

let stateTime = 0, combo = 0, attack = null, lunged = false, landed = false, swings = 0, fallFrom = 0, began = 0, fired = false, list = null;
let stepTimer = 0, comboTimer = 0, dashTimer = 0, landTimer = 0, rise = 0, safeTimer = 0, drinkTimer = 0, gettingUp = false;
const struck = new Set();
const dodgeDir = new THREE.Vector3(), wish = new THREE.Vector3(), aim = new THREE.Vector3(), point = new THREE.Vector3();
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
const chestPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);

/** Works out the hero's strength from level, skills and gear, and restores full health. */
export function applyGear(hero = player.hero) {
  const { def } = hero, s = heroStats(def, def.id), blade = heroSave(def.id).gear.weapon;
  Object.assign(might, { damage: s.damage, crit: s.crit, critDamage: s.critDamage, armor: s.armor, speed: s.speed });
  setAbilities(s.abilities, 24 * s.damage);
  setTrailColors((blade && blade.ability && ABILITIES[blade.ability].trail) || def.trail);
  resetVitals(s.health); resetMana(!!def.magic); controls.magic = !!def.magic; document.body.classList.toggle('mage', controls.magic);
}

/** Swaps who the player controls, at full health. */
export function setPlayerHero(hero) {
  const { def } = hero;
  player.hero = hero;
  player.velocity.set(0, 0, 0); player.position.y = 0;
  combo = 0; drinkTimer = 0; dashTimer = comboTimer = safeTimer = landTimer = 0;
  for (const a of [...def.combo, def.dash, def.counter, def.air]) a.color = def.glow; list = def.combo;
  applyGear(hero); vitals.onHurt = onHurt;
  setState('move');
  hero.idle(0);
  place();
  hero.update(0);
  if (hero.cape) hero.cape.reset();
}

function setState(state) { player.state = state; stateTime = 0; }

function turnTo(yaw, rate, dt) {
  const diff = Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw));
  player.yaw += diff * (1 - Math.exp(-rate * dt));
}

/** Facing for attacks and blocking: the mouse on PC; on touch and gamepad, the nearest monster ahead. */
function aimYaw(reach = 3) {
  if (controls.mode === 'keyboard') {
    ray.setFromCamera(pointer.set(controls.pointerX, controls.pointerY), camera);
    if (ray.ray.intersectPlane(chestPlane, aim)) {
      aim.sub(player.position);
      if (aim.x * aim.x + aim.z * aim.z > 0.1) return Math.atan2(aim.x, aim.z);
    }
    return player.yaw;
  }
  const steering = wish.lengthSq() > 0.02, yaw = steering ? Math.atan2(wish.x, wish.z) : player.yaw;
  const foe = nearestFoe(player.position.x, player.position.z, reach + 1.4, yaw, steering ? 2.4 : 6.3);
  return foe ? Math.atan2(foe.position.x - player.position.x, foe.position.z - player.position.z) : yaw;
}

function startAttack(next) {
  const { hero } = player, at = hero.current.upper.time, flows = hero.clip === next.clip && player.state === 'attack' && at > next.from && at < (next.cut ? next.cut[0] : next.fire) - 0.02;
  attack = next; lunged = landed = fired = false; began = flows ? at : next.from; swings = 0; struck.clear(); // a combo that runs on in the same clip carries straight through
  fallFrom = player.position.y;
  player.yaw = aimYaw(attack.reach || attack.area + (attack.ahead || 0));
  setState('attack');
  hero.play(attack.clip, flows ? 0 : attack.fire ? 0.13 : 0.1, attack.rate, began);
}
function nextInCombo() {
  // The mage throws fire at range and falls back on her staff when someone is in her face.
  const { def } = player.hero, near = def.casts && nearestFoe(player.position.x, player.position.z, 1.35, player.yaw, 6.3), wants = def.casts && !near ? def.casts : def.combo;
  if (comboTimer <= 0 || wants !== list) combo = 0; list = wants;
  startAttack(list[combo]);
  combo = (combo + 1) % list.length;
}

function startDodge() {
  if (wish.lengthSq() > 0.02) dodgeDir.copy(wish).normalize();
  else dodgeDir.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  player.yaw = Math.atan2(dodgeDir.x, dodgeDir.z);
  setState('dodge');
  player.hero.play('roll', 0.1, (ROLL_TO - ROLL_FROM) / DODGE_TIME, ROLL_FROM);
  playSound('dodge'); onDodge(player.position.x, player.position.z);
  dust(player.position.x, player.position.z, -dodgeDir.x, -dodgeDir.z, 7);
}

function startJump() {
  setState('jump'); rise = JUMP_SPEED;
  player.hero.play('jump', 0.1, 1.15, 0.13);
  playSound('jump');
  dust(player.position.x, player.position.z, 0, 0, 4);
}

/** Starts whatever is queued. Dodging always wins. */
function tryActions(swing = nextInCombo) {
  if (consume('dodge')) { startDodge(); return true; }
  if (consume('flask') && drinkFlask()) { player.hero.playHalf('upper', 'h_drink', 0.08, 1.9, 0.15); drinkTimer = 0.55; }
  if (consume('jump')) { startJump(); return true; }
  for (let i = 0; i < SPELLS.length; i++) if (consume(`spell${i + 1}`)) { const move = beginSpell(i); if (!move && controls.magic) tip('mana'); if (move) { startAttack(move); comboTimer = 0; return true; } }
  if (consume('attack')) { swing(); return true; }
  return false;
}
const dashAttack = () => { dashTimer = 0; startAttack(player.hero.def.dash); comboTimer = 0; };
const counterAttack = () => { startAttack(player.hero.def.counter); comboTimer = 0; };

function steer(speed, dt, response = 12) {
  const k = 1 - Math.exp(-response * dt);
  player.velocity.x += (wish.x * speed - player.velocity.x) * k;
  player.velocity.z += (wish.z * speed - player.velocity.z) * k;
}

/** Lets go of a bolt from the staff's crystal (or the open hand), or sets off a spell. */
function release(a, hero) {
  if (a.cast) { castSpell(a.cast, player.position.x, player.position.z, player.yaw); return; }
  if (a.clip === 'h_cast') hero.bones.hand_l.getWorldPosition(point); else point.copy(hero.muzzle.at).applyMatrix4(hero.muzzle.bone.matrixWorld);
  const fx = Math.sin(player.yaw), fz = Math.cos(player.yaw), ahead = Math.max(0.3, (point.x - player.position.x) * fx + (point.z - player.position.z) * fz);
  fireBolt(player.position.x + fx * ahead, THREE.MathUtils.clamp(point.y, 0.9, 1.35), player.position.z + fz * ahead, player.yaw, a.bolt);
}

/** The blade meets the floor: everything around the point is hit. */
function impact(a) {
  const { def } = player.hero;
  point.set(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(a.ahead).add(player.position);
  strikeCircle(point.x, point.z, a.area, a, struck);
  sparks(point.x, 0.1, point.z, a.light ? 12 : 24, def.glow, a.light ? 4 : 5);
  dust(point.x, point.z, 0, 0, a.light ? 5 : 9);
  if (!a.light) crackFloor(point.x, point.z, a.area * 2, def.glow);
  shakeCamera(a.light ? 0.07 : 0.16);
  playSound(a.light ? 'thud' : 'slam');
}

/** Called by combat.js when something gets through. */
function onHurt(dirX, dirZ, knock, heavy) {
  player.velocity.x = dirX * knock; player.velocity.z = dirZ * knock;
  if (player.hero.def.magic && !vitals.dead && nearestFoe(player.position.x, player.position.z, 1.6, 0, 6.3)) tip('close');
  if (vitals.dead) {
    setState('dead'); player.position.y = 0;
    player.hero.play('death', 0.1, 1.5, 0.1); playSound('fall');
  } else if (heavy && knock >= 6) {
    setState('knocked'); gettingUp = false; player.position.y = 0; player.yaw = Math.atan2(-dirX, -dirZ);
    player.hero.play('knockdown', 0.1, 1.35, 0.04);
  }
}

const STATES = {
  move(dt, hero) {
    const { def } = hero;
    if (tryActions(dashTimer > 0 ? dashAttack : nextInCombo)) return;
    if (controls.block) { setState('block'); hero.playHalf('upper', def.guard, 0.11, 2.4, Math.max(0, def.guardHold - 0.25)); return; }
    steer(def.speed * might.speed * (vitals.slow > 0 ? 0.42 : 1) * (drinkTimer > 0 ? 0.55 : 1), dt);
    const amount = wish.length();
    if (drinkTimer > 0) { // the arms drink while the legs keep going
      drinkTimer -= dt; if (amount > 0.05) { turnTo(Math.atan2(wish.x, wish.z), 14, dt); hero.playHalf('lower', 'walk', 0.12, 1.7); }
    } else if (amount > 0.05) {
      landTimer = 0;
      turnTo(Math.atan2(wish.x, wish.z), 14, dt);
      if (amount < 0.45) hero.play(def.walk || 'walk', 0.18, 0.8 + amount * 2.2); else hero.play(def.run, 0.16, def.runRate * (0.55 + amount * 0.45));
      stepTimer -= dt * (0.4 + amount * 0.6);
      if (stepTimer <= 0) { stepTimer = 0.32; playSound('step'); if (amount > 0.6) dust(player.position.x, player.position.z, 0, 0, 1); }
    } else if (landTimer > 0) landTimer -= dt;
    else { hero.idle(); stepTimer = 0.08; }
  },
  attack(dt, hero) {
    const a = attack, at = began + stateTime * a.rate; // where we are in the clip
    wish.multiplyScalar(a.fire ? 0.3 : 0.1);
    steer(hero.def.speed, dt, 9);
    if (a.fire) { // magic: the moment the hand or staff comes forward
      if (!fired && at >= a.fire) { fired = true; release(a, hero); }
    } else if (!lunged && at >= a.cut[0] - 0.06) {
      lunged = true;
      player.velocity.x += Math.sin(player.yaw) * (a.lunge || 0);
      player.velocity.z += Math.cos(player.yaw) * (a.lunge || 0);
      playSound(a.sound);
      if (a.shake) shakeCamera(a.shake);
    }
    if (a.impact) {
      if (fallFrom > 0) player.position.y = fallFrom * (1 - THREE.MathUtils.smoothstep(at, a.cut[0] - 0.02, a.impact));
      if (!landed && at >= a.impact) { landed = true; fallFrom = 0; player.position.y = 0; impact(a); }
    } else if (a.cut && at >= a.cut[0] && at <= a.cut[1] + 0.03) {
      if (a.times && swings === 0 && at > (a.cut[0] + a.cut[1]) / 2) { swings = 1; struck.clear(); playSound(a.sound); }
      strikeArc(player.position.x, player.position.z, player.yaw, a.reach, a.arc, a, struck);
    }
    // A roll can cut a swing short any time the blade isn't mid-sweep.
    if ((!a.cut || at < a.cut[0] || at > a.cut[1]) && !fallFrom && consume('dodge')) { startDodge(); return; }
    if (at < a.next) return;
    comboTimer = 0.5;
    if (tryActions()) return;
    if (at >= a.end || controls.block || controls.moveX || controls.moveY) setState('move');
  },
  dodge(dt, hero) {
    const f = Math.min(stateTime / DODGE_TIME, 1);
    player.velocity.x = dodgeDir.x * hero.def.dodgeSpeed * (0.5 + might.speed * 0.5) * (1 - f * f * 0.75);
    player.velocity.z = dodgeDir.z * hero.def.dodgeSpeed * (0.5 + might.speed * 0.5) * (1 - f * f * 0.75);
    if (f > 0.74 && consume('attack')) { dashAttack(); return; }
    if (f < 1) return;
    dust(player.position.x, player.position.z, dodgeDir.x, dodgeDir.z, 3);
    dashTimer = DASH_WINDOW;
    setState('move');
  },
  jump(dt, hero) {
    steer(hero.def.speed * 1.05, dt, 5);
    if (wish.lengthSq() > 0.02) turnTo(Math.atan2(wish.x, wish.z), 8, dt);
    rise -= GRAVITY * dt; player.position.y += rise * dt;
    if (player.position.y > 0.35 && consume('attack')) { startAttack(hero.def.air); return; }
    if (rise > 0 || player.position.y > 0) return;
    player.position.y = 0; landTimer = 0.34;
    hero.play('land', 0.09, 1.7, 0.08);
    dust(player.position.x, player.position.z, 0, 0, 6); playSound('thud');
    setState('move');
  },
  block(dt, hero) {
    const { def } = hero;
    if (tryActions(counterAttack)) return;
    if (!controls.block) { setState('move'); return; }
    steer(BLOCK_SPEED, dt);
    turnTo(aimYaw(4), 13, dt);
    const guard = hero.current.upper;
    if (guard.time >= def.guardHold) guard.paused = true;
    if (wish.lengthSq() > 0.02) {
      const back = wish.x * Math.sin(player.yaw) + wish.z * Math.cos(player.yaw) < -0.1;
      hero.playHalf('lower', back ? 'walk_back' : 'walk', 0.16, 1.5);
    } else {
      const legs = hero.playHalf('lower', def.guard, 0.16, 1);
      if (legs.time >= def.guardHold) legs.paused = true;
    }
  },
  knocked(dt, hero) {
    wish.set(0, 0, 0); steer(0, dt, 4);
    if (!gettingUp && stateTime > 0.6) { gettingUp = true; hero.play('roll', 0.12, 1.7, 0.8); }
    if (stateTime < 1.0) return;
    safeTimer = 0.45; setState('move');
  },
  dead(dt) { wish.set(0, 0, 0); steer(0, dt, 4); },
};

function findNearby() {
  player.nearby = null; let best = 1; // the closest thing wins when several are in reach
  for (let i = 0; i < interactables.length; i++) {
    const t = interactables[i]; if (t.on === false) continue;
    const near = Math.hypot(t.x - player.position.x, t.z - player.position.z) / t.range; if (near < best) { best = near; player.nearby = t; }
  }
  if (player.nearby && player.state === 'move' && consume('interact')) player.nearby.use();
}

/** Puts the hero somewhere at once. */
export function movePlayer(x, z, yaw = player.yaw) { player.position.set(x, 0, z); player.velocity.set(0, 0, 0); player.yaw = yaw; setState('move'); if (player.hero) { player.hero.idle(0); place(); player.hero.update(0); if (player.hero.cape) player.hero.cape.reset(); } syncVitals(); }

function place() {
  player.hero.root.position.copy(player.position);
  player.hero.root.rotation.y = player.yaw;
  heroLight.position.set(player.position.x + 1.1, 2.5, player.position.z + 1.3);
}

/** Tells combat.js where the hero is and whether they can be hurt. */
function syncVitals() {
  const { state } = player;
  vitals.velocityX = player.velocity.x; vitals.velocityZ = player.velocity.z;
  vitals.position.copy(player.position); vitals.yaw = player.yaw;
  vitals.safe = safeTimer > 0 || (state === 'dodge' && stateTime > SAFE_FROM && stateTime < SAFE_TO) || (state === 'knocked' && stateTime > 0.12);
  vitals.guarding = state === 'block'; vitals.guardAge = stateTime;
}

export function updatePlayer(dt) {
  const { hero } = player;
  if (vitals.dead && player.state !== 'dead') onHurt(0, 0, 0, false); // venom can finish a hero too
  stateTime += dt; comboTimer -= dt; dashTimer -= dt; safeTimer -= dt;
  wish.copy(SCREEN_RIGHT).multiplyScalar(controls.moveX).addScaledVector(SCREEN_UP, controls.moveY);
  STATES[player.state](dt, hero);
  const ease = Math.exp(-5 * dt); vitals.pullX *= ease; vitals.pullZ *= ease; // an undertow drags at the feet
  player.position.x += (player.velocity.x + vitals.pullX) * dt;
  player.position.z += (player.velocity.z + vitals.pullZ) * dt;
  resolveCollisions(player.position, RADIUS);
  findNearby();
  syncVitals();
  place();
  hero.update(dt);
  if (hero.cape) hero.cape.update(dt);
  const at = player.state === 'attack' ? began + stateTime * attack.rate : -1;
  traceBlades(hero.blades, at >= 0 && !!attack.cut && at >= attack.cut[0] && at <= attack.cut[1]);
}
