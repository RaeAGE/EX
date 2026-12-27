import * as THREE from 'three';
import { camera, heroLight, SCREEN_UP, SCREEN_RIGHT, shakeCamera } from './world.js';
import { controls, consume } from './controls.js';
import { resolveCollisions, interactables } from './dungeon.js';
import { dust, sparks } from './effects.js';
import { traceBlades, crackFloor, setTrailColors } from './trail.js';
import { playSound } from './audio.js';

const BLOCK_SPEED = 1.7, RADIUS = 0.42;
const DODGE_TIME = 0.56, ROLL_FROM = 0.14, ROLL_TO = 1.24; // the useful part of the roll clip

export const player = {
  position: new THREE.Vector3(0, 0, 1.5),
  velocity: new THREE.Vector3(),
  yaw: Math.PI * 0.25,
  state: 'move',               // 'move' | 'attack' | 'dodge' | 'block'
  nearby: null,                // interactable in reach
  hero: null,
};

let stateTime = 0, combo = 0, lunged = false, landed = false, attack = null, stepTimer = 0, comboTimer = 0;
const dodgeDir = new THREE.Vector3(), wish = new THREE.Vector3(), aim = new THREE.Vector3(), point = new THREE.Vector3();
const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
const chestPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9);

/** Swaps who the player controls. */
export function setPlayerHero(hero) {
  player.hero = hero;
  player.velocity.set(0, 0, 0);
  combo = 0;
  setTrailColors(hero.def.trail);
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

/** Facing for attacks and blocking: the mouse on PC, otherwise the stick direction. */
function aimYaw() {
  if (controls.mode === 'keyboard') {
    ray.setFromCamera(pointer.set(controls.pointerX, controls.pointerY), camera);
    if (ray.ray.intersectPlane(chestPlane, aim)) {
      aim.sub(player.position);
      if (aim.x * aim.x + aim.z * aim.z > 0.1) return Math.atan2(aim.x, aim.z);
    }
  } else if (wish.lengthSq() > 0.02) return Math.atan2(wish.x, wish.z);
  return player.yaw;
}

function startAttack() {
  const list = player.hero.def.combo;
  if (comboTimer <= 0) combo = 0;
  attack = list[combo];
  combo = (combo + 1) % list.length;
  lunged = landed = false;
  player.yaw = aimYaw();
  setState('attack');
  player.hero.holding = false;
  player.hero.play(attack.clip, 0.08, attack.rate, attack.from);
}

function startDodge() {
  if (wish.lengthSq() > 0.02) dodgeDir.copy(wish).normalize();
  else dodgeDir.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  player.yaw = Math.atan2(dodgeDir.x, dodgeDir.z);
  setState('dodge');
  player.hero.holding = false;
  player.hero.play('roll', 0.06, (ROLL_TO - ROLL_FROM) / DODGE_TIME, ROLL_FROM);
  playSound('dodge');
  dust(player.position.x, player.position.z, -dodgeDir.x, -dodgeDir.z, 7);
}

/** Starts a dodge or swing if one is queued. Dodging always wins. */
function tryActions() {
  if (consume('dodge')) { startDodge(); return true; }
  if (consume('attack')) { startAttack(); return true; }
  return false;
}

function steer(speed, dt, response = 12) {
  const k = 1 - Math.exp(-response * dt);
  player.velocity.x += (wish.x * speed - player.velocity.x) * k;
  player.velocity.z += (wish.z * speed - player.velocity.z) * k;
}

/** The heavy finisher: molten cracks, sparks and a camera kick where the blade lands. */
function slam(reach) {
  const { def } = player.hero;
  point.set(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(reach).add(player.position);
  crackFloor(point.x, point.z, 4.6, def.glow);
  sparks(point.x, 0.1, point.z, 26, def.glow, 5);
  dust(point.x, point.z, 0, 0, 9);
  shakeCamera(0.16);
  playSound('slam');
}

const STATES = {
  move(dt, hero) {
    const { def } = hero;
    if (tryActions()) return;
    if (controls.block) { setState('block'); hero.holding = false; hero.playHalf('upper', def.guard, 0.1, 1.6, Math.max(0, def.guardHold - 0.3)); playSound('block'); return; }
    steer(def.speed, dt);
    const amount = wish.length();
    if (amount > 0.05) {
      hero.holding = false;
      turnTo(Math.atan2(wish.x, wish.z), 14, dt);
      if (amount < 0.45) hero.play('walk', 0.18, 0.8 + amount * 2.2); else hero.play(def.run, 0.16, def.runRate * (0.55 + amount * 0.45));
      stepTimer -= dt * (0.4 + amount * 0.6);
      if (stepTimer <= 0) { stepTimer = 0.32; playSound('step'); if (amount > 0.6) dust(player.position.x, player.position.z, 0, 0, 1); }
    } else { hero.idle(); stepTimer = 0.08; }
  },
  attack(dt, hero) {
    const at = attack.from + stateTime * attack.rate; // where we are in the clip
    wish.multiplyScalar(0.1);
    steer(hero.def.speed, dt, 9);
    if (!lunged && at >= attack.cut[0] - 0.06) {
      lunged = true;
      player.velocity.x += Math.sin(player.yaw) * attack.lunge;
      player.velocity.z += Math.cos(player.yaw) * attack.lunge;
      playSound(attack.sound);
      if (attack.shake) shakeCamera(attack.shake);
    }
    if (attack.impact && !landed && at >= attack.impact) { landed = true; slam(attack.reach); }
    if (at < attack.next) return;
    comboTimer = 0.45;
    if (tryActions()) return;
    if (at >= attack.end || controls.block || controls.moveX || controls.moveY) setState('move');
  },
  dodge(dt, hero) {
    const f = Math.min(stateTime / DODGE_TIME, 1);
    player.velocity.copy(dodgeDir).multiplyScalar(hero.def.dodgeSpeed * (1 - f * f * 0.75));
    if (f < 1) return;
    dust(player.position.x, player.position.z, dodgeDir.x, dodgeDir.z, 3);
    setState('move');
  },
  block(dt, hero) {
    const { def } = hero;
    if (tryActions()) return;
    if (!controls.block) { setState('move'); return; }
    steer(BLOCK_SPEED, dt);
    turnTo(aimYaw(), 13, dt);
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
};

function findNearby() {
  player.nearby = null;
  for (let i = 0; i < interactables.length; i++) {
    const t = interactables[i];
    if (Math.hypot(t.x - player.position.x, t.z - player.position.z) < t.range) player.nearby = t;
  }
  if (player.nearby && player.state === 'move' && consume('interact')) player.nearby.use();
}

function place() {
  player.hero.root.position.copy(player.position);
  player.hero.root.rotation.y = player.yaw;
  heroLight.position.set(player.position.x + 1.1, 2.5, player.position.z + 1.3);
}

export function updatePlayer(dt) {
  const { hero } = player;
  stateTime += dt; comboTimer -= dt;
  wish.copy(SCREEN_RIGHT).multiplyScalar(controls.moveX).addScaledVector(SCREEN_UP, controls.moveY);
  STATES[player.state](dt, hero);
  player.position.x += player.velocity.x * dt;
  player.position.z += player.velocity.z * dt;
  resolveCollisions(player.position, RADIUS);
  findNearby();
  place();
  hero.update(dt);
  if (hero.cape) hero.cape.update(dt);
  const at = player.state === 'attack' ? attack.from + stateTime * attack.rate : -1;
  traceBlades(hero.blades, at >= 0 && at >= attack.cut[0] && at <= attack.cut[1]);
}
