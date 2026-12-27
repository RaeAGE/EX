import * as THREE from 'three';

// Renderer, scene, camera, moonlight, and the light that travels with the hero.
export const canvas = document.getElementById('game');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;

export const scene = new THREE.Scene();
scene.background = new THREE.Color(0x04070c);
scene.fog = new THREE.FogExp2(0x081120, 0.026);
export const camera = new THREE.PerspectiveCamera(28, 1, 1, 80);

// High three-quarter view: 45 degrees around, about 50 degrees down.
const VIEW_DIR = new THREE.Vector3(1, 1.68, 1).normalize();
const DISTANCE = 15.2;
/** Ground-plane directions that match screen up and screen right. */
export const SCREEN_UP = new THREE.Vector3(-Math.SQRT1_2, 0, -Math.SQRT1_2);
export const SCREEN_RIGHT = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);

const sky = new THREE.HemisphereLight(0x5f8ccc, 0x1c1a20, 1.05); scene.add(sky);
const moon = new THREE.DirectionalLight(0x9cc4ff, 2.1);
moon.position.set(-9, 17, 1);
moon.castShadow = true;
moon.shadow.mapSize.set(1024, 1024);
Object.assign(moon.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 2, far: 40 });
moon.shadow.normalBias = 0.03;
scene.add(moon, moon.target);
const MOON_OFFSET = moon.position.clone();
const SHADOW_TEXEL = 22 / 1024;

export const heroLight = new THREE.PointLight(0xffd0a0, 17, 6.5, 1.6);
scene.add(heroLight);

// A tiny made-up sky so steel and bronze have something to reflect.
{
  const dome = new THREE.Scene();
  dome.background = new THREE.Color(0x0a1322);
  const panel = (color, power, x, y, z, size) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(size, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z); dome.add(m);
  };
  panel(0x7fb0ff, 9, -6, 7, -3, 2.4); panel(0xffa050, 7, 6, 2, 4, 1.6); panel(0x5570a0, 3, 3, 6, 6, 2);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(dome, 0.04).texture;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();
}

/** The point on the floor the camera is following. */
export const viewFocus = new THREE.Vector3();
/** 0 is the cold crypt; 1 is the refuge, where firelight wins over the moon. */
export function setWarmth(k) {
  sky.color.setHex(0x5f8ccc).lerp(tone.setHex(0xb08a72), k); sky.groundColor.setHex(0x1c1a20).lerp(tone.setHex(0x3a2016), k); sky.intensity = 1.05 + k * 0.5;
  moon.color.setHex(0x9cc4ff).lerp(tone.setHex(0xffd2a6), k * 0.8); moon.intensity = 2.1 - k * 0.75; scene.fog.color.setHex(0x081120).lerp(tone.setHex(0x140b08), k); scene.background.setHex(0x04070c).lerp(tone.setHex(0x090504), k);
}
const tone = new THREE.Color();
const focus = viewFocus, wanted = new THREE.Vector3();
const lookAt = new THREE.Vector3(), eye = new THREE.Vector3();
let pull = 1;
/** 1 is normal; larger pulls the camera back (used for the boss). */
export function setPull(k) { wantedPull = k; }
let wantedPull = 1, distance = DISTANCE, shake = 0, clock = 0;
let pixelRatio = Math.min(window.devicePixelRatio, 2);

export function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  distance = DISTANCE * Math.max(1, 1.1 / camera.aspect); // pull back on narrow screens
}
new ResizeObserver(resize).observe(canvas);
resize();

/** Drops render resolution one notch. Returns false once at the floor. */
export function lowerResolution() {
  if (pixelRatio <= 1) return false;
  pixelRatio = Math.max(1, pixelRatio - 0.25);
  resize();
  return true;
}

export function shakeCamera(amount) { shake = Math.max(shake, amount); }

/** Shadows only cover the area on screen, so they stay sharp; snapped so edges don't crawl. */
function moveMoon(x, z) {
  x = Math.round(x / SHADOW_TEXEL / 8) * SHADOW_TEXEL * 8;
  z = Math.round(z / SHADOW_TEXEL / 8) * SHADOW_TEXEL * 8;
  moon.target.position.set(x, 0, z);
  moon.position.set(x + MOON_OFFSET.x, MOON_OFFSET.y, z + MOON_OFFSET.z);
}

/** Smoothly follows `target`, leading slightly in the direction of `velocity`. */
export function updateCamera(dt, target, velocity, snap = false) {
  clock += dt;
  wanted.copy(target).addScaledVector(velocity, 0.14);
  wanted.y = 0.9;
  focus.lerp(wanted, snap ? 1 : 1 - Math.exp(-6 * dt));
  shake *= Math.exp(-8 * dt);
  pull += (wantedPull - pull) * (snap ? 1 : 1 - Math.exp(-1.6 * dt));
  camera.position.copy(focus).addScaledVector(VIEW_DIR, distance * pull);
  camera.lookAt(focus);
  if (shake > 0.002) {
    camera.position.x += Math.sin(clock * 91) * shake;
    camera.position.y += Math.sin(clock * 77) * shake;
  }
  if (blend.left > 0) { blend.left = snap ? 0 : Math.max(0, blend.left - dt); blend.shown = false; const f = (blend.left / 0.4) ** 2; camera.position.lerp(blend.eye, f); camera.quaternion.slerp(blend.turn, f); } // ease back out of a menu
  moveMoon(focus.x, focus.z);
}

const blend = { eye: new THREE.Vector3(), turn: new THREE.Quaternion(), left: 0 }, side = new THREE.Vector3();
/** Close view of the hero for menus. The hero stands `share` of the way across the screen, clear of the menu. */
export function updateShowcase(dt, target, share) {
  const back = 6.1 * Math.max(1, 1.25 / camera.aspect), k = 1 - Math.exp(-7 * dt), wide = back * 0.4987 * camera.aspect;
  side.copy(SCREEN_RIGHT).multiplyScalar(camera.aspect > 1.2 ? (0.5 - share) * wide : 0);
  wanted.copy(target).add(side); wanted.y = 1.0; eye.set(wanted.x + back * 0.68, 2.0, wanted.z + back * 0.68);
  if (!blend.shown) { lookAt.copy(focus); blend.shown = true; }
  lookAt.lerp(wanted, k); camera.position.lerp(eye, k); camera.lookAt(lookAt); moveMoon(target.x, target.z); blend.left = 0.4; blend.eye.copy(camera.position); blend.turn.copy(camera.quaternion);
}

/** Low, close view for the hero select screen: looks at `target` from the south-east. */
export function updateSelectCamera(dt, target, snap = false) {
  const back = 6.7 * Math.max(1, 1.5 / camera.aspect), k = snap ? 1 : 1 - Math.exp(-5 * dt);
  wanted.copy(target); wanted.y = 0.78;
  lookAt.lerp(wanted, k);
  eye.set(target.x + back * 0.7, 1.95, target.z + back * 0.7);
  if (snap) camera.position.copy(eye); else camera.position.lerp(eye, k);
  camera.lookAt(lookAt);
  focus.set(target.x, 0.9, target.z);
  moveMoon(target.x, target.z);
}
