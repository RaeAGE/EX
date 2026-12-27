import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { scene, shakeCamera } from './world.js';
import { MONSTERS, POOL } from './bestiary.js';
import { foes, vitals, hurtHero } from './combat.js';
import { warnCircle, warnCone, shockwave, spit, eruption, cancelWarnings } from './hazards.js';
import { resolveCollisions } from './dungeon.js';
import { dust, sparks } from './effects.js';
import { crackFloor } from './trail.js';
import { playSound } from './audio.js';

const MAX_ATTACKERS = 2, HERO_RADIUS = 0.42;
const pick = new THREE.Vector3();
let attackers = 0;

/** Adds a cold edge light, a white hit-flash and a grave-fire dissolve to a material. */
function haunt(material, uniforms) {
  const lit = material.isMeshStandardMaterial;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float gone, flash;').replace('#include <dithering_fragment>', `#include <dithering_fragment>
      ${lit ? 'gl_FragColor.rgb += vec3(0.16, 0.34, 0.42) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);' : ''}
      if (gone > 0.0) { float n = fract(sin(dot(floor(vRest * 17.0), vec3(12.99, 78.23, 37.72))) * 43758.5) * 0.7 + fract(sin(dot(floor(vRest * 43.0), vec3(39.3, 11.1, 83.1))) * 24634.6) * 0.3;
        if (n < gone * 1.05) discard; if (n < gone * 1.05 + 0.1) gl_FragColor.rgb = vec3(0.35, 1.0, 0.62); }
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.95, 0.88), flash);`);
  };
  material.customProgramCacheKey = () => `haunt${lit}`;
  return material;
}

class Monster {
  constructor(kind, model, clips, tex) {
    this.kind = kind; this.def = MONSTERS[kind];
    this.position = new THREE.Vector3(0, -50, 0); this.velocity = new THREE.Vector3(); this.goal = new THREE.Vector3();
    this.yaw = 0; this.hp = 0; this.active = false; this.targetable = false; this.state = 'off';
    this.root = new THREE.Group(); this.root.scale.setScalar(this.def.scale); this.root.visible = false;
    const body = clone(model); this.root.add(body); scene.add(this.root);
    this.uniforms = { gone: { value: 0 }, flash: { value: 0 } };
    const rock = this.def.skin === 'rock', std = (o) => haunt(new THREE.MeshStandardMaterial(o), this.uniforms);
    const materials = {
      hide: std(rock ? { map: tex.rock_color, normalMap: tex.rock_normal, vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }
        : { map: tex.worn, bumpMap: tex.worn, bumpScale: 1.6, vertexColors: true, roughness: kind === 'widow' ? 0.4 : 0.72, metalness: kind === 'widow' ? 0.25 : 0, side: THREE.DoubleSide }),
      metal: std({ map: tex.worn, vertexColors: true, metalness: 0.85, roughness: 0.48, side: THREE.DoubleSide }),
      cloth: std({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
      glow: haunt(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), this.uniforms),
    };
    body.traverse((o) => {
      if (!o.isMesh) return;
      const name = materials[o.name] ? o.name : o.parent.name;
      o.material = materials[name]; o.castShadow = o.receiveShadow = name !== 'glow'; o.frustumCulled = false;
    });
    this.mixer = new THREE.AnimationMixer(body); this.actions = {}; this.current = null;
    const loops = new Set([this.def.clips.idle, this.def.clips.walk, this.def.clips.run]);
    const wanted = new Set([...Object.values(this.def.clips), ...this.def.attacks.map((a) => a.clip)]);
    for (const clip of clips) if (wanted.has(clip.name)) {
      const action = this.mixer.clipAction(clip);
      if (!loops.has(clip.name)) { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; }
      this.actions[clip.name] = action;
    }
  }

  play(name, fade = 0.16, rate = 1, at = -1) {
    const next = this.actions[name], now = this.current;
    if (next === now && at < 0) { next.timeScale = rate; return; }
    if (next !== now) { next.reset().setEffectiveWeight(1); if (now) next.crossFadeFrom(now, fade, false); }
    if (at >= 0) next.time = at;
    next.enabled = true; next.paused = false; next.timeScale = rate; next.play();
    this.current = next;
  }
  set(state) { if (this.state === 'attack') attackers--; this.state = state; this.time = 0; if (state === 'attack') attackers++; }

  spawn(x, z, power) {
    this.position.set(x, 0, z); this.velocity.set(0, 0, 0); this.power = power;
    this.yaw = Math.atan2(vitals.position.x - x, vitals.position.z - z);
    this.hp = this.def.hp * power; this.maxHp = this.hp; this.strain = 0; this.cool = 0.25 + Math.random() * 0.6; this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.uniforms.gone.value = 0; this.uniforms.flash.value = 0;
    this.mixer.stopAllAction(); this.current = null;
    this.active = true; this.targetable = false; this.root.visible = true; this.attack = null;
    this.set('rise');
    this.play(this.def.clips.rise, 0, this.kind === 'hollow' ? 1.9 : 1.3, this.kind === 'hollow' ? 1.0 : 0);
    if (this.kind === 'widow') this.position.y = 7;
    if (this.kind === 'colossus') { this.position.y = -3.2; shakeCamera(0.2); playSound('quake'); crackFloor(x, z, 6, 0x22ff88); }
  }

  /** Called by combat.js when a blow lands. */
  hurt(amount, dirX, dirZ, knock, stagger) {
    this.hp -= amount; this.uniforms.flash.value = 0.55;
    const heavy = this.def.poise > 60 ? 0.12 : 1;
    this.velocity.x += dirX * knock * heavy; this.velocity.z += dirZ * knock * heavy;
    if (this.hp <= 0) { this.die(); return; }
    this.strain += stagger;
    const braced = this.state === 'attack' && this.attack.clip !== 'spit' && this.clock > this.attack.wind[0]; // committed swings are harder to stop
    if (this.strain >= this.def.poise * (braced ? 1.8 : 1)) { this.strain = 0; this.stun(this.def.boss ? 1.5 : 0.42); }
  }
  parried() { this.strain = 0; this.stun(this.def.boss ? 1.2 : 1.35); }
  stun(seconds) {
    cancelWarnings(this); this.position.y = 0;
    this.set('stunned'); this.left = seconds;
    this.play(this.def.clips.hit, 0.07, seconds > 0.8 ? 0.45 : 0.9, 0.02);
  }
  die() {
    this.targetable = false; cancelWarnings(this); this.position.y = 0;
    this.set('dead'); this.play(this.def.clips.death, 0.1, this.def.boss ? 0.9 : 1.35, 0.1);
    playSound(this.def.sound); if (this.def.boss) shakeCamera(0.25);
    if (this.onDeath) this.onDeath(this);
  }

  turn(yaw, dt, rate = this.def.turn) {
    const gap = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    this.yaw += gap * (1 - Math.exp(-rate * dt));
  }

  begin(attack) {
    this.attack = attack; this.set('attack'); this.clock = attack.from; this.next = 0; this.aimed = true;
    this.play(attack.clip, 0.12, attack.wind[1], attack.from);
    // Seconds until clip time `at`, allowing for the slowed wind-up.
    const until = (at) => { const slow = Math.max(0, attack.wind[0] - attack.from); return slow / attack.wind[1] + (at - Math.max(attack.from, attack.wind[0])); };
    this.goal.copy(vitals.position); this.goal.y = 0; this.start = this.start || new THREE.Vector3(); this.start.copy(this.position);
    if (attack.jump) { // land just short of where the hero stands now
      pick.copy(this.goal).sub(this.position); const d = pick.length() || 1; this.goal.addScaledVector(pick, -Math.min(0.5, d) / d); resolveCollisions(this.goal, this.def.radius);
    }
    this.yaw = Math.atan2(vitals.position.x - this.position.x, vitals.position.z - this.position.z);
    const w = attack.warn;
    if (w && w.arc) this.mark = warnCone(this.position.x, this.position.z, w.reach + 0.2, this.yaw, w.arc, until(w.at), this);
    else if (w && attack.jump) warnCircle(this.goal.x, this.goal.z, w.circle, until(w.at), this);
    else if (w) warnCircle(this.position.x + Math.sin(this.yaw) * w.ahead, this.position.z + Math.cos(this.yaw) * w.ahead, w.circle, until(w.at), this);
    if (this.def.boss) playSound('stone');
  }

  event(e) {
    const { x, z } = this.position, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), hit = { knock: e.knock, heavy: e.heavy, from: this, poison: e.poison }, damage = e.damage * this.power;
    const dx = vitals.position.x - x, dz = vitals.position.z - z, d = Math.hypot(dx, dz);
    if (e.kind === 'lunge') { this.velocity.x += sin * e.speed; this.velocity.z += cos * e.speed; playSound(this.def.boss ? 'heavy' : 'swing'); }
    else if (e.kind === 'aim') this.yaw = Math.atan2(dx, dz);
    else if (e.kind === 'warnArc') warnCone(x, z, e.reach + 0.2, this.yaw, e.arc, e.until - e.at, this);
    else if (e.kind === 'arc') {
      const gap = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - this.yaw), Math.cos(Math.atan2(dx, dz) - this.yaw)));
      if (d < e.reach + HERO_RADIUS && (gap < e.arc / 2 + 0.2 || d < this.def.radius + 0.4) && vitals.position.y < this.def.height * 0.75) hurtHero(damage, x, z, hit);
    } else if (e.kind === 'circle') {
      const cx = x + sin * (e.ahead || 0), cz = z + cos * (e.ahead || 0);
      if (Math.hypot(vitals.position.x - cx, vitals.position.z - cz) < e.reach + 0.2) hurtHero(damage, x, z, { ...hit, low: true });
      dust(cx, cz, 0, 0, 7);
      if (e.quake) shakeCamera(e.quake);
      if (e.ring) shockwave(cx, cz, e.ring, e.ringDamage * this.power, this);
      if (e.crack) { crackFloor(cx, cz, e.crack, 0x22ff88); sparks(cx, 0.2, cz, 18, 0x4dffa0, 5); playSound('slam'); } else playSound('thud');
    } else if (e.kind === 'spit') { spit(x + sin * 0.9, 1.0, z + cos * 0.9, vitals.position.x, vitals.position.z, damage); playSound('hiss'); }
    else if (e.kind === 'erupt') {
      if (e.quake) shakeCamera(e.quake);
      for (let i = 0; i < e.count; i++) {
        const a = Math.random() * 6.28, r = i === 0 ? 0 : e.spread * (0.55 + Math.random() * 0.6);
        pick.set(vitals.position.x + Math.cos(a) * r, 0, vitals.position.z + Math.sin(a) * r); resolveCollisions(pick, 0.3);
        eruption(pick.x, pick.z, 1.15, damage, 0.95 + i * 0.08, this);
      }
    }
  }

  think(dt, dist, yaw) {
    const { def } = this;
    this.cool -= dt;
    if (vitals.dead) { this.play(def.clips.idle, 0.3); return; }
    if (this.cool <= 0) {
      let total = 0, chosen = null;
      for (const a of def.attacks) {
        if (dist < a.range[0] || dist > a.range[1] || (!a.ranged && attackers >= MAX_ATTACKERS)) continue;
        total += a.weight; if (Math.random() * total < a.weight) chosen = a;
      }
      if (chosen) { this.begin(chosen); return; }
    }
    this.turn(yaw, dt);
    // Close in, hold a ring around the hero, or back away; sidestep while waiting.
    const waiting = this.cool > 0 || attackers >= MAX_ATTACKERS, want = def.kite ? def.preferred : waiting ? def.preferred + 0.9 : def.preferred;
    const push = dist > want + 0.3 ? 1 : dist < want - 0.6 ? -0.55 : 0, side = push > 0 ? 0 : def.boss ? 0 : 0.42 * this.strafe;
    if (Math.random() < dt * 0.35) this.strafe *= -1;
    const sin = Math.sin(yaw), cos = Math.cos(yaw), sx = (sin * push + cos * side) * def.speed, sz = (cos * push - sin * side) * def.speed, k = 1 - Math.exp(-7 * dt);
    this.velocity.x += (sx - this.velocity.x) * k; this.velocity.z += (sz - this.velocity.z) * k;
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed < 0.25) this.play(def.clips.idle, 0.22);
    else if (speed > def.speed * 0.62 && def.clips.run !== def.clips.walk) this.play(def.clips.run, 0.18, def.runRate);
    else this.play(def.clips.walk, 0.18, def.clips.run === def.clips.walk ? def.runRate * Math.max(0.45, speed / def.speed) : 1.3 * (push < 0 ? -1 : 1));
    if (def.stomp && speed > 0.4) { const beat = Math.floor(this.current.time / def.stomp); if (beat !== this.beat) { this.beat = beat; shakeCamera(0.035); dust(this.position.x, this.position.z, 0, 0, 2); playSound('thud'); } }
  }

  update(dt) {
    if (!this.active) return;
    this.time += dt;
    const { def, position: p, velocity: v } = this, dx = vitals.position.x - p.x, dz = vitals.position.z - p.z, dist = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    this.uniforms.flash.value = Math.max(0, this.uniforms.flash.value - dt * 7);
    this.strain = Math.max(0, this.strain - dt * def.poise * 0.45);
    let drag = 6;
    if (this.state === 'rise') {
      const length = this.kind === 'hollow' ? 1.35 : this.kind === 'widow' ? 1.3 : 2.4;
      if (this.kind === 'widow') { const before = p.y; p.y = Math.max(0, 7 - this.time * this.time * 26); if (before > 0 && p.y === 0) { dust(p.x, p.z, 0, 0, 8); shakeCamera(0.05); playSound('thud'); } }
      if (this.kind === 'colossus') { p.y = Math.min(0, -3.2 + this.time * 2.2); if (Math.random() < dt * 20) dust(p.x + (Math.random() - 0.5) * 2, p.z + (Math.random() - 0.5) * 2, 0, 0, 1); }
      if (this.kind === 'hollow' && this.time < 0.8 && Math.random() < dt * 16) dust(p.x, p.z, 0, 0, 1);
      if (this.time > length * 0.55) this.targetable = true;
      if (this.time > length) { p.y = 0; this.set('hunt'); }
    } else if (this.state === 'hunt') { drag = 0; this.think(dt, dist - HERO_RADIUS, yaw); }
    else if (this.state === 'attack') {
      const a = this.attack, slow = this.clock < a.wind[0], rate = slow ? a.wind[1] : 1;
      this.clock += dt * rate; this.current.timeScale = rate;
      if (slow && !a.jump && this.clock < a.wind[0] * 0.7 && this.mark && a.warn && a.warn.arc && this.mark.owner === this) { this.turn(yaw, dt, def.turn * 0.45); this.mark.mesh.rotation.y = this.yaw; }
      if (a.jump && this.clock > a.jump.from && this.clock <= a.jump.to + 0.05) {
        const f = Math.min(1, (this.clock - a.jump.from) / (a.jump.to - a.jump.from)), e = f * f * (3 - 2 * f);
        p.x = this.start.x + (this.goal.x - this.start.x) * e; p.z = this.start.z + (this.goal.z - this.start.z) * e; v.set(0, 0, 0);
      }
      while (this.state === 'attack' && this.next < a.events.length && this.clock >= a.events[this.next].at) this.event(a.events[this.next++]);
      if (this.state === 'attack' && this.clock >= a.end) { this.cool = a.cool * (0.8 + Math.random() * 0.5); this.set('hunt'); }
    } else if (this.state === 'stunned') { if ((this.left -= dt) <= 0) { this.cool = 0.15 + Math.random() * 0.3; this.set('hunt'); } }
    else if (this.state === 'dead') {
      const wait = def.boss ? 2.2 : 0.95; this.uniforms.gone.value = Math.max(0, Math.min(1, (this.time - wait) / 1.1));
      if (this.time > wait + 1.15) { this.active = false; this.root.visible = false; this.state = 'off'; return; }
    }
    if (drag) { const k = Math.exp(-drag * dt); v.x *= k; v.z *= k; }
    p.x += v.x * dt; p.z += v.z * dt;
    if (this.state !== 'dead') this.crowd(dist, dx, dz);
    resolveCollisions(p, def.radius * 0.8);
    this.root.position.copy(p); this.root.rotation.y = this.yaw;
    this.root.visible = dist < 15; // off screen: no need to draw it
    this.mixer.update(dt);
  }

  /** Keeps bodies from overlapping each other and the hero. */
  crowd(dist, dx, dz) {
    const gap = this.def.radius + HERO_RADIUS;
    if (this.targetable && dist < gap && dist > 1e-3 && !vitals.safe && vitals.position.y < 0.5) { const f = (gap - dist) / dist; this.position.x -= dx * f; this.position.z -= dz * f; }
    for (const o of foes) {
      if (o === this || !o.active || o.state === 'dead') continue;
      const ox = this.position.x - o.position.x, oz = this.position.z - o.position.z, d = Math.hypot(ox, oz), r = this.def.radius + o.def.radius;
      if (d < r && d > 1e-3) { const f = (r - d) / d * 0.5; this.position.x += ox * f; this.position.z += oz * f; }
    }
  }
}

export function clearMonsters() { for (const m of foes) { if (m.active) m.set('off'); m.active = m.targetable = false; m.root.visible = false; } attackers = 0; }
export function updateMonsters(dt) { for (const m of foes) m.update(dt); }

export async function loadMonsters(manager) {
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder), textures = new THREE.TextureLoader(manager), tex = {}, moves = {}, models = {};
  await Promise.all([
    ...['worn', 'rock_color', 'rock_normal'].map(async (n) => { const t = await textures.loadAsync(`./assets/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (!/normal/.test(n)) t.colorSpace = THREE.SRGBColorSpace; tex[n] = t; }),
    ...['moves', 'widow_moves'].map(async (n) => { moves[n] = (await loader.loadAsync(`./assets/${n}.glb`)).animations; }),
    ...Object.keys(MONSTERS).map(async (k) => { models[k] = (await loader.loadAsync(`./assets/${k}.glb`)).scene; }),
  ]);
  for (const kind of Object.keys(MONSTERS)) for (let i = 0; i < POOL[kind]; i++) foes.push(new Monster(kind, models[kind], moves[MONSTERS[kind].moves], tex));
}
