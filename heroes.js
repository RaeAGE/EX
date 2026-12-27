import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Cape } from './cape.js';

// Everything that makes each hero different lives in this table.
// `trailStretch` is how far the fire reaches past the blade. Swing times are seconds into the clip: `from` start, `cut` when the blade leaves its trail,
// `next` when another swing or a step may take over, `end` when it finishes by itself.
export const HEROES = [
  {
    id: 'knight', name: 'The Ashen Knight', style: 'Greatsword. Slow and crushing.',
    speed: 4.5, dodgeSpeed: 8.6, run: 'jog', runRate: 1.12, idle: 'swing', frozenIdle: true, guard: 'guard_high', guardHold: 0.8,
    tints: { outfit: 0x8d8284, hands: 0xffffff }, glow: 0xff3a08,
    cape: { color: '#a3261c', top: 1.5, length: 1.2, w0: 0.2, w1: 0.36 },
    blades: [{ bone: 'hand_r', grip: [-0.835, 1.395, 0.45], tip: [-0.835, 1.395, 1.3] }],
    trailStretch: 1.22, trail: ['#fff0a0', '#ff7a1a', '#c21a06'],
    combo: [
      { clip: 'swing', rate: 1.35, from: 0.3, cut: [0.42, 0.76], next: 0.86, end: 1.2, lunge: 3.6, sound: 'heavy' },
      { clip: 'swing', rate: 1.5, from: 0.34, cut: [0.42, 0.76], next: 0.84, end: 1.2, lunge: 3.6, sound: 'heavy' },
      { clip: 'slam', rate: 1.35, from: 0.42, cut: [0.56, 0.82], next: 1.02, end: 1.45, lunge: 4.5, sound: 'heavy', impact: 0.8, reach: 1.75 },
    ],
  },
  {
    id: 'warden', name: 'The Grave Warden', style: 'Twin blades. Fast and relentless.',
    speed: 5.7, dodgeSpeed: 10, run: 'sprint', runRate: 1.0, idle: 'idle_blades', guard: 'guard_low', guardHold: 0.6,
    tints: { outfit: 0x9ab4c6, hands: 0x8a7c74 }, glow: 0x22b4ff,
    cape: { color: '#35505e', top: 1.5, length: 1.02, w0: 0.19, w1: 0.31 },
    blades: [{ bone: 'hand_r', grip: [-0.87, 1.395, 0.34], tip: [-0.94, 1.395, 0.74] }, { bone: 'hand_l', grip: [0.87, 1.395, 0.34], tip: [0.94, 1.395, 0.74] }],
    trailStretch: 1.9, trail: ['#e8fbff', '#39b6ff', '#123fae'],
    combo: [
      { clip: 'blades', rate: 1.35, from: 0.17, cut: [0.24, 0.52], next: 0.52, end: 0.72, lunge: 3, sound: 'swing' },
      { clip: 'blades', rate: 1.35, from: 0.5, cut: [0.54, 0.84], next: 0.84, end: 1.02, lunge: 3, sound: 'swing' },
      { clip: 'blades', rate: 1.4, from: 0.98, cut: [1.02, 1.34], next: 1.36, end: 1.6, lunge: 3, sound: 'swing' },
      { clip: 'cross', rate: 1.3, from: 0.28, cut: [0.38, 0.6], next: 0.78, end: 1.0, lunge: 5.5, sound: 'heavy', shake: 0.06 },
    ],
  },
  {
    id: 'huntress', name: 'The Cinder Huntress', style: 'War glaive. Long, sweeping reach.',
    speed: 5.1, dodgeSpeed: 9.4, run: 'spear_run', runRate: 0.95, idle: 'idle_spear', guard: 'guard_high', guardHold: 0.8,
    tints: { outfit: 0xb8877c, hands: 0xe0c4b2, hair: 0xd8d2ca }, glow: 0xff4a0c,
    blades: [{ bone: 'hand_r', grip: [-0.79, 1.37, 0.7], tip: [-0.79, 1.37, 1.56] }],
    trailStretch: 1.3, trail: ['#fff6c8', '#ffb03a', '#d8480c'],
    combo: [
      { clip: 'staff', rate: 1.05, from: 0, cut: [0.02, 0.24], next: 0.26, end: 0.5, lunge: 3, sound: 'swing' },
      { clip: 'staff', rate: 1.2, from: 0.24, cut: [0.25, 0.54], next: 0.58, end: 0.9, lunge: 3, sound: 'swing' },
      { clip: 'thrust', rate: 1.15, from: 0.24, cut: [0.34, 0.66], next: 0.74, end: 0.95, lunge: 8, sound: 'heavy', shake: 0.04 },
    ],
  },
];

const UPPER = /^(spine|neck|Head|clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/;
const ONCE = new Set(['slam', 'blades', 'cross', 'staff', 'thrust', 'roll', 'hit', 'death', 'interact', 'guard_high', 'guard_low', 'swing']);

function makeMaterials(def, tex) {
  const std = (o) => new THREE.MeshStandardMaterial(o);
  return {
    outfit: std({ map: tex[`${def.id}_outfit`], normalMap: tex.outfit_normal, normalScale: new THREE.Vector2(1, -1), roughnessMap: tex.outfit_orm, metalnessMap: tex.outfit_orm, metalness: 1, color: def.tints.outfit }),
    metal: std({ map: tex.worn, bumpMap: tex.worn, bumpScale: 1.2, vertexColors: true, metalness: 0.92, roughness: 0.38, side: THREE.DoubleSide }),
    cloth: std({ map: tex.worn, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }),
    hands: std({ map: def.id === 'huntress' ? tex.hands_f : tex.hands, color: def.tints.hands, roughness: 0.65 }),
    face: std({ map: tex.face, roughness: 0.6 }),
    hair: std({ map: tex.hair, color: def.tints.hair ?? 0xffffff, roughness: 0.7, side: THREE.DoubleSide }),
    eyes: std({ map: tex.eyes, roughness: 0.3 }),
  };
}

class Hero {
  constructor(def, gltf, clips, tex) {
    this.def = def;
    this.root = new THREE.Group();
    this.root.add(gltf.scene);
    const materials = makeMaterials(def, tex);
    this.bones = {};
    let skeleton;
    gltf.scene.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      const name = materials[o.name] ? o.name : o.parent.name;
      o.material = materials[name];
      o.castShadow = o.receiveShadow = name !== 'glow';
      o.frustumCulled = false;
      if (name === 'outfit') skeleton = o.skeleton;
    });
    gltf.scene.updateMatrixWorld(true);
    // Bones are at rest here, so rest-pose points convert straight into bone space.
    const local = (bone, p) => this.bones[bone].worldToLocal(new THREE.Vector3(...p));
    this.blades = def.blades.map((b) => ({ bone: this.bones[b.bone], grip: local(b.bone, b.grip), tip: local(b.bone, b.tip), stretch: def.trailStretch }));
    this.cape = def.cape ? new Cape(this, def.cape) : null;

    this.mixer = new THREE.AnimationMixer(gltf.scene);
    this.actions = {};
    for (const clip of clips) for (const half of ['upper', 'lower']) {
      const tracks = clip.tracks.filter((t) => UPPER.test(t.name) === (half === 'upper'));
      const action = this.mixer.clipAction(new THREE.AnimationClip(`${clip.name}|${half}`, clip.duration, tracks));
      if (ONCE.has(clip.name)) { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; }
      this.actions[`${clip.name}|${half}`] = action;
    }
    this.current = { upper: null, lower: null };
    this.breath = 0;
    this.idle(0);
    this.update(0);
  }

  /** Cross-fades one half of the body to a clip. `at` restarts it from that time. */
  playHalf(half, name, fade = 0.14, rate = 1, at = -1) {
    const next = this.actions[`${name}|${half}`], now = this.current[half];
    if (next === now && at < 0) { next.timeScale = rate; return next; }
    if (next === now) next.time = at;
    else {
      next.reset().setEffectiveWeight(1);
      if (at >= 0) next.time = at;
      if (now) next.crossFadeFrom(now, fade, false);
    }
    next.enabled = true; next.paused = false; next.timeScale = rate;
    next.play();
    this.current[half] = next;
    return next;
  }

  play(name, fade, rate, at) { this.playHalf('lower', name, fade, rate, at); return this.playHalf('upper', name, fade, rate, at); }

  idle(fade = 0.22) {
    const { idle, frozenIdle } = this.def;
    if (frozenIdle) { this.play(idle, fade, 0, this.isPlaying(idle) && this.holding ? -1 : 0); this.holding = true; } else this.play(idle, fade, 1);
  }
  isPlaying(name) { return this.current.upper === this.actions[`${name}|upper`]; }

  update(dt) {
    this.mixer.update(dt);
    this.breath += dt;
    if (this.holding) { // the held stance has no motion of its own, so breathe for it
      const s = Math.sin(this.breath * 2.1);
      this.bones.spine_02.rotateZ(s * 0.018); this.bones.upperarm_r.rotateZ(s * 0.012); this.bones.neck_01.rotateZ(-s * 0.015);
    }
    this.root.updateMatrixWorld(true);
  }
}

export async function loadHeroes(manager) {
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder), textures = new THREE.TextureLoader(manager), tex = {};
  const load = async (name) => {
    const t = await textures.loadAsync(`./assets/${name}.webp`);
    t.flipY = false; t.anisotropy = 4;
    if (!/normal|orm/.test(name)) t.colorSpace = THREE.SRGBColorSpace;
    if (name === 'worn') t.wrapS = t.wrapT = THREE.RepeatWrapping;
    tex[name] = t;
  };
  const [moves, ...models] = await Promise.all([
    loader.loadAsync('./assets/moves.glb'), ...HEROES.map((h) => loader.loadAsync(`./assets/${h.id}.glb`)),
    ...['worn', 'outfit_normal', 'outfit_orm', 'hands', 'hands_f', 'face', 'hair', 'eyes', ...HEROES.map((h) => `${h.id}_outfit`)].map(load),
  ]);
  return HEROES.map((def, i) => new Hero(def, models[i], moves.animations, tex));
}
