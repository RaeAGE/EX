import * as THREE from 'three';
import { addFire } from './effects.js';
import { addCollider } from './ground.js';
import { put, prop, areaGroup, materials, rnd, Q } from './kit.js';
import { save } from './save.js';
import { buildYard } from './training.js';

// What makes the refuge a home: the living quarter by the fire, each hero's corner, trophies, and the hoard.
export const HEARTH = { x: -4.6, z: 6.6 };
const DYES = { knight: 0xb8402e, warden: 0x5f86a0, huntress: 0xc98a3c };
/** Each hero's tent along the west wall. */
export const CORNERS = { knight: 4.75, warden: 7.05, huntress: 9.35 };
/** Kills needed before a trophy goes on the wall. */
export const TROPHIES = { hollow: 25, hound: 12, archer: 12, widow: 12, guard: 6, serpent: 4, necro: 4, drake: 2, cavalier: 1, weaver: 1, abbot: 1, ashmother: 1, colossus: 1 };
const trophies = {}, hoard = [], HOARD_STEPS = [25, 80, 180, 360, 700];

function weave(draw, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** A woven rug with a border, a diamond field and a worn, frayed edge. */
export function rug(x, z, w, d, turn, base, line, order = 0) {
  const map = weave((g, W, H) => {
    g.fillStyle = base; g.fillRect(0, 10, W, H - 20); g.fillStyle = line; for (const m of [18, 34]) { g.fillRect(m, m, W - m * 2, 5); g.fillRect(m, H - m - 5, W - m * 2, 5); g.fillRect(m, m, 5, H - m * 2); g.fillRect(W - m - 5, m, 5, H - m * 2); }
    const nx = Math.max(2, Math.round((W - 90) / 80)), ny = Math.max(1, Math.round((H - 90) / 80));
    for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) { const cx = 45 + (W - 90) * (i + 0.5) / nx, cy = 45 + (H - 90) * (k + 0.5) / ny; for (const [r, fill] of [[34, line], [24, base], [13, line]]) { g.fillStyle = fill; g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.fill(); } }
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,220,170'},${Math.random() * 0.1})`; g.fillRect(Math.random() * W, Math.random() * H, 1 + Math.random() * 26, 1.5); }
    g.fillStyle = line; for (let i = 2; i < W; i += 7) { g.fillRect(i, 0, 3, 11); g.fillRect(i, H - 11, 3, 11); }
  }, Math.round(w * 130), Math.round(d * 130));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Q), new THREE.MeshStandardMaterial({ map, roughness: 1, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2 - order }));
  m.position.set(x, 0.022 + order * 0.006, z); m.rotation.y = turn; m.receiveShadow = true; areaGroup().add(m); return m;
}

/** The great round rug in the middle of the hall, woven with the refuge's crest. */
function greatRug(x, z, r) {
  const map = weave((g, W) => {
    const c = W / 2, ring = (k, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(c, c, c * k, 0, 6.29); g.fill(); };
    ring(0.97, '#caa258'); ring(0.93, '#4c1512'); ring(0.8, '#caa258'); ring(0.775, '#203a3f'); ring(0.5, '#caa258'); ring(0.475, '#5e1a15');
    for (let i = 0; i < 24; i++) { g.save(); g.translate(c, c); g.rotate(i * 0.2618); g.fillStyle = '#caa258'; g.beginPath(); g.moveTo(-9, -c * 0.92); g.lineTo(9, -c * 0.92); g.lineTo(0, -c * 0.83); g.fill(); g.fillStyle = i % 2 ? '#a5432c' : '#d9c08a'; g.beginPath(); g.moveTo(0, -c * 0.76); g.lineTo(26, -c * 0.64); g.lineTo(0, -c * 0.53); g.lineTo(-26, -c * 0.64); g.fill(); g.restore(); }
    g.save(); g.translate(c, c + c * 0.1); g.fillStyle = '#e0c078'; // a fire in a ring of three blades
    for (const k of [-0.75, 0, 0.75]) { g.save(); g.rotate(k); g.beginPath(); g.moveTo(-10, 0); g.lineTo(-10, -c * 0.32); g.lineTo(0, -c * 0.42); g.lineTo(10, -c * 0.32); g.lineTo(10, 0); g.fill(); g.fillRect(-26, 0, 52, 10); g.fillRect(-6, 10, 12, 34); g.restore(); }
    g.restore(); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,220,170'},${Math.random() * 0.1})`; g.fillRect(Math.random() * W, Math.random() * W, 1 + Math.random() * 26, 1.5); }
  }, 1024, 1024);
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 56).rotateX(-Q), new THREE.MeshStandardMaterial({ map, roughness: 1, alphaTest: 0.3, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, 0.022, z); m.rotation.y = Math.PI / 4; m.receiveShadow = true; areaGroup().add(m);
}

/** Striped canvas slung over a pole, open at the front. Faces +z before `turn`. */
function tent(x, z, turn, dye) {
  const cols = 16, rows = 9, pos = [], uv = [], index = [], halfW = 0.98, top = 1.98;
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const u = c / cols * 2 - 1, v = r / rows, a = Math.abs(u), sag = Math.sin(a * Math.PI) * 0.13 + Math.sin(v * Math.PI) * 0.07 * (1 - a);
    pos.push(u * halfW * (0.92 + a * 0.12) - Math.sign(u) * sag * 0.5, Math.max(0.03, top * (1 - a) - sag + Math.sin(v * 11 + u * 5) * 0.012), -1.15 + v * 2.15 + (v === 1 ? Math.sin(c * 2.1) * 0.05 : 0)); uv.push(c / cols * 6, v);
    if (r < rows && c < cols) { const k = r * (cols + 1) + c; index.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2); }
  }
  const n = pos.length / 3; pos.push(0, top - 0.05, -1.13, -halfW, 0.03, -1.13, halfW, 0.03, -1.13); uv.push(3, 1, 0, 0, 6, 0); index.push(n, n + 1, n + 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  const map = weave((q) => { q.fillStyle = '#d8c9a8'; q.fillRect(0, 0, 64, 64); q.fillStyle = `#${dye.toString(16).padStart(6, '0')}`; q.fillRect(0, 0, 30, 64); for (let i = 0; i < 240; i++) { q.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; q.fillRect(Math.random() * 64, Math.random() * 64, 2, 9); } }, 64, 64); map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide })); m.position.set(x, 0, z); m.rotation.y = turn; m.castShadow = m.receiveShadow = true; areaGroup().add(m);
  put('tentpole', x, 0, z, 1, 1, 1, turn);
}

/** A sagging cord of little lights between two points. */
function lights(ax, ay, az, bx, by, bz, n, sag) {
  const at = (f) => [ax + (bx - ax) * f, ay + (by - ay) * f - Math.sin(f * Math.PI) * sag, az + (bz - az) * f];
  for (let i = 0; i < n; i++) {
    const [x0, y0, z0] = at(i / n), [x1, y1, z1] = at((i + 1) / n), dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, flat = Math.hypot(dx, dz), len = Math.hypot(flat, dy);
    put('cord', (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 1, len, 1, Math.atan2(dx, dz), Math.atan2(flat, dy));
    if (i) put('bulb', x0, y0 - 0.09, z0, 1, 1.25, 1);
  }
}
const crowd = (kind, list, hx = 0, hz = hx) => { for (const [x, z, turn = 0, s = 1, y = 0] of list) { put(kind, x, y, z, s, s, s, turn); if (hx && !y) addCollider(x, z, hx * s, hz * s); } };
/** An iron lantern with a live flame. */
function lantern(x, y, z, power = 0) { put('lantern', x, y, z, 1, 1, 1, rnd(0, 6)); return addFire(x, y + 0.08, z, { size: 0.26, power, range: 5.5 }); }

/** `tier(station, level, build)` adds pieces that appear as the refuge is built up. */
export function furnish(tier) {
  const { x: fx, z: fz } = HEARTH;
  // The living quarter: warm boards underfoot, rugs, and a fire with supper on it.
  const deck = new THREE.PlaneGeometry(12.1, 7.9).rotateX(-Q), uv = deck.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4.6, uv.getY(i) * 3);
  const boards = new THREE.Mesh(deck, materials.deck); boards.position.set(-6.9, 0.014, 7.0); boards.receiveShadow = true; areaGroup().add(boards);
  for (const [w, x, z, t] of [[12.2, -6.9, 3.02, 0], [7.9, -0.82, 7.0, Q]]) put('strip', x, 0.05, z, w, 0.1, 0.14, t);
  rug(fx, fz, 5.4, 4.2, 0.12, '#5a1d18', '#c79a52'); rug(-1.7, 4.4, 2.2, 1.4, -0.3, '#27414a', '#c9b080', 1);
  for (let i = 0; i < 11; i++) { const a = i * 0.571; put('rubble', fx + Math.sin(a) * 0.68, 0.1, fz + Math.cos(a) * 0.68, 0.36, 0.34, 0.36, a); }
  addFire(fx, 0.14, fz, { size: 1.15, power: 46, range: 12 }); put('cauldron', fx, 0, fz, 1, 1, 1, 0.4); addCollider(fx, fz, 0.62, 0.62); put('logs', fx + 2.0, 0, fz + 1.7, 1, 1, 1, 0.5); addCollider(fx + 2.0, fz + 1.7, 0.4, 0.4);
  crowd('stool', [[fx + 1.7, fz - 0.5], [fx - 0.3, fz - 1.75]], 0.2); crowd('cushion', [[fx - 1.75, fz + 0.5, 0.3, 1.1], [fx + 0.5, fz + 1.9, 1, 1.1]]);
  // A corner for each hero: tent, bed, rug, and the things they'd never leave behind.
  for (const [id, z] of Object.entries(CORNERS)) {
    const dye = DYES[id], css = `#${dye.toString(16).padStart(6, '0')}`;
    tent(-11.55, z, Q, dye); put('bed', -11.55, 0, z, 0.86, 1, 0.92, -Q); addCollider(-11.75, z, 1.0, 0.7); rug(-9.4, z, 1.5, 1.35, 0, '#3a2a20', css, 1);
    lantern(-10.25, 1.62, z, 0);
  }
  put('stand', -9.75, 0, 3.75, 1, 1, 1, 1.2); addCollider(-9.75, 3.75, 0.28, 0.28); put('skull', -10.35, 0, 5.75, 0.9, 0.9, 0.9, 1.4);
  crowd('crate', [[-10.2, 8.25, 0.2, 0.62]], 0.36); put('candle', -10.2, 0.52, 8.25, 1, 0.26, 1); addFire(-10.2, 0.7, 8.25, { size: 0.2 }); put('pot', -9.9, 0, 10.2, 1.1, 1.1, 1.1); addCollider(-9.9, 10.2, 0.2, 0.2);
  // The long table, set for whoever makes it back.
  put('table', 4.3, 0, 7.0, 1.05, 1, 1.05, 0.08); put('feast', 4.3, 0.01, 7.0, 1.05, 1, 1.05, 0.08); addCollider(4.3, 7.0, 1.4, 0.55); addFire(4.3, 1.15, 7.0, { size: 0.2, power: 16, range: 6 }); for (const s of [-0.14, 0.14]) addFire(4.3 + s, 1.15, 7.0, { size: 0.18 });
  crowd('stool', [[3.4, 8.1], [4.6, 8.2], [5.5, 7.95], [3.7, 5.95], [5.0, 5.9]], 0.18); rug(4.3, 7.0, 4.6, 3.3, 0.08, '#2c3a2e', '#b98b48');
  // The middle of the hall: the great rug, a runner to the gate, and lamps to walk by.
  greatRug(0.9, -1.3, 3.7); rug(0, -7.3, 2.3, 4.0, 0, '#5a1d18', '#c79a52');
  for (const [x, z, t] of [[4.9, -4.4, 2.4], [-3.4, -4.6, 0.3]]) { put('lamppost', x, 0, z, 1, 1, 1, t); addCollider(x, z, 0.14, 0.14); lantern(x + Math.cos(t) * 0.5, 1.93, z - Math.sin(t) * 0.5, 20); }
  lights(-3.4, 2.35, -4.6, 4.9, 2.35, -4.4, 11, 0.5); lights(4.9, 2.35, -4.4, 12.4, 2.7, -10.6, 12, 0.6); lights(-3.4, 2.35, -4.6, -12.5, 3.0, -2.0, 12, 0.6);
  // A quiet seat among the books, and a bed of herbs and glowcaps.
  rug(-9.7, -3.5, 3.0, 2.2, Q, '#27304a', '#c9b080', 1); crowd('armchair', [[-10.4, -3.7, 1.35]], 0.42); crowd('stool', [[-9.4, -4.5]], 0.18); put('candle', -9.4, 0.56, -4.5, 1, 0.2, 1); addFire(-9.4, 0.7, -4.5, { size: 0.2, power: 10, range: 5 });
  put('planter', 2.0, 0, 10.0, 1, 1, 1); addCollider(2.0, 10.0, 0.9, 0.3); put('planter', 7.2, 0, 10.0, 1, 1, 1); addCollider(7.2, 10.0, 0.9, 0.3);
  // The training yard, on beaten straw.
  rug(9.0, 2.0, 5.2, 4.4, 0.25, '#6b5226', '#8a6c34'); buildYard(); put('rack', 11.9, 0, 4.6, 1, 1, 1, -1.5); addCollider(11.9, 4.6, 0.3, 0.75);
  // Stores along the open side, map table by the gate, books by the shrine.
  crowd('barrel', [[11.9, -1.6], [11.3, -0.9, 1], [12.0, -0.5, 2]], 0.36); crowd('crate', [[11.6, 8.9, 0.1, 1.15], [10.6, 9.6, 0.5], [11.55, 8.95, 0.5, 0.8, 0.74]], 0.4); crowd('sacks', [[9.5, 9.7, 0.3], [11.8, 6.6, 2]], 0.42); crowd('pot', [[5.4, 10.1, 0, 1.2]], 0.2);
  put('maptable', -5.7, 0, -8.5, 1.1, 1, 1.1, 0.1); addCollider(-5.7, -8.5, 0.9, 0.55); lantern(-6.3, 0.9, -8.75, 12); put('shelf', -12.2, 0, -4.3, 1, 1, 1, Q); addCollider(-12.2, -4.3, 0.25, 0.7);
  for (const [x, z, t] of [[-0.6, 9.9, 2.4], [-1.0, 2.9, 0.6]]) { put('lamppost', x, 0, z, 1, 1, 1, t); addCollider(x, z, 0.14, 0.14); lantern(x + Math.cos(t) * 0.5, 1.93, z - Math.sin(t) * 0.5, 18); }
  put('goldpile', -10.1, 0, -1.4, 0.45, 0.45, 0.45);
  build(tier);
  hang();
}

function build(tier) {
  tier('hearth', 2, null, () => { lights(-12.5, 3.1, 3.6, -1.0, 2.35, 2.9, 14, 0.55); lights(-12.5, 3.1, 8.2, -0.6, 2.35, 9.9, 13, 0.55); lights(-1.0, 2.35, 2.9, -0.6, 2.35, 9.9, 8, 0.4); });
  tier('hearth', 3, (add) => { add('shelf', -12.2, 0, -2.7, 1, Q); add('cushion', HEARTH.x + 1.9, 0, HEARTH.z - 1.7, 1.2, 1); add('cushion', HEARTH.x - 1.3, 0, HEARTH.z + 1.8, 1.2, 2); add('pot', -1.4, 0, 3.6, 1.3); });
  tier('hearth', 4, (add, fire) => { add('table', 9.0, 0, 7.0, 0.7, 1.4); add('barrel', 9.7, 0, 8.4, 0.95); fire(9.0, 0.66, 7.0, { size: 0.22, power: 14 }); add('stool', 8.2, 0, 6.8); add('stool', 9.8, 0, 6.6); });
  tier('hearth', 5, (add, fire) => { for (const x of [-7.6, 7.4]) { add('statue', x, 0, x < 0 ? 10.1 : 10.2, 0.8, x < 0 ? 2.6 : 3.6); fire(x + 0.6, 0.12, 9.6, { size: 0.3, power: 10 }); } });
}

/** The other bosses hang in a row either side of the arch. */
const KINGS = { cavalier: [-4.45, 2.6], weaver: [-6.75, 2.6], abbot: [-2.55, 3.35], ashmother: [2.55, 3.35] };
/** Trophies hang between the gate and the forge; the Colossus's head goes over the gate. */
function hang() {
  addFire(5.6, 2.6, -9.6, { size: 0, power: 26, range: 5.5 }); lantern(7.55, 2.35, -10.2); lantern(3.75, 2.35, -10.2);
  Object.keys(TROPHIES).forEach((kind, i) => {
    const m = prop(`t_${kind}`); if (kind === 'colossus') { m.position.set(0, 4.25, -10.35); m.scale.setScalar(1.15); } else if (KINGS[kind]) { m.position.set(...KINGS[kind], -10.7); m.scale.setScalar(1.35); } else { m.position.set(4.3 + (i % 4) * 0.92, 2.72 - Math.floor(i / 4) * 0.98, -10.72); m.scale.setScalar(1.08); }
    m.visible = false; areaGroup().add(m); trophies[kind] = m;
  });
  const spots = [[-10.3, 2.6, 0.9], [-11.9, -0.7, 1.15], [-9.9, -0.4, 1.0], [-12.0, 2.9, 1.2], [-9.2, 1.9, 1.35]];
  for (const [x, z, s] of spots) { const m = prop('goldpile'); m.position.set(x, 0, z); m.scale.setScalar(s); m.rotation.y = x * 7; m.visible = false; areaGroup().add(m); hoard.push(m); }
}

/** Puts up whatever has been earned. Returns the kinds newly added to the wall. */
export function dressHideout() {
  const fresh = [];
  for (const [kind, need] of Object.entries(TROPHIES)) { const won = (save.kills[kind] || 0) >= need; trophies[kind].visible = won; if (won && !save.trophies.includes(kind)) { save.trophies.push(kind); fresh.push(kind); } }
  hoard.forEach((m, i) => { m.visible = save.hauled >= HOARD_STEPS[i]; });
  return fresh;
}
