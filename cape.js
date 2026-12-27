import * as THREE from 'three';
import { scene } from './world.js';

// A small cloth: pinned to the shoulders, falls under gravity, pushed out of the body.
const COLS = 9, ROWS = 11, STEP = 1 / 60;
const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), m = new THREE.Matrix4();

function clothTexture(color) {
  const S = 512, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), R = Math.random;
  g.fillStyle = color; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) {
    const x = R() * S, w = 8 + R() * 30, q = g.createLinearGradient(x, 0, x + w, 0);
    q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, 'rgba(0,0,0,.35)'); q.addColorStop(1, 'rgba(255,220,190,.05)');
    g.fillStyle = q; g.fillRect(x, 0, w, S);
  }
  const q = g.createLinearGradient(0, S * 0.4, 0, S);
  q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.55)');
  g.fillStyle = q; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (let x = 0; x < S; x += 14 + R() * 26) { // torn hem
    const w = 6 + R() * 24, h = 20 + R() * R() * 210;
    g.beginPath(); g.moveTo(x, S); g.lineTo(x + w * 0.5 + R() * 8, S - h); g.lineTo(x + w, S); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Cape {
  constructor(hero, { color, top, length, w0, w1 }) {
    this.hero = hero;
    const n = COLS * ROWS, index = [], uv = new Float32Array(n * 2);
    this.pos = new Float32Array(n * 3);
    this.old = new Float32Array(n * 3);
    this.normal = new Float32Array(n * 3);
    this.rest = new Float32Array(n * 3); // rest-pose shape, in spine space for the pinned row
    this.links = [];
    const spine = hero.bones.spine_03;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, s = (c / (COLS - 1)) * 2 - 1, t = r / (ROWS - 1);
      uv[i * 2] = c / (COLS - 1); uv[i * 2 + 1] = t;
      v.set(s * (w0 + (w1 - w0) * t), top - 0.05 * s * s - t * length, -0.185 + s * s * 0.075 - t * 0.12);
      spine.worldToLocal(v).toArray(this.rest, i * 3);
      if (r < ROWS - 1 && c < COLS - 1) index.push(i, i + COLS, i + 1, i + 1, i + COLS, i + COLS + 1);
    }
    const link = (i, j) => { a.fromArray(this.rest, i * 3); b.fromArray(this.rest, j * 3); this.links.push(i, j, spine.localToWorld(a).distanceTo(spine.localToWorld(b))); };
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (r > 0) link(i - COLS, i);
      if (c > 0) link(i - 1, i);
      if (r > 1) link(i - 2 * COLS, i);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(this.normal, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: clothTexture(color), alphaTest: 0.5, roughness: 0.95, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    scene.add(this.mesh);
    this.time = 0; this.left = 0;
  }

  /** Drops the cloth back into its rest shape; call after moving the hero suddenly. */
  reset() {
    m.copy(this.hero.bones.spine_03.matrixWorld);
    for (let i = 0; i < COLS * ROWS; i++) v.fromArray(this.rest, i * 3).applyMatrix4(m).toArray(this.pos, i * 3);
    this.old.set(this.pos);
    for (let i = 0; i < 40; i++) this.step();
    this.finish();
  }

  push(px, py, pz, qx, qy, qz, radius) { // keep every point outside a capsule
    const P = this.pos, dx = qx - px, dy = qy - py, dz = qz - pz, len2 = dx * dx + dy * dy + dz * dz || 1;
    for (let i = COLS; i < COLS * ROWS; i++) {
      const k = i * 3;
      let t = ((P[k] - px) * dx + (P[k + 1] - py) * dy + (P[k + 2] - pz) * dz) / len2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = P[k] - px - dx * t, ey = P[k + 1] - py - dy * t, ez = P[k + 2] - pz - dz * t, d = Math.sqrt(ex * ex + ey * ey + ez * ez);
      if (d >= radius || d < 1e-5) continue;
      const f = (radius - d) / d;
      P[k] += ex * f; P[k + 1] += ey * f; P[k + 2] += ez * f;
    }
  }

  step() {
    const P = this.pos, O = this.old, L = this.links, B = this.hero.bones;
    this.time += STEP;
    const gust = Math.sin(this.time * 1.7) * 0.5 + Math.sin(this.time * 3.1) * 0.3;
    for (let i = 0; i < COLS * ROWS; i++) {
      const k = i * 3;
      if (i < COLS) { v.fromArray(this.rest, k).applyMatrix4(m).toArray(P, k); continue; }
      const wave = Math.sin(this.time * 5 + i * 0.9) * 0.25;
      const vx = (P[k] - O[k]) * 0.97, vy = (P[k + 1] - O[k + 1]) * 0.97, vz = (P[k + 2] - O[k + 2]) * 0.97;
      O[k] = P[k]; O[k + 1] = P[k + 1]; O[k + 2] = P[k + 2];
      P[k] += vx + (gust + wave) * STEP * STEP; P[k + 1] += vy - 9.5 * STEP * STEP; P[k + 2] += vz + (gust * 0.6 - wave) * STEP * STEP;
    }
    a.setFromMatrixPosition(B.pelvis.matrixWorld); b.setFromMatrixPosition(B.spine_03.matrixWorld);
    const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
    a.setFromMatrixPosition(B.foot_l.matrixWorld); b.setFromMatrixPosition(B.foot_r.matrixWorld);
    for (let n = 0; n < 5; n++) {
      for (let j = 0; j < L.length; j += 3) {
        const i = L[j] * 3, k = L[j + 1] * 3, dx = P[k] - P[i], dy = P[k + 1] - P[i + 1], dz = P[k + 2] - P[i + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, pinned = L[j] < COLS, both = L[j + 1] < COLS;
        if (both) continue;
        const f = (d - L[j + 2]) / d, fi = pinned ? 0 : 0.5, fk = pinned ? 1 : 0.5;
        P[i] += dx * f * fi; P[i + 1] += dy * f * fi; P[i + 2] += dz * f * fi;
        P[k] -= dx * f * fk; P[k + 1] -= dy * f * fk; P[k + 2] -= dz * f * fk;
      }
      this.push(ax, ay, az, bx, by + 0.05, bz, 0.235);
      this.push(ax, ay, az, a.x, a.y, a.z, 0.16);
      this.push(ax, ay, az, b.x, b.y, b.z, 0.16);
    }
    for (let i = COLS; i < COLS * ROWS; i++) if (P[i * 3 + 1] < 0.04) P[i * 3 + 1] = 0.04;
  }

  finish() {
    const P = this.pos, N = this.normal;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, l = (c ? i - 1 : i) * 3, q = (c < COLS - 1 ? i + 1 : i) * 3, u = (r ? i - COLS : i) * 3, d = (r < ROWS - 1 ? i + COLS : i) * 3;
      const x1 = P[q] - P[l], y1 = P[q + 1] - P[l + 1], z1 = P[q + 2] - P[l + 2], x2 = P[d] - P[u], y2 = P[d + 1] - P[u + 1], z2 = P[d + 2] - P[u + 2];
      const nx = y2 * z1 - z2 * y1, ny = z2 * x1 - x2 * z1, nz = x2 * y1 - y2 * x1, s = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      N[i * 3] = nx * s; N[i * 3 + 1] = ny * s; N[i * 3 + 2] = nz * s;
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.normal.needsUpdate = true;
  }

  update(dt) {
    m.copy(this.hero.bones.spine_03.matrixWorld);
    this.left = Math.min(this.left + dt, STEP * 3);
    while (this.left >= STEP) { this.step(); this.left -= STEP; }
    this.finish();
  }
}
