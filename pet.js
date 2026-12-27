import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { scene } from './world.js';
import { interactables, resolveCollisions } from './ground.js';
import { mote } from './effects.js';
import { player } from './player.js';
import { HEARTH } from './hideout.js';
import { showToast } from './hud.js';
import { playSound } from './audio.js';

// Biscuit, the ember fox. Sleeps by the hearth, trots after whoever is home, and likes being petted.
const BED = { x: HEARTH.x - 1.2, z: HEARTH.z - 1.3 }, HOME = 9;
const pos = new THREE.Vector3(BED.x, 0, BED.z), prompt = { x: 0, z: 0, range: 1.25, on: true, label: 'Pet Biscuit', use: pet };
let root, mixer, actions = {}, current = '', yaw = 0.6, state = 'sleep', time = 0, bored = 0;

export async function loadPet(manager) {
  const g = await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).loadAsync('./assets/fox.glb');
  const fur = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  g.scene.traverse((o) => { if (o.isMesh) { const lit = (o.name === 'glow') || (o.parent.name === 'glow'); o.material = lit ? glow : fur; o.castShadow = !lit; o.receiveShadow = true; o.frustumCulled = false; } });
  root = new THREE.Group(); root.add(g.scene); root.scale.setScalar(0.42); scene.add(root);
  mixer = new THREE.AnimationMixer(g.scene); for (const c of g.animations) actions[c.name] = mixer.clipAction(c);
  root.position.copy(pos); interactables.push(prompt); play('sleep'); mixer.update(0);
}
function play(name, rate = 1) { if (current !== name) { const was = actions[current]; actions[name].reset().play(); if (was) actions[name].crossFadeFrom(was, 0.3, false); current = name; } actions[name].timeScale = rate; }
function set(s) { state = s; time = 0; }

function pet() {
  set('happy'); playSound('yip'); showToast(['Biscuit leans into your hand', 'Biscuit is very pleased', 'Biscuit smells of campfire', 'Biscuit would like some of the stew'][Math.floor(Math.random() * 4)], '#ffb068');
  for (let i = 0; i < 9; i++) mote(pos.x, 0.5, pos.z, 0xff8a4a, 0.13);
}

export function updatePet(dt, home) {
  root.visible = prompt.on = home; if (!home) return;
  time += dt; const { position: p, velocity: v } = player, dx = p.x - pos.x, dz = p.z - pos.z, d = Math.hypot(dx, dz), moving = Math.hypot(v.x, v.z) > 1; let tx = 0, tz = 0, speed = 0;
  if (state === 'sleep') { play('sleep'); if (d < 2.2 && time > 3) { set('wake'); playSound('yip'); } }
  else if (state === 'wake') { play('play', 1.1); if (time > 1.5) set('follow'); }
  else if (state === 'happy') { play(time < 1.6 ? 'play' : 'sit'); if (time > 4) set('follow'); }
  else if (state === 'follow') {
    if (d > 2.4) { tx = dx / d; tz = dz / d; speed = d > 4.5 ? 4.6 : 2.4; bored = 0; } else { play('sit'); bored = moving ? 0 : bored + dt; if (bored > 9) { bored = 0; set(Math.random() < 0.4 ? 'scratch' : 'home'); } }
    if (d > HOME) set('home');
  } else if (state === 'scratch') { play('scratch'); if (time > 3) set('home'); }
  else if (state === 'home') { const hx = BED.x - pos.x, hz = BED.z - pos.z, h = Math.hypot(hx, hz); if (h < 0.3 || time > 12) set('sleep'); else { tx = hx / h; tz = hz / h; speed = 1.6; } }
  if (speed) {
    pos.x += tx * speed * dt; pos.z += tz * speed * dt; resolveCollisions(pos, 0.24); const want = Math.atan2(tx, tz); yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * Math.min(1, dt * 8);
    if (speed > 2) play('trot', speed / 3.4); else play('walk', 1.1);
  }
  prompt.x = pos.x; prompt.z = pos.z; root.position.copy(pos); root.rotation.y = yaw; mixer.update(dt);
}
