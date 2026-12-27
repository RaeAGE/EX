import * as THREE from 'three';
import { scene } from './world.js';
import { addFire, mote, sparks } from './effects.js';
import { addCollider } from './ground.js';
import { prop, put, block, materials, areaGroup } from './kit.js';
import { playSound } from './audio.js';

// Things that move: portals, sealing gates and treasure chests.
const disc = new THREE.CircleGeometry(1, 40), bar = new THREE.CylinderGeometry(0.055, 0.055, 1, 6), at = new THREE.Matrix4();

/** A swirling doorway. `angle` turns it; 45 degrees faces the camera. */
export class Portal {
  constructor(x, z, angle, color, flame, size = 1) {
    this.x = x; this.z = z; this.time = 0; this.open = 0; this.wanted = 0;
    this.material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { t: { value: 0 }, k: { value: 0 }, tint: { value: new THREE.Color(color) } },
      vertexShader: 'varying vec2 p; void main(){ p = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 p; uniform float t, k; uniform vec3 tint;
        void main() {
          float r = length(p) / max(k, 0.001), a = atan(p.y, p.x); if (r > 1.0) discard;
          float swirl = sin(a * 3.0 + r * 9.0 - t * 3.2) * 0.5 + sin(a * 5.0 - r * 13.0 + t * 2.1) * 0.3 + sin(a * 2.0 + r * 21.0 - t * 6.0) * 0.2;
          float rim = smoothstep(0.7, 0.97, r), core = smoothstep(0.75, 0.0, r);
          vec3 c = tint * (0.16 + 0.5 * smoothstep(-0.1, 0.9, swirl)) + tint * rim * 1.5 + vec3(0.75, 0.9, 1.0) * pow(core, 3.0) * 0.45;
          gl_FragColor = vec4(c, (0.82 + rim * 0.18) * smoothstep(1.0, 0.96, r));
          #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(disc, this.material); this.mesh.position.set(x, 1.62 * size, z); this.mesh.rotation.y = angle; this.mesh.scale.set(1.3 * size, 1.55 * size, 1); this.mesh.visible = false; scene.add(this.mesh);
    this.fire = addFire(x + Math.sin(angle) * 0.8, 1.2, z + Math.cos(angle) * 0.8, { size: 0, power: 30, soul: flame, range: 8 }); this.fire.on = false; this.color = color;
  }
  /** Stones that ring the doorway. Call between beginArea and endArea. */
  static ring(x, z, angle) {
    const sin = Math.sin(angle), cos = Math.cos(angle);
    for (let i = 0; i <= 10; i++) { const a = (i / 10 - 0.5) * 4.5, u = Math.sin(a) * 1.55, y = 1.62 + Math.cos(a) * 1.8; if (y > 0.1) block(x + u * cos, y, z - u * sin, 0.62, 0.6, 0.6, angle, 0, -a * 0.9, 1.15); }
    for (const s of [-1, 1]) { put('skull', x + s * 1.5 * cos + sin * 0.5, 0, z - s * 1.5 * sin + cos * 0.5, 1.2, 1.2, 1.2, angle + s * 0.3); addCollider(x + s * 1.5 * cos, z - s * 1.5 * sin, 0.35, 0.35); }
    block(x, 0.05, z, 3.4, 0.1, 1.4, angle);
  }
  show(on) { this.wanted = on ? 1 : 0; if (on && !this.mesh.visible) { this.mesh.visible = true; } }
  hide() { this.wanted = this.open = 0; this.mesh.visible = false; this.fire.on = false; }
  update(dt) {
    if (!this.mesh.visible) return;
    this.time += dt; this.open += (this.wanted - this.open) * Math.min(1, dt * 3.5);
    this.material.uniforms.t.value = this.time; this.material.uniforms.k.value = this.open; this.fire.on = this.open > 0.2;
    if (Math.random() < dt * 9 && this.fire.near < 14) mote(this.x + (Math.random() - 0.5) * 1.6, 0.4 + Math.random(), this.z + 0.3, this.color);
    if (!this.wanted && this.open < 0.02) this.hide();
  }
}

/** Iron bars that rise out of the floor. `alongX` is true for a gate you walk through north-south. */
export class Gate {
  constructor(x, z, alongX) {
    this.mesh = new THREE.InstancedMesh(bar, materials.iron, 10); this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.x = x; this.z = z;
    const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = 0; i < 7; i++) { const u = (i - 3) * 0.56; this.mesh.setMatrixAt(i, at.compose(p.set(alongX ? u : 0, 1.05, alongX ? 0 : u), q.identity(), s.set(1.2, 2.5, 1.2))); }
    for (let i = 0; i < 3; i++) { e.set(alongX ? 0 : Math.PI / 2, 0, alongX ? Math.PI / 2 : 0); this.mesh.setMatrixAt(7 + i, at.compose(p.set(0, 0.4 + i * 0.75, 0), q.setFromEuler(e), s.set(1, 3.7, 1))); }
    this.mesh.position.set(x, -2.6, z); this.mesh.visible = false; areaGroup().add(this.mesh);
    this.box = addCollider(x, z, alongX ? 2 : 0.3, alongX ? 0.3 : 2); this.box.on = false; this.shut = false;
  }
  set(shut, silent = false) { if (this.shut === shut) return; this.shut = shut; this.box.on = shut; if (shut) this.mesh.visible = true; if (!silent) playSound(shut ? 'gate' : 'gateOpen'); }
  update(dt) { if (!this.mesh.visible) return; const p = this.mesh.position, to = this.shut ? 0 : -2.6; p.y += Math.max(-dt * 2.2, Math.min(dt * 11, to - p.y)); if (!this.shut && p.y <= -2.59) this.mesh.visible = false; }
}

/** One chest is reused for every area. */
export class Chest {
  constructor() {
    this.root = new THREE.Group(); this.lid = prop('lid'); this.lid.position.set(0, 0.42, -0.25); this.root.add(prop('chest'), this.lid); this.root.scale.setScalar(1.15); this.root.visible = false; scene.add(this.root);
    this.opened = false; this.time = 0; this.box = addCollider(0, 9999, 0.5, 0.4); this.box.on = false;
  }
  place(x, z) {
    this.root.position.set(x, 3.2, z); this.root.rotation.y = Math.PI / 4; this.root.visible = true; this.opened = false; this.time = 0; this.lid.rotation.x = 0;
    Object.assign(this.box, { minX: x - 0.45, maxX: x + 0.45, minZ: z - 0.45, maxZ: z + 0.45, on: true });
  }
  open() { this.opened = true; this.time = 0; playSound('chest'); sparks(this.root.position.x, 0.8, this.root.position.z, 26, 0xffc04a, 4); }
  hide() { this.root.visible = false; this.box.on = false; }
  update(dt) {
    if (!this.root.visible) return;
    this.time += dt; const p = this.root.position;
    if (!this.opened && p.y > 0) { p.y = Math.max(0, 3.2 - this.time * this.time * 14); if (p.y === 0) { playSound('thud'); sparks(p.x, 0.2, p.z, 14, 0xffc04a, 3); } }
    if (this.opened) { this.lid.rotation.x += (-1.95 - this.lid.rotation.x) * Math.min(1, dt * 7); if (this.time < 1.4 && Math.random() < dt * 40) mote(p.x, 0.6, p.z, 0xffc04a); }
  }
}

/** The bowl that wakes a stage's master. Lighting it is the point of no return. */
export class Altar {
  constructor() {
    this.root = new THREE.Group(); const base = prop('shaft'), bowl = prop('bowl'), skull = prop('skull'); base.scale.set(0.95, 0.86, 0.95); base.position.y = 0.43; bowl.position.y = 0.88; skull.position.set(0, 0.92, 0.1); skull.scale.setScalar(1.5); skull.rotation.y = Math.PI / 4;
    this.root.add(base, bowl, skull); this.root.visible = false; scene.add(this.root); this.box = addCollider(0, 9999, 0.5, 0.5); this.box.on = false; this.fire = addFire(0, 1.15, -9999, { size: 0.8, power: 26, soul: 'grave', range: 7 }); this.fire.on = false; this.rise = 0; this.up = false;
  }
  place(x, z) { this.root.position.set(x, -1.6, z); this.root.visible = this.up = true; this.rise = 0; Object.assign(this.box, { minX: x - 0.5, maxX: x + 0.5, minZ: z - 0.5, maxZ: z + 0.5, on: true }); Object.assign(this.fire, { x, z, lx: x, lz: z }); }
  sink() { this.up = false; this.box.on = false; this.fire.on = false; sparks(this.root.position.x, 1.2, this.root.position.z, 40, 0x4dffa0, 6); }
  hide() { this.root.visible = this.up = false; this.box.on = false; this.fire.on = false; }
  update(dt) {
    if (!this.root.visible) return;
    const p = this.root.position; p.y += Math.max(-dt * 1.6, Math.min(dt * 1.6, (this.up ? 0 : -1.8) - p.y)); if (this.up) this.fire.on = p.y > -0.05; else if (p.y <= -1.79) this.root.visible = false;
  }
}
