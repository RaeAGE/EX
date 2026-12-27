import { HEROES } from './heroes.js';
import { updateSelectCamera, heroLight } from './world.js';
import { traceBlades, setTrailColors } from './trail.js';
import { controls, consume, clearPresses } from './controls.js';
import * as THREE from 'three';

// Hero select: the three stand on the seal, side by side as the camera sees them.
const SAVE_KEY = 'ex.hero', SPACING = 1.5;
const screen = document.getElementById('select'), cards = document.getElementById('cards');
const target = new THREE.Vector3();
let heroes, chosen = 0, onEnter, demo = null, demoTime = 0, wait = 0, tilt = 0;

export const isSelecting = () => !screen.hidden;

function savedHero() {
  try { return Math.max(0, HEROES.findIndex((h) => h.id === localStorage.getItem(SAVE_KEY))); } catch { return 0; }
}

export function initSelect(list, enter) {
  heroes = list; onEnter = enter; chosen = savedHero();
  HEROES.forEach((def, i) => {
    const b = document.createElement('button');
    b.className = 'card';
    b.style.setProperty('--glow', `#${def.glow.toString(16).padStart(6, '0')}`);
    b.innerHTML = '<strong></strong><span></span>';
    b.children[0].textContent = def.name; b.children[1].textContent = def.style;
    b.addEventListener('click', () => { choose(i); b.blur(); });
    cards.append(b);
  });
  document.getElementById('enter').addEventListener('click', (e) => { e.currentTarget.blur(); enterGame(); });
}

function choose(i) {
  heroes[chosen].idle(0.2);
  chosen = i; demo = null; wait = 0.35;
  setTrailColors(HEROES[i].trail);
  [...cards.children].forEach((c, k) => { c.classList.toggle('on', k === i); c.setAttribute('aria-pressed', k === i); });
}

export function openSelect() {
  clearPresses(); tilt = Math.sign(controls.moveX); // whatever was held to get here doesn't count
  screen.hidden = false;
  document.body.classList.add('selecting');
  heroes.forEach((h, i) => {
    const side = (i - 1) * SPACING;
    h.root.visible = true;
    h.root.position.set(side * 0.707, 0, -side * 0.707);
    h.root.rotation.y = Math.PI / 4 - (i - 1) * 0.16;
    h.idle(0); h.update(0);
    if (h.cape) { h.cape.mesh.visible = true; h.cape.reset(); }
  });
  choose(chosen);
  updateSelect(0, true);
}

function enterGame() {
  if (!isSelecting()) return;
  try { localStorage.setItem(SAVE_KEY, HEROES[chosen].id); } catch { /* private browsing: fine, just not remembered */ }
  clearPresses();
  screen.hidden = true;
  document.body.classList.remove('selecting');
  heroes.forEach((h, i) => { h.root.visible = i === chosen; if (h.cape) h.cape.mesh.visible = i === chosen; });
  onEnter(heroes[chosen]);
}

/** The highlighted hero shows off their combo every few seconds. */
function showOff(dt) {
  const hero = heroes[chosen], list = hero.def.combo;
  wait -= dt;
  if (demo === null) {
    if (wait > 0) return;
    demo = 0; demoTime = 0; hero.holding = false;
    hero.play(list[0].clip, 0.15, list[0].rate, list[0].from);
  }
  demoTime += dt;
  const c = list[demo], at = c.from + demoTime * c.rate;
  traceBlades(hero.blades, at >= c.cut[0] && at <= c.cut[1]);
  const last = demo === list.length - 1;
  if (at < (last ? c.end : c.next)) return;
  if (last) { demo = null; wait = 3.2; hero.idle(0.3); return; }
  demo++; demoTime = 0;
  hero.play(list[demo].clip, 0.1, list[demo].rate, list[demo].from);
}

export function updateSelect(dt, snap = false) {
  // Left/right on keys, stick or pad moves between heroes; attack, dodge or interact confirms.
  const push = Math.abs(controls.moveX) > 0.5 ? Math.sign(controls.moveX) : 0;
  if (push && push !== tilt) choose((chosen + push + heroes.length) % heroes.length);
  tilt = push;
  const go = consume('jump') || consume('interact'), swing = consume('attack');
  if (go || (swing && controls.mode === 'gamepad')) { enterGame(); return; }

  showOff(dt);
  for (const h of heroes) { h.update(dt); if (h.cape) h.cape.update(dt); }
  const narrow = innerWidth / innerHeight < 1.2;
  target.copy(heroes[chosen].root.position).multiplyScalar(narrow ? 1 : 0.2);
  heroLight.position.copy(heroes[chosen].root.position);
  heroLight.position.x += 1.5; heroLight.position.y = 2.2; heroLight.position.z += 1.5;
  updateSelectCamera(dt, target, snap);
}
