import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Cape } from './cape.js';
import { Rig } from './rig.js';

// Everything that makes each hero different lives in this table.
// `trailStretch` is how far the fire reaches past the blade. Swing times are seconds into the clip: `from` start, `cut` when the blade leaves its trail,
// `next` when another swing or a step may take over, `end` when it finishes by itself.
const ORIGIN = [0, 0, 0];
const STAFF_HOLDS = {
  h_rest: { r: { at: [-0.42, -0.3, 0.16], aim: [-0.05, 1, 0.06] } }, h_walk: { r: { at: [-0.42, -0.3, 0.18], aim: [-0.08, 1, 0.14], own: 0.2 } }, h_run: { r: { at: [-0.44, -0.3, 0.2], aim: [0.16, 1, 0.5], own: 0.15 } },
  thrust: { r: { at: ORIGIN, own: 1, nudge: [-0.14, -0.02, 0.06], aim: [0.14, 0.04, 1] }, both: 0.38 }, slam: { r: { at: ORIGIN, own: 1, nudge: [-0.04, 0, 0.16] }, both: 0.28 },
  h_ward: { r: { at: [-0.24, -0.26, 0.36], aim: [0.75, 0.62, 0.06] }, both: 0.42 }, h_cast: { r: { at: [-0.44, -0.26, -0.02], aim: [-0.22, 1, -0.12], own: 0.15 } },
  h_push: { r: { at: [-0.12, -0.14, 0.44], aim: [0.12, 1, 0.42] }, both: 0.26 }, h_call: { r: { at: [-0.5, -0.24, 0.12], aim: [0.12, 1, 0.12], own: 0.1 } }, h_drink: { r: { at: [-0.42, -0.3, 0.12], aim: [-0.08, 1, 0.04] } }, h_pray: { r: { at: [-0.4, -0.25, 0.3], aim: [-0.1, 1, 0.1] } }, h_smith: { r: { at: [-0.44, -0.3, 0.2], aim: [-0.2, 1, 0.1] } },
  h_pant: { r: { at: [-0.4, -0.3, 0.3], aim: [-0.1, 1, 0.05] } }, h_tired: { r: { at: [-0.42, -0.1, 0.25], aim: [-0.1, 1, 0.05] } },
  jump: { r: { at: [-0.46, -0.2, 0.14], aim: [0.12, 1, 0.2], own: 0.15 } }, roll: { tucked: true, r: { at: [-0.34, -0.22, 0.14], aim: [-0.2, -1, 0.1] } },
};
export const HEROES = [
  {
    id: 'knight', name: 'The Ashen Knight', style: 'Greatsword. Slow and crushing.',
    speed: 4.5, dodgeSpeed: 8.6, run: 'jog', runRate: 1.12, idle: 'h_rest', guard: 'h_ward', guardHold: 0.32,
    holds: { jog: { r: { at: [-0.4, -0.4, -0.12], aim: [-0.38, -0.3, -1], own: 0.12 } }, roll: { tucked: true, r: { at: [-0.32, -0.3, 0.12], aim: [-0.28, -1, 0.12] } } },
    tints: { outfit: 0x8d8284, hands: 0xffffff }, glow: 0xff3a08,
    cape: { color: '#a3261c', top: 1.5, length: 1.2, w0: 0.2, w1: 0.36 },
    blades: [{ bone: 'hand_r', grip: [-0.835, 1.395, 0.45], tip: [-0.835, 1.395, 1.3] }],
    trailStretch: 1.22, trail: ['#fff0a0', '#ff7a1a', '#c21a06'],
    hp: 140,
    combo: [
      { clip: 'combo', rate: 1.15, from: 0.08, cut: [0.18, 0.36], next: 0.42, end: 0.62, lunge: 3.6, sound: 'swing_great', damage: 24, reach: 2.25, arc: 2.6, knock: 4, stagger: 14 },
      { clip: 'combo', rate: 1.2, from: 0.42, cut: [0.52, 0.76], next: 0.88, end: 1.12, lunge: 3.6, sound: 'swing_great', damage: 27, reach: 2.25, arc: 2.6, knock: 4, stagger: 14 },
      { clip: 'combo', rate: 1.25, from: 1.0, cut: [1.46, 1.74], next: 1.88, end: 2.25, lunge: 5, sound: 'swing_great', damage: 34, reach: 2.3, arc: 3.4, knock: 5, stagger: 22, heavy: true, shake: 0.05 },
      { clip: 'slam', rate: 1.4, from: 0.46, cut: [0.56, 0.82], next: 1.02, end: 1.45, lunge: 4.5, sound: 'swing_great', impact: 0.8, ahead: 1.75, area: 2.3, damage: 58, knock: 8, stagger: 45, heavy: true },
    ],
    dash: { clip: 'dash', rate: 1.15, from: 0.2, cut: [0.26, 0.46], next: 0.56, end: 1.0, lunge: 9, sound: 'swing_great', damage: 32, reach: 2.4, arc: 2.4, knock: 5, stagger: 20, heavy: true },
    counter: { clip: 'combo', rate: 1.35, from: 0.62, cut: [0.66, 0.84], next: 0.96, end: 1.2, lunge: 4, sound: 'swing_great', damage: 40, reach: 2.4, arc: 3.2, knock: 7, stagger: 38, heavy: true },
    air: { clip: 'slam', rate: 1.3, from: 0.5, cut: [0.56, 0.82], next: 1.05, end: 1.4, impact: 0.8, ahead: 1.2, area: 2.5, damage: 50, knock: 8, stagger: 40, heavy: true, sound: 'swing_great' },
  },
  {
    id: 'warden', name: 'The Grave Warden', style: 'Twin blades. Fast and relentless.',
    speed: 5.7, dodgeSpeed: 10, run: 'sprint', runRate: 1.0, idle: 'idle_blades', guard: 'guard_low', guardHold: 0.6,
    holds: { blades: { l: { at: ORIGIN, own: 1, nudge: [0.05, -0.03, 0.1] } }, sprint: { r: { at: [-0.36, -0.38, -0.2], aim: [-0.4, -0.15, -1], own: 0.15 }, l: { at: [0.36, -0.38, -0.2], aim: [0.4, -0.15, -1], own: 0.15 } }, roll: { tucked: true, r: { at: [-0.32, -0.26, 0.12], aim: [-0.35, -1, 0.1] }, l: { at: [0.32, -0.26, 0.12], aim: [0.35, -1, 0.1] } } },
    tints: { outfit: 0x9ab4c6, hands: 0x8a7c74 }, glow: 0x22b4ff,
    cape: { color: '#35505e', top: 1.5, length: 1.02, w0: 0.19, w1: 0.31 },
    blades: [{ bone: 'hand_r', grip: [-0.87, 1.395, 0.34], tip: [-0.94, 1.395, 0.74] }, { bone: 'hand_l', grip: [0.87, 1.395, 0.34], tip: [0.94, 1.395, 0.74] }],
    trailStretch: 1.9, trail: ['#e8fbff', '#39b6ff', '#123fae'],
    hp: 122,
    combo: [
      { clip: 'blades', rate: 1.5, from: 0.18, cut: [0.24, 0.52], next: 0.5, end: 0.72, lunge: 3.4, sound: 'swing_blade', damage: 13, reach: 1.93, arc: 2.3, knock: 1.6, stagger: 7 },
      { clip: 'blades', rate: 1.5, from: 0.5, cut: [0.54, 0.84], next: 0.8, end: 1.02, lunge: 3.2, sound: 'swing_blade', damage: 15, reach: 1.93, arc: 2.3, knock: 1.6, stagger: 7 },
      { clip: 'blades', rate: 1.55, from: 0.98, cut: [1.02, 1.34], next: 1.34, end: 1.6, lunge: 3.2, sound: 'swing_blade', damage: 17, reach: 1.98, arc: 1.9, knock: 2, stagger: 8 },
      { clip: 'cross', rate: 1.45, from: 0.3, cut: [0.38, 0.6], next: 0.72, end: 1.0, lunge: 5, sound: 'swing_blade', damage: 32, reach: 2.08, arc: 2.4, knock: 3.5, stagger: 18, shake: 0.04 },
      { clip: 'combo', rate: 1.4, from: 1.3, cut: [1.44, 1.78], next: 1.9, end: 2.25, lunge: 5, sound: 'swing_blade', reach: 2.15, arc: 6.3, damage: 46, knock: 6, stagger: 28, heavy: true, shake: 0.09 },
    ],
    dash: { clip: 'dash', rate: 1.35, from: 0.22, cut: [0.26, 0.46], next: 0.54, end: 0.9, lunge: 11, sound: 'swing_blade', damage: 27, reach: 2.18, arc: 2.6, knock: 3, stagger: 14 },
    counter: { clip: 'cross', rate: 1.5, from: 0.34, cut: [0.38, 0.6], next: 0.72, end: 1.0, lunge: 6, sound: 'swing_blade', damage: 41, reach: 2.18, arc: 2.8, knock: 4, stagger: 30, heavy: true },
    air: { clip: 'flip', rate: 1.35, from: 0.12, cut: [0.18, 0.56], next: 0.78, end: 1.0, impact: 0.5, ahead: 0.7, area: 1.9, damage: 39, knock: 5, stagger: 24, heavy: true, light: true, sound: 'swing_blade' },
  },
  {
    id: 'huntress', name: 'The Cinder Mage', style: 'Fire magic from afar. Weak up close.',
    speed: 5.1, dodgeSpeed: 9.4, run: 'h_run', walk: 'h_walk', runRate: 1, idle: 'h_rest', guard: 'h_ward', guardHold: 0.32, magic: true, prop: 'staff',
    tints: { outfit: 0xb8877c, hands: 0xe0c4b2, hair: 0xd8d2ca }, glow: 0xff7a1a,
    cape: { color: '#5e1220', top: 1.42, length: 1.1, w0: 0.16, w1: 0.32 },
    holds: STAFF_HOLDS,
    blades: [{ bone: 'hand_r', grip: [-0.82, 1.39, 0.4], tip: [-0.82, 1.39, 0.8], tail: 1.2 }], muzzle: [-0.82, 1.39, 0.74],
    trailStretch: 1.15, trail: ['#fff6c8', '#ffb03a', '#d8480c'],
    hp: 104,
    casts: [ // the main attack, whenever nobody is within arm's reach
      { clip: 'h_cast', rate: 1.5, from: 0.3, fire: 0.52, next: 0.66, end: 0.8, reach: 11, bolt: { damage: 13, knock: 1.6, stagger: 7, color: 0xff8a2a, sound: 'burn' } },
      { clip: 'staff', rate: 1.35, from: 0.2, fire: 0.42, next: 0.6, end: 0.8, reach: 11, bolt: { damage: 13, knock: 1.6, stagger: 7, color: 0xff8a2a, sound: 'burn' } },
      { clip: 'thrust', rate: 1.35, from: 0.16, fire: 0.44, next: 0.74, end: 0.95, reach: 11, bolt: { damage: 22, knock: 4, stagger: 20, color: 0xff8a2a, sound: 'burn', splash: 1.3, size: 1.7 } },
    ],
    combo: [
      { clip: 'staff', rate: 1.15, from: 0, cut: [0.02, 0.24], next: 0.27, end: 0.5, lunge: 2.4, sound: 'swing_staff', damage: 9, reach: 1.95, arc: 2.4, knock: 2.6, stagger: 7 },
      { clip: 'staff', rate: 1.25, from: 0.24, cut: [0.25, 0.54], next: 0.58, end: 0.9, lunge: 2.4, sound: 'swing_staff', damage: 10, reach: 1.95, arc: 2.4, knock: 2.6, stagger: 7 },
      { clip: 'thrust', rate: 1.25, from: 0.24, cut: [0.34, 0.6], next: 0.72, end: 0.95, lunge: 3, sound: 'swing_staff', damage: 15, reach: 2.2, arc: 1.2, knock: 6, stagger: 20 },
    ],
    dash: { clip: 'thrust', rate: 1.35, from: 0.3, cut: [0.34, 0.6], next: 0.7, end: 0.95, lunge: 8, sound: 'swing_staff', damage: 14, reach: 2.2, arc: 1.2, knock: 5, stagger: 16 },
    counter: { clip: 'h_push', rate: 1, from: 0, impact: 0.12, cut: [0.02, 0.2], next: 0.3, end: 0.4, ahead: 0.9, area: 2.1, sound: 'swing_staff', damage: 24, knock: 8, stagger: 34, heavy: true, light: true },
    air: { clip: 'slam', rate: 1.4, from: 0.52, cut: [0.56, 0.82], next: 1.0, end: 1.35, impact: 0.8, ahead: 1.2, area: 1.9, damage: 26, knock: 6, stagger: 26, heavy: true, sound: 'swing_staff' },
  },
];

const UPPER = /^(spine|neck|Head|clavicle|upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/;
const ONCE = new Set(['slam', 'blades', 'cross', 'staff', 'thrust', 'roll', 'hit', 'death', 'interact', 'guard_high', 'guard_low', 'swing', 'combo', 'dash', 'flip', 'jump', 'land', 'knockdown', 'h_drink', 'h_cheer', 'h_ward', 'h_cast', 'h_push', 'h_call']);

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
  constructor(def, gltf, clips, tex, prop) {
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
    this.blades = def.blades.map((b) => ({ bone: this.bones[b.bone], grip: local(b.bone, b.grip), tip: local(b.bone, b.tip), stretch: def.trailStretch, tail: b.tail }));
    if (def.muzzle) this.muzzle = { bone: this.bones.hand_r, at: local('hand_r', def.muzzle) };
    if (prop) { // carried things are modelled where the resting hand is, then hung from it
      prop.traverse((o) => { if (o.isMesh) { o.material = materials[o.name] || materials[o.parent.name]; o.castShadow = o.material !== materials.glow; o.frustumCulled = false; } });
      const hang = new THREE.Group(); hang.matrixAutoUpdate = false; hang.matrix.copy(this.bones.hand_r.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(0, 0, this.bones.hand_r.getWorldPosition(new THREE.Vector3()).z)); hang.add(prop); this.bones.hand_r.add(hang);
    }
    this.cape = def.cape ? new Cape(this, def.cape) : null;

    this.mixer = new THREE.AnimationMixer(gltf.scene);
    this.actions = {};
    for (const clip of clips) if (!clip.name.startsWith('m_')) for (const half of ['upper', 'lower']) {
      const tracks = clip.tracks.filter((t) => UPPER.test(t.name) === (half === 'upper'));
      const action = this.mixer.clipAction(new THREE.AnimationClip(`${clip.name}|${half}`, clip.duration, tracks));
      if (ONCE.has(clip.name)) { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; }
      this.actions[`${clip.name}|${half}`] = action;
    }
    this.current = { upper: null, lower: null };
    const fist = {}; // the grip fingers take in the two-handed swing, used whenever a hand holds something
    for (const t of clips.find((k) => k.name === 'swing').tracks) if (t.name.endsWith('.quaternion')) fist[t.name.split('.')[0]] = new THREE.Quaternion().fromArray(t.values);
    this.rig = new Rig(this, UPPER, fist); this.closed = def.blades.map((k) => k.bone.slice(-1)).join('');
    this.idle(0);
    this.update(0);
  }

  /** Moves one half of the body to a clip, melting out of whatever it was doing. `at` restarts it from that time. */
  playHalf(half, name, fade = 0.14, rate = 1, at = -1) {
    const next = this.actions[`${name}|${half}`], now = this.current[half];
    if (next === now && at < 0) { next.timeScale = rate; return next; }
    this.rig.restore();
    if (next !== now) { if (now) now.stop(); next.reset().setEffectiveWeight(1); }
    if (at >= 0) next.time = at;
    next.enabled = true; next.paused = false; next.timeScale = rate; next.play();
    this.rig.change(half, fade); this.current[half] = next; if (half === 'upper') this.clip = name;
    return next;
  }

  play(name, fade, rate, at) { this.playHalf('lower', name, fade, rate, at); return this.playHalf('upper', name, fade, rate, at); }

  idle(fade = 0.22) {
    this.play(this.def.idle, fade, 1);
  }

  update(dt) {
    this.rig.restore(); this.mixer.update(dt);
    this.rig.solve(dt, this.def.holds[this.clip], this.closed);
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
  const [moves, more, staff, ...models] = await Promise.all([
    loader.loadAsync('./assets/moves.glb'), loader.loadAsync('./assets/more_moves.glb'), loader.loadAsync('./assets/staff.glb'), ...HEROES.map((h) => loader.loadAsync(`./assets/${h.id}.glb`)),
    ...['worn', 'outfit_normal', 'outfit_orm', 'hands', 'hands_f', 'face', 'hair', 'eyes', ...HEROES.map((h) => `${h.id}_outfit`)].map(load),
  ]);
  return HEROES.map((def, i) => new Hero(def, models[i], [...moves.animations, ...more.animations.filter((a) => a.name.startsWith('h_'))], tex, def.prop ? staff.scene : null));
}
