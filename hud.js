import * as THREE from 'three';
import { camera } from './world.js';

// Health bars, damage numbers, combo counter and banners. Elements are made once and reused.
const $ = (id) => document.getElementById(id);
const layer = $('floaters'), fill = $('hp-fill'), ghost = $('hp-ghost'), hpText = $('hp-text'), hurtEl = $('hurt');
const comboEl = $('combo'), bannerEl = $('banner'), bossEl = $('boss');
const numbers = [], bars = [], v = new THREE.Vector3();
let nextNumber = 0, shownHp = -1, ghostHp = 1, bannerTime = 0, hurtTime = 0, comboPop = 0, shownBoss = null;

for (let i = 0; i < 20; i++) {
  const el = document.createElement('span'); el.className = 'num'; el.style.opacity = 0; layer.append(el);
  numbers.push({ el, x: 0, y: 0, z: 0, age: 9, drift: 0, big: false });
}
for (let i = 0; i < 9; i++) {
  const el = document.createElement('div'); el.className = 'foe-bar'; el.innerHTML = '<i></i>'; el.hidden = true; layer.append(el);
  bars.push({ el, inner: el.firstChild, shown: -1 });
}

function project(x, y, z) {
  v.set(x, y, z).project(camera);
  v.x = (v.x * 0.5 + 0.5) * innerWidth; v.y = (0.5 - v.y * 0.5) * innerHeight;
  return v.z < 1;
}

/** Floats a number (or word) up from a point. kind: hit, crit, taken, chip, venom, heal, parry. */
export function showNumber(x, y, z, text, kind) {
  const n = numbers[nextNumber]; nextNumber = (nextNumber + 1) % numbers.length;
  Object.assign(n, { x, y, z, age: 0, drift: (Math.random() - 0.5) * 46, big: kind === 'crit' || kind === 'parry' });
  n.el.textContent = text; n.el.className = `num ${kind}`;
}

export function setCombo(hits) {
  comboEl.hidden = hits < 3;
  if (hits >= 3) { comboEl.firstElementChild.textContent = hits; comboPop = 1; }
}

export function flashHurt(heavy) { hurtTime = heavy ? 1 : 0.6; }

export function showBanner(title, sub = '') {
  bannerEl.children[0].textContent = title; bannerEl.children[1].textContent = sub;
  bannerTime = 2.6;
}

export function updateHud(dt, vitals, foes) {
  const hp = vitals.hp / vitals.max;
  if (hp !== shownHp) { shownHp = hp; fill.style.transform = `scaleX(${hp})`; hpText.textContent = `${Math.ceil(vitals.hp)} / ${vitals.max}`; }
  ghostHp = hp > ghostHp ? hp : Math.max(hp, ghostHp - dt * 0.45);
  ghost.style.transform = `scaleX(${ghostHp})`;
  fill.classList.toggle('venomed', vitals.poison > 0);
  hurtTime = Math.max(0, hurtTime - dt * 2.4);
  hurtEl.style.opacity = Math.max(hurtTime, hp < 0.28 && !vitals.dead ? 0.42 + Math.sin(performance.now() / 260) * 0.14 : 0);
  comboPop = Math.max(0, comboPop - dt * 6);
  comboEl.style.transform = `scale(${1 + comboPop * 0.28})`;
  bannerTime -= dt;
  bannerEl.style.opacity = Math.max(0, Math.min(1, bannerTime * 2, (2.6 - bannerTime) * 4));

  for (const n of numbers) {
    if (n.age > 1) continue;
    n.age += dt * 1.15;
    if (n.age > 1) { n.el.style.opacity = 0; continue; }
    project(n.x, n.y, n.z);
    const pop = n.age < 0.12 ? 0.6 + n.age * 7 : Math.max(1, 1.44 - (n.age - 0.12) * 3.4), rise = 1 - (1 - n.age) ** 2;
    n.el.style.transform = `translate(${v.x + n.drift * rise}px, ${v.y - rise * 54}px) translate(-50%, -50%) scale(${pop * (n.big ? 1.3 : 1)})`;
    n.el.style.opacity = n.age > 0.65 ? (1 - n.age) / 0.35 : 1;
  }
  let boss = null;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], foe = foes[i], part = foe ? foe.hp / (foe.maxHp || 1) : 0;
    if (foe && foe.def.boss && foe.active && foe.hp > 0) boss = foe;
    const show = !!foe && !foe.def.boss && foe.targetable && part < 1 && project(foe.position.x, foe.def.height + 0.25, foe.position.z);
    if (b.el.hidden === show) b.el.hidden = !show;
    if (!show) continue;
    b.el.style.transform = `translate(${v.x}px, ${v.y}px) translate(-50%, -50%)`;
    if (b.shown !== part) { b.shown = part; b.inner.style.transform = `scaleX(${part})`; }
  }
  if (boss !== shownBoss) { shownBoss = boss; bossEl.hidden = !boss; if (boss) bossEl.children[0].textContent = boss.def.name; }
  if (boss) bossEl.children[1].firstElementChild.style.transform = `scaleX(${Math.max(0, boss.hp / boss.maxHp)})`;
}
