import * as THREE from 'three';
import { scene } from './world.js';

// The burning ribbon a blade leaves behind, and the molten cracks a slam leaves in the floor.
const SAMPLES = 72, SMOOTH = 4, LIFE = 0.26, RIBBONS = 2, CRACKS = 3;
const ribbons = [], cracks = [];
const p = new THREE.Vector3(), q = new THREE.Vector3();
let time = 0, nextCrack = 0;

function makeRibbon() {
  const geo = new THREE.BufferGeometry(), index = [];
  const position = new Float32Array(SAMPLES * 6), info = new Float32Array(SAMPLES * 6);
  for (let i = 0; i < SAMPLES; i++) { info[i * 6 + 1] = 0; info[i * 6 + 4] = 1; if (i < SAMPLES - 1) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('info', new THREE.BufferAttribute(info, 3).setUsage(THREE.DynamicDrawUsage)); // age, across, along
  geo.setIndex(index);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { hot: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, deep: { value: new THREE.Color() } },
    vertexShader: 'attribute vec3 info; varying vec3 vI; void main(){ vI = info; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vI; uniform vec3 hot, mid, deep;
      float h(vec2 s){ return fract(sin(dot(s, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 s){ vec2 i = floor(s), f = fract(s); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main() {
        float age = vI.x, v = vI.y;
        float streak = n(vec2(v * 15.0, vI.z * 1.4)) * 0.6 + n(vec2(v * 34.0, vI.z * 2.6)) * 0.4;
        float body = smoothstep(0.0, 0.42, v - age * 0.62 + (streak - 0.5) * 0.3) * (1.0 - smoothstep(0.93, 1.0, v + (streak - 0.5) * 0.1));
        float heat = v * 1.15 - age * 1.05 + (streak - 0.5) * 0.85;
        vec3 c = mix(deep, mid, smoothstep(0.02, 0.5, heat));
        c = mix(c, hot, smoothstep(0.62, 1.0, heat));
        float a = body * smoothstep(1.0, 0.55, age + streak * 0.25) * smoothstep(0.0, 1.1, vI.z + streak * 0.4 - 0.2);
        if (a < 0.01) discard;
        gl_FragColor = vec4(c * 1.15, a * 0.88);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false;
  scene.add(mesh);
  return { mesh, raw: new Float32Array(SAMPLES * 8), count: 0, active: false, along: 0, last: new Float32Array(18), have: 0 };
}

const crackMaterial = (map) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  uniforms: { map: { value: map }, heat: { value: 0 }, tint: { value: new THREE.Color(1, 0.16, 0.02) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D map; uniform float heat; uniform vec3 tint; varying vec2 vUv;
    void main() { vec4 t = texture2D(map, vUv); float g = t.r * heat;
      // The stone around the cracks glows; the cracks burn white-hot at first, then char black.
      vec3 line = mix(vec3(0.02, 0.004, 0.0), vec3(1.0, 0.5, 0.12), smoothstep(0.72, 1.0, heat));
      vec3 c = mix(tint * g * 1.15 + vec3(0.9, 0.2, 0.02) * g * g * 0.35, line, t.g * 0.9);
      gl_FragColor = vec4(c, clamp(g * 0.9 + t.g * 0.6 * heat, 0.0, 1.0) * smoothstep(0.0, 0.12, heat));
      #include <colorspace_fragment>
    }`,
});

export async function initTrails(manager) {
  for (let i = 0; i < RIBBONS; i++) ribbons.push(makeRibbon());
  const map = await new THREE.TextureLoader(manager).loadAsync('./assets/cracks.webp');
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (let i = 0; i <= CRACKS; i++) {
    const mesh = new THREE.Mesh(geo, crackMaterial(map));
    mesh.position.y = 0.012 + i * 0.001; mesh.visible = false; mesh.renderOrder = 1;
    scene.add(mesh);
    cracks.push({ mesh, age: 9, life: 2.2 });
  }
}

/** A permanent, slowly pulsing fissure (part of the level). */
export function placeFissure(x, z, size, turn) {
  const c = cracks[CRACKS];
  c.mesh.position.x = x; c.mesh.position.z = z; c.mesh.scale.setScalar(size); c.mesh.rotation.y = turn; c.mesh.visible = true;
}

export function crackFloor(x, z, size, color) {
  const c = cracks[nextCrack]; nextCrack = (nextCrack + 1) % CRACKS;
  c.mesh.position.x = x; c.mesh.position.z = z; c.mesh.scale.setScalar(size); c.mesh.rotation.y = Math.random() * 6.28;
  c.mesh.material.uniforms.tint.value.setHex(color);
  c.age = 0; c.mesh.visible = true;
}

export function setTrailColors([hot, mid, deep]) {
  for (const r of ribbons) { const u = r.mesh.material.uniforms; u.hot.value.set(hot); u.mid.value.set(mid); u.deep.value.set(deep); }
}

function addSample(r, bx, by, bz, tx, ty, tz) {
  const R = r.raw;
  if (r.count === SAMPLES) R.copyWithin(0, 8); else r.count++;
  const k = (r.count - 1) * 8;
  if (r.count > 1) r.along += Math.hypot(tx - R[k - 5], ty - R[k - 4], tz - R[k - 3]);
  R[k] = bx; R[k + 1] = by; R[k + 2] = bz; R[k + 3] = tx; R[k + 4] = ty; R[k + 5] = tz; R[k + 6] = time; R[k + 7] = r.along;
}

/** Call each frame with the hero's blades; `cutting` says whether the edge is live. */
export function traceBlades(blades, cutting) {
  for (let n = 0; n < RIBBONS; n++) {
    const r = ribbons[n], blade = blades[n];
    if (!blade || !cutting) { r.have = 0; continue; }
    p.copy(blade.grip).applyMatrix4(blade.bone.matrixWorld);
    q.copy(blade.tip).applyMatrix4(blade.bone.matrixWorld);
    q.sub(p).multiplyScalar(blade.stretch).add(p); // reach a little past the steel
    const L = r.last; // the last three frames, oldest first
    if (r.have === 0) { r.count = 0; r.along = 0; for (let i = 0; i < 3; i++) { p.toArray(L, i * 6); q.toArray(L, i * 6 + 3); } r.have = 1; }
    // Catmull-Rom through the frames keeps fast swings round instead of faceted.
    for (let s = 1; s <= SMOOTH; s++) {
      const t = s / SMOOTH, t2 = t * t, t3 = t2 * t;
      const w0 = -0.5 * t3 + t2 - 0.5 * t, w1 = 1.5 * t3 - 2.5 * t2 + 1, w2 = -1.5 * t3 + 2 * t2 + 0.5 * t, w3 = 0.5 * t3 - 0.5 * t2;
      const f = (i, now) => w0 * L[i] + w1 * L[i + 6] + w2 * L[i + 12] + w3 * now;
      addSample(r, f(0, p.x), f(1, p.y), f(2, p.z), f(3, q.x), f(4, q.y), f(5, q.z));
    }
    L.copyWithin(0, 6); p.toArray(L, 12); q.toArray(L, 15);
  }
}

export function updateTrails(dt) {
  time += dt;
  for (const r of ribbons) {
    const P = r.mesh.geometry.attributes.position, I = r.mesh.geometry.attributes.info;
    let live = 0;
    for (let i = 0; i < r.count; i++) {
      const k = i * 8, age = Math.min(1, (time - r.raw[k + 6]) / LIFE);
      if (age < 1) live++;
      for (let j = 0; j < 6; j++) P.array[i * 6 + j] = r.raw[k + j];
      I.array[i * 6] = I.array[i * 6 + 3] = age;
      I.array[i * 6 + 2] = I.array[i * 6 + 5] = r.raw[k + 7];
    }
    r.mesh.visible = live > 1;
    if (!live) { r.count = 0; continue; }
    r.mesh.geometry.setDrawRange(0, (r.count - 1) * 6);
    P.needsUpdate = I.needsUpdate = true;
  }
  for (let i = 0; i < CRACKS; i++) {
    const c = cracks[i];
    if (!c.mesh.visible) continue;
    c.age += dt;
    c.mesh.material.uniforms.heat.value = Math.min(1, c.age * 18) * Math.max(0, 1 - c.age / c.life);
    if (c.age > c.life) c.mesh.visible = false;
  }
  cracks[CRACKS].mesh.material.uniforms.heat.value = 0.72 + Math.sin(time * 1.4) * 0.12 + Math.sin(time * 5.3) * 0.04;
}
