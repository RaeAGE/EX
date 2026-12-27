import { Melt } from './rig.js';
import { haunt } from './haunt.js';
import { CRAFT, ARRIVALS, clearCraft, updateCraft, makeLances } from './bosscraft.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { scene, shakeCamera } from './world.js';
import { MONSTERS, POOL } from './bestiary.js';
import { foes, vitals, hurtHero } from './combat.js';
import { warnCircle, warnCone, shockwave, spit, eruption, cancelWarnings, blast, venomPool } from './hazards.js';
import { SPECIAL, ENTRY, TRAITS, remember } from './brains.js';
import { resolveCollisions, detour } from './ground.js';
import { dust, sparks, mote } from './effects.js';
import { crackFloor } from './trail.js';
import { playSound } from './audio.js';

const HERO_RADIUS = 0.42, BURST = { reach: 2.3, damage: 24 }; // what a molten elite leaves
const pick = new THREE.Vector3();
let attackers = 0, attackLimit = 2, toughness = 1, haste = 1, bulk = 1;
/** How many melee monsters may swing at once, how much their health is multiplied by, and today's pace and size. */
export function setAggression(n, tough = 1, pace = 1, size = 1) { attackLimit = n; toughness = tough; haste = pace; bulk = size; }

class Monster {
  constructor(kind, model, clips, tex) {
    this.kind = kind; this.def = MONSTERS[kind];
    this.position = new THREE.Vector3(0, -50, 0); this.velocity = new THREE.Vector3(); this.goal = new THREE.Vector3();
    this.yaw = 0; this.hp = 0; this.active = false; this.targetable = false; this.state = 'off';
    this.root = new THREE.Group(); this.root.scale.setScalar(this.def.scale); this.root.visible = false;
    const body = clone(model); body.position.z = this.def.offset || 0; this.root.add(body); scene.add(this.root);
    this.uniforms = { gone: { value: 0 }, flash: { value: 0 }, ice: { value: 0 }, rim: { value: new THREE.Color(0.16, 0.34, 0.42) } };
    const rock = this.def.skin === 'rock', std = (o) => haunt(new THREE.MeshStandardMaterial(o), this.uniforms);
    const materials = {
      hide: std(rock ? { map: tex.rock_color, normalMap: tex.rock_normal, vertexColors: true, roughness: 0.88, side: THREE.DoubleSide }
        : { map: tex.worn, bumpMap: tex.worn, bumpScale: 1.6, vertexColors: true, roughness: kind === 'widow' ? 0.4 : 0.72, metalness: kind === 'widow' ? 0.25 : 0, side: THREE.DoubleSide }),
      metal: std({ map: tex.worn, vertexColors: true, metalness: 0.85, roughness: 0.48, side: THREE.DoubleSide }),
      cloth: haunt(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), this.uniforms, kind !== 'drake'),
      glow: haunt(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), this.uniforms),
    };
    body.traverse((o) => {
      if (!o.isMesh) return;
      const name = materials[o.name] ? o.name : o.parent.name;
      o.material = materials[name]; o.castShadow = o.receiveShadow = name !== 'glow'; o.frustumCulled = false;
    });
    const bones = []; body.traverse((o) => { if (o.isBone) bones.push(o); }); this.melt = new Melt(bones);
    this.mixer = new THREE.AnimationMixer(body); this.actions = {}; this.current = null;
    const loops = new Set([this.def.clips.idle, this.def.clips.walk, this.def.clips.run]);
    const wanted = new Set([...Object.values(this.def.clips), ...[...this.def.attacks, this.def.awaken || {}].flatMap((a) => [a.clip, ...(a.events || []).map((e) => e.clip)]), ...(this.def.extra || [])]);
    for (const clip of clips) if (wanted.has(clip.name)) {
      const action = this.mixer.clipAction(clip);
      if (!loops.has(clip.name)) { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; }
      this.actions[clip.name] = action;
    }
  }

  play(name, fade = 0.16, rate = 1, at = -1) {
    const next = this.actions[name], now = this.current;
    if (next === now && at < 0) { next.timeScale = rate; return; }
    this.melt.restore();
    if (next !== now) { if (now) now.stop(); next.reset().setEffectiveWeight(1); }
    if (at >= 0) next.time = at; this.melt.change(now ? fade : 0);
    next.enabled = true; next.paused = false; next.timeScale = rate; next.play();
    this.current = next;
  }
  set(state) { if (this.state === 'attack') attackers--; this.state = state; this.time = 0; if (state === 'attack') attackers++; }

  /** `trait` makes an elite; `health` scales what is raised or summoned. */
  spawn(x, z, power, { trait = null, health = 1, minion = health < 1 } = {}) {
    const { def } = this, elite = trait ? TRAITS[trait] : null;
    this.position.set(x, 0, z); this.velocity.set(0, 0, 0); this.power = power * (elite ? 1.25 : 1); this.trait = trait;
    this.yaw = Math.atan2(vitals.position.x - x, vitals.position.z - z);
    this.hp = def.hp * toughness * health * (elite ? 2.1 : 1); this.maxHp = this.hp; this.ward = trait === 'warded' ? this.maxHp * 0.4 : 0;
    this.strain = 0; this.wear = 0; this.cool = 0.25 + Math.random() * 0.6; this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.phase = 0; this.pace = def.boss ? 1 : haste; this.tempo = this.pace; this.immune = false; this.frozen = 0; this.chill = 0; this.chills = 0; this.rage = 0; this.fuse = 0; this.coiled = 0; this.minion = minion; this.hid = false; this.scorn = 1; this.face = this.yaw;
    this.root.scale.setScalar(def.scale * (elite ? 1.16 : 1) * (def.boss ? 1 : bulk));
    this.uniforms.gone.value = 0; this.uniforms.flash.value = 0; this.uniforms.ice.value = 0;
    if (elite) this.uniforms.rim.value.setRGB(...elite.rim); else this.uniforms.rim.value.setRGB(0.16, 0.34, 0.42);
    this.melt.restore(); this.mixer.stopAllAction(); this.current = null;
    this.active = true; this.targetable = false; this.root.visible = true; this.attack = null;
    this.set('rise'); this.entry = ENTRY[def.entry] || ARRIVALS[def.entry];
    this.play(def.clips.rise, 0, this.entry.rate, this.entry.at);
    this.entry.begin(this);
  }

  /** Called by combat.js when a blow lands. Returns 'guarded' if it was turned aside. */
  hurt(amount, dirX, dirZ, knock, stagger, magic = false) {
    const { def } = this, facing = dirX * Math.sin(this.yaw) + dirZ * Math.cos(this.yaw);
    if (this.immune) return 'guarded';
    if (this.coiled > 0) amount *= 0.25;
    if (def.shield && !magic && this.frozen <= 0 && facing < -0.3 && (this.state === 'hunt' || (this.state === 'attack' && this.clock < this.attack.open))) {
      this.wear += stagger + amount * 0.25;
      if (this.wear < def.shield) return 'guarded';
      this.wear = 0; this.stun(2.6, 'sh_break'); playSound('crunch'); sparks(this.position.x, 1.2, this.position.z, 22, 0xffd08a, 6);
    }
    if (this.ward > 0) { this.ward -= amount; amount *= 0.12; if (this.ward <= 0) { sparks(this.position.x, 1.2, this.position.z, 26, 0xb47bff, 6); playSound('shatter'); } }
    if (this.frozen > 0) { amount *= 1.5; this.frozen = 0; this.chills = 0; sparks(this.position.x, 1.1, this.position.z, 26, 0x9fe8ff, 6); playSound('shatter'); }
    this.hp -= amount; this.uniforms.flash.value = 0.55;
    const heavy = def.poise > 60 ? 0.12 : 1;
    this.velocity.x += dirX * knock * heavy; this.velocity.z += dirZ * knock * heavy;
    if (this.hp <= 0) { this.die(); return 'hit'; }
    if (def.phases && this.phase < def.phases.length && this.hp / this.maxHp < def.phases[this.phase]) { this.phase++; this.tempo = this.pace * (1 + 0.28 * this.phase / (def.phases.length + 0.5)); this.immune = true; cancelWarnings(this); this.position.y = 0; this.begin(def.awaken); if (this.onPhase) this.onPhase(this); return 'hit'; }
    this.strain += stagger;
    const braced = this.state === 'attack' && this.attack.clip !== 'spit' && this.clock > this.attack.wind[0]; // committed swings are harder to stop
    if (this.state !== 'stunned' && this.strain >= def.poise * (braced ? 1.8 : 1)) { this.strain = 0; this.stun(def.boss ? 1.3 : def.poise > 60 ? 0.9 : 0.42); }
    return 'hit';
  }
  /** Grave Frost: slows, and on the fourth touch freezes solid. */
  freeze() {
    this.chill = 2.5; if (this.frozen > 0) return;
    if (++this.chills >= (this.def.boss ? 9 : 4)) { this.chills = 0; this.frozen = this.def.boss ? 0.8 : 1.7; cancelWarnings(this); this.position.y = 0; this.set('stunned'); this.left = this.frozen; playSound('freeze'); }
  }
  parried() { this.strain = 0; this.stun(this.def.boss ? 1.2 : 1.35); }
  stun(seconds, clip = this.def.clips.hit) {
    if (this.immune) return;
    cancelWarnings(this); this.position.y = 0; this.coiled = 0;
    this.set('stunned'); this.left = seconds;
    this.play(clip, 0.07, clip === 'sh_break' ? 0.6 : seconds > 0.8 ? 0.45 : 0.9, 0.02);
  }
  die() {
    this.targetable = false; this.immune = false; this.coiled = 0; this.frozen = 0; cancelWarnings(this); this.position.y = 0;
    this.set('dead'); this.play(this.def.clips.death, 0.1, this.def.deathRate || (this.def.boss ? 0.9 : 1.35), 0.1);
    if (this.def.volatile || this.trait === 'molten') { this.fuse = 0.75; warnCircle(this.position.x, this.position.z, (this.def.volatile || BURST).reach, 0.75, null); playSound('fuse'); } else if (this.def.moves === 'human' && !this.def.caster) remember(this.position.x, this.position.z);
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
    const until = (at) => { const slow = Math.max(0, attack.wind[0] - attack.from); return (slow / attack.wind[1] + (at - Math.max(attack.from, attack.wind[0]))) / this.tempo; };
    this.goal.copy(vitals.position); this.goal.y = 0; this.start = this.start || new THREE.Vector3(); this.start.copy(this.position);
    if (attack.jump) { // land just short of where the hero stands now
      pick.copy(this.goal).sub(this.position); const d = pick.length() || 1; this.goal.addScaledVector(pick, -Math.min(0.5, d) / d); resolveCollisions(this.goal, this.def.radius);
    }
    if (!attack.behind) this.yaw = Math.atan2(vitals.position.x - this.position.x, vitals.position.z - this.position.z);
    if (attack.stalk) this.mark = null; const w = attack.warn;
    if (w && w.arc) this.mark = warnCone(this.position.x, this.position.z, w.reach + 0.2, this.yaw, w.arc, until(w.at), this);
    else if (w && attack.jump) warnCircle(this.goal.x, this.goal.z, w.circle, until(w.at), this);
    else if (w) warnCircle(this.position.x + Math.sin(this.yaw) * w.ahead, this.position.z + Math.cos(this.yaw) * w.ahead, w.circle, until(w.at), this);
    if (this.def.feel === 'stone') playSound('stone');
    this.rammed = false; this.clipRate = 1;
  }

  event(e) {
    const special = SPECIAL[e.kind] || CRAFT[e.kind]; if (special) { special(this, e); return; }
    const { x, z } = this.position, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), hit = { knock: e.knock, heavy: e.heavy, from: this, poison: e.poison }, damage = e.damage * this.power;
    const dx = vitals.position.x - x, dz = vitals.position.z - z, d = Math.hypot(dx, dz);
    if (e.kind === 'lunge') { this.velocity.x += sin * e.speed; this.velocity.z += cos * e.speed; playSound(this.def.boss ? 'heavy' : 'swing'); }
    else if (e.kind === 'aim') this.yaw = Math.atan2(dx, dz);
    else if (e.kind === 'warnArc') warnCone(x, z, e.reach + 0.2, this.yaw + (e.turn || 0), e.arc, (e.until - e.at) / (e.at < this.attack.wind[0] ? this.attack.wind[1] : 1) / this.tempo, this);
    else if (e.kind === 'arc') {
      const a = Math.atan2(dx, dz) - this.yaw - (e.turn || 0), gap = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (d < e.reach + HERO_RADIUS && (gap < e.arc / 2 + 0.2 || (!e.turn && d < this.def.radius + 0.4)) && vitals.position.y < this.def.height * 0.75) this.bite(hurtHero(damage, x, z, hit), damage);
    } else if (e.kind === 'circle') {
      const cx = x + sin * (e.ahead || 0), cz = z + cos * (e.ahead || 0);
      if (Math.hypot(vitals.position.x - cx, vitals.position.z - cz) < e.reach + 0.2) hurtHero(damage, x, z, { ...hit, low: true });
      dust(cx, cz, 0, 0, 7);
      if (e.quake) shakeCamera(e.quake);
      if (e.ring) shockwave(cx, cz, e.ring, e.ringDamage * this.power, this);
      if (e.crack) { crackFloor(cx, cz, e.crack, this.def.tint || 0x22ff88); sparks(cx, 0.2, cz, 18, this.def.tint || 0x4dffa0, 5); playSound('slam'); } else playSound('thud');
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

  /** Vampiric elites heal from what they take. */
  bite(result, damage) { if (result === 'hit' && this.trait === 'vampiric') this.hp = Math.min(this.maxHp, this.hp + damage * 3); }

  think(dt, dist, yaw) {
    const { def } = this;
    const zeal = (this.rage > 0 ? 1.3 : 1) * (this.trait === 'swift' ? 1.3 : 1) * this.pace, turned = Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw))), pace = def.speed * zeal;
    this.cool -= dt * zeal * this.tempo;
    if (vitals.dead) { this.play(def.clips.idle, 0.3); return; }
    if (this.cool <= 0) {
      let total = 0, chosen = null;
      for (const a of def.attacks) {
        if ((a.phase || 0) > this.phase || dist < a.range[0] || dist > a.range[1] || (a.behind ? turned < 1.9 : def.boss && !a.ranged && turned > 0.9) || (!a.ranged && attackers >= attackLimit)) continue;
        total += a.weight; if (Math.random() * total < a.weight) chosen = a;
      }
      if (chosen) { this.begin(chosen); return; }
    }
    const lost = !def.kite && detour(this.position, vitals.position, pick); // cross by the bridges
    if (lost) yaw = Math.atan2(pick.x - this.position.x, pick.z - this.position.z);
    this.turn(yaw, dt);
    // Close in, hold a ring around the hero, or back away; sidestep while waiting.
    const waiting = this.cool > 0 || attackers >= attackLimit, want = def.kite ? def.preferred : waiting ? def.preferred + 0.9 : def.preferred;
    const push = lost ? 1 : dist > want + 0.3 ? 1 : dist < want - 0.6 ? -0.55 : 0, side = push > 0 ? 0 : def.boss ? 0 : 0.42 * this.strafe;
    if (Math.random() < dt * 0.35) this.strafe *= -1;
    const sin = Math.sin(yaw), cos = Math.cos(yaw), sx = (sin * push + cos * side) * pace, sz = (cos * push - sin * side) * pace, k = 1 - Math.exp(-7 * dt);
    this.velocity.x += (sx - this.velocity.x) * k; this.velocity.z += (sz - this.velocity.z) * k;
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    if (speed < 0.25) this.play(def.clips.idle, 0.22);
    else if (speed > def.speed * 0.62 && def.clips.run !== def.clips.walk) this.play(def.clips.run, 0.18, def.runRate);
    else this.play(def.clips.walk, 0.18, def.clips.run === def.clips.walk ? def.runRate * Math.max(0.45, speed / def.speed) : 1.3 * (push < 0 ? -1 : 1));
    if (def.stomp && speed > 0.4) { const beat = Math.floor(this.current.time / def.stomp); if (beat !== this.beat) { this.beat = beat; shakeCamera(0.035); dust(this.position.x, this.position.z, 0, 0, 2); playSound('thud'); } }
  }

  update(dt) {
    if (!this.active) return;
    this.chill -= dt; this.rage -= dt; this.coiled -= dt;
    if (this.frozen > 0) { this.frozen -= dt; }
    this.uniforms.ice.value += ((this.frozen > 0 ? 0.85 : this.chill > 0 ? 0.35 : 0) - this.uniforms.ice.value) * Math.min(1, dt * 12);
    if (this.chill > 0 && this.state !== 'dead' && this.state !== 'stunned') dt *= this.def.boss ? 0.82 : 0.6;
    this.time += dt;
    const { def, position: p, velocity: v } = this, dx = vitals.position.x - p.x, dz = vitals.position.z - p.z, dist = Math.hypot(dx, dz), yaw = Math.atan2(dx, dz);
    this.uniforms.flash.value = Math.max(0, this.uniforms.flash.value - dt * 7);
    if (def.burns && (this.state === 'hunt' || this.state === 'attack')) { this.hp -= this.maxHp * def.burns * dt; if (Math.random() < dt * 9) mote(p.x, 0.9, p.z, 0xff7a1a, 0.13); if (this.hp <= 0) this.die(); }
    this.strain = Math.max(0, this.strain - dt * def.poise * 0.45);
    let drag = 6;
    if (this.state === 'rise') {
      const length = this.entry.length;
      this.entry.update(this, dt);
      if (this.time > length * 0.55) this.targetable = true;
      if (this.time > length) { p.y = 0; this.uniforms.gone.value = 0; this.set('hunt'); }
    } else if (this.state === 'hunt') { drag = 0; this.think(dt, dist - HERO_RADIUS, yaw); }
    else if (this.state === 'attack') {
      const a = this.attack, slow = this.clock < a.wind[0], rate = (slow ? a.wind[1] : 1) * this.tempo;
      this.clock += dt * rate; this.current.timeScale = a.charge && !slow ? a.charge.rate || 2.3 : rate * (this.clipRate || 1);
      if (a.stalk) this.stalking(a.stalk, dt);
      if (slow && !a.jump && this.clock < a.wind[0] * 0.7 && this.mark && a.warn && a.warn.arc && this.mark.owner === this) { this.turn(yaw, dt, def.turn * 0.45); this.mark.mesh.rotation.y = this.yaw; }
      if (a.jump && this.clock > a.jump.from && this.clock <= a.jump.to + 0.05) {
        const f = Math.min(1, (this.clock - a.jump.from) / (a.jump.to - a.jump.from)), e = f * f * (3 - 2 * f);
        if (a.jump.lift) p.y = Math.sin(Math.PI * f) * a.jump.lift;
        p.x = this.start.x + (this.goal.x - this.start.x) * e; p.z = this.start.z + (this.goal.z - this.start.z) * e; v.set(0, 0, 0);
      }
      while (this.state === 'attack' && this.next < a.events.length && this.clock >= a.events[this.next].at) this.event(a.events[this.next++]);
      if (this.state === 'attack' && this.clock >= a.end) {
        this.immune = false; this.clipRate = 1; p.y = 0;
        const chain = a.chain && this.phase >= a.chain.phase && dist < a.chain.reach && Math.random() < a.chain.odds ? def.attacks.find((k) => k.id === a.chain.to) : null;
        if (chain) this.begin(chain); else { this.cool = a.cool * (0.8 + Math.random() * 0.5); this.set('hunt'); }
      }
    } else if (this.state === 'stunned') { if ((this.left -= dt) <= 0) { this.cool = 0.15 + Math.random() * 0.3; this.set('hunt'); } }
    else if (this.state === 'dead') {
      if (this.fuse > 0 && (this.fuse -= dt) <= 0) { const b = def.volatile || BURST; blast(p.x, p.z, b.reach, b.damage * this.power, 75 * this.power); venomPool(p.x, p.z, true); this.time = Math.max(this.time, 1); }
      const wait = def.boss ? 2.2 : def.linger || 0.95; this.uniforms.gone.value = Math.max(0, Math.min(1, (this.time - wait) / 1.1));
      if (this.time > wait + 1.15) { this.active = false; this.root.visible = false; this.state = 'off'; return; }
    }
    if (this.state === 'attack' && this.attack.charge) this.charging(dt, dist);
    else if (drag) { const k = Math.exp(-drag * dt); v.x *= k; v.z *= k; }
    p.x += v.x * dt; p.z += v.z * dt;
    if (this.state !== 'dead') this.crowd(dist, dx, dz);
    resolveCollisions(p, def.radius * 0.8);
    this.face += Math.atan2(Math.sin(this.yaw - this.face), Math.cos(this.yaw - this.face)) * (1 - Math.exp(-(def.boss ? 11 : 18) * dt)); // big bodies swing round instead of snapping
    this.root.position.copy(p); if (def.lift) this.root.position.y += def.lift; this.root.rotation.y = this.face;
    this.root.visible = dist < 17 && !(this.hid && Math.abs(p.y) > Math.abs(this.attack ? this.attack.stalk.height : 9) * 0.97); // off screen: no need to draw it
    if (this.frozen <= 0) { this.melt.restore(); this.mixer.update(dt); this.melt.keep(); this.melt.solve(dt); }
  }

  /** Leaves the floor, hunts the hero with a warning circle, holds still for a beat, then comes down (or up) on it. */
  stalking(s, dt) {
    if (this.clock < s.from) return; const p = this.position;
    if (!this.hid && this.clock < s.at) { this.hid = true; this.targetable = false; this.mark = warnCircle(p.x, p.z, s.radius, (s.at - this.clock) / this.tempo, this); }
    if (!this.hid) return;
    const near = (this.clock - s.from) / 0.45, back = (s.at - this.clock) / 0.22, f = Math.max(0, Math.min(1, near, back)); p.y = s.height * f * f * (3 - 2 * f); this.velocity.set(0, 0, 0);
    if (this.clock < s.lock) { const dx = vitals.position.x - p.x, dz = vitals.position.z - p.z, d = Math.hypot(dx, dz), step = Math.min(d, s.speed * dt * this.tempo); if (d > 0.05) { p.x += dx / d * step; p.z += dz / d * step; this.yaw = Math.atan2(dx, dz); } if (s.height < 0 && Math.random() < dt * 22) sparks(p.x, 0.1, p.z, 2, 0x8fdcff, 1.6); }
    this.mark.mesh.position.x = p.x; this.mark.mesh.position.z = p.z;
    if (this.clock >= s.at) { this.hid = false; this.targetable = true; p.y = 0; }
  }

  /** Runs in a straight line. Meeting a wall or a pillar stuns the runner: bait it. */
  charging(dt, dist) {
    const { charge } = this.attack, v = this.velocity;
    if (this.clock < charge.from || this.clock > charge.to) { v.multiplyScalar(Math.exp(-7 * dt)); return; }
    v.set(Math.sin(this.yaw) * charge.speed, 0, Math.cos(this.yaw) * charge.speed);
    if (Math.random() < dt * 30) dust(this.position.x, this.position.z, -Math.sin(this.yaw) * 2, -Math.cos(this.yaw) * 2, 2);
    if (this.def.boss) shakeCamera(0.05);
    if (!this.rammed && dist < this.def.radius + HERO_RADIUS + 0.3) this.rammed = hurtHero(charge.damage * this.power, this.position.x, this.position.z, { knock: 10, heavy: true, from: null }) !== 'missed';
    pick.copy(this.position).addScaledVector(v, 0.1); const x = pick.x, z = pick.z; resolveCollisions(pick, this.def.radius * 0.8);
    if (charge.past && (vitals.position.x - this.position.x) * v.x + (vitals.position.z - this.position.z) * v.z < -charge.past * charge.speed) { this.clock = charge.to; return; } // thunders by, then wheels round
    if (Math.hypot(pick.x - x, pick.z - z) > charge.speed * 0.06) { v.set(0, 0, 0); shakeCamera(0.4); playSound('slam'); crackFloor(this.position.x, this.position.z, 5, this.def.tint || 0x22ff88); dust(this.position.x, this.position.z, 0, 0, 14); this.stun(charge.daze); }
  }

  /** Keeps bodies from overlapping each other and the hero. */
  crowd(dist, dx, dz) {
    if (this.hid) return;
    const gap = this.def.radius + HERO_RADIUS;
    if (this.targetable && dist < gap && dist > 1e-3 && !vitals.safe && vitals.position.y < 0.5) { const f = (gap - dist) / dist; this.position.x -= dx * f; this.position.z -= dz * f; }
    for (const o of foes) {
      if (o === this || !o.active || o.state === 'dead' || this.position.y > 1) continue;
      const ox = this.position.x - o.position.x, oz = this.position.z - o.position.z, d = Math.hypot(ox, oz), r = this.def.radius + o.def.radius;
      if (d < r && d > 1e-3) { const f = (r - d) / d * 0.5; this.position.x += ox * f; this.position.z += oz * f; }
    }
  }
}

/** Puts a waiting monster of this kind on the field. Returns it, or null if all are in use. */
export function spawnFoe(kind, x, z, power, options) {
  const foe = foes.find((f) => f.kind === kind && !f.active); if (!foe) return null;
  foe.spawn(x, z, power, options);
  return foe;
}
export function clearMonsters() { for (const m of foes) { if (m.active) m.set('off'); m.state = 'off'; m.active = m.targetable = false; m.root.visible = false; m.hid = false; } attackers = 0; clearCraft(); }
export function updateMonsters(dt) { for (const m of foes) m.update(dt); updateCraft(dt); }

export async function loadMonsters(manager) {
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder), textures = new THREE.TextureLoader(manager), tex = {}, moves = {}, models = {};
  await Promise.all([
    ...['worn', 'rock_color', 'rock_normal'].map(async (n) => { const t = await textures.loadAsync(`./assets/${n}.webp`); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (!/normal/.test(n)) t.colorSpace = THREE.SRGBColorSpace; tex[n] = t; }),
    ...['moves', 'more_moves', 'widow_moves'].map(async (n) => { moves[n] = (await loader.loadAsync(`./assets/${n}.glb`)).animations; }),
    ...Object.keys(MONSTERS).map(async (k) => { const g = await loader.loadAsync(`./assets/${k}.glb`); models[k] = g.scene; if (g.animations.length) moves[k] = g.animations; }),
  ]);
  makeLances(); moves.human = [...moves.moves, ...moves.more_moves];
  for (const kind of Object.keys(MONSTERS)) for (let i = 0; i < POOL[kind]; i++) foes.push(new Monster(kind, models[kind], moves[MONSTERS[kind].moves], tex));
}
