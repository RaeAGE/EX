import * as THREE from 'three';
import { camera } from './world.js';
import { icon } from './icons.js';

// Health bars, damage numbers, combo counter and banners. Elements are made once and reused.
const $ = (id) => document.getElementById(id);
const layer = $('floaters'), fill = $('hp-fill'), ghost = $('hp-ghost'), hpText = $('hp-text'), barEl = $('hp'), hurtEl = $('hurt');
const comboEl = $('combo'), bannerEl = $('banner'), bossEl = $('boss');
const numbers = [], bars = [], v = new THREE.Vector3();
let nextNumber = 0, shownHp = -1, shownMax = 0, ghostHp = 1, bannerTime = 0, hurtTime = 0, comboPop = 0, shownBoss = null;

for (let i = 0; i < 28; i++) {
  const el = document.createElement('span'); el.className = 'num'; el.style.opacity = 0; layer.append(el);
  numbers.push({ el, x: 0, y: 0, z: 0, age: 9, drift: 0, big: false });
}
for (let i = 0; i < 60; i++) {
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

const toastEl = $('toast'), runEl = $('run'), flaskBtn = $('btn-flask');
let toastTime = 0;
/** A line of news near the bottom: something picked up, a level gained. */
export function showToast(text, color = '') { toastEl.textContent = text; toastEl.style.color = color; toastTime = 2.4; }

/** Where you are, what you carry and how many flasks are left. Pass null outside a run. */
export function setRunHud(run, pack = null, place = '', tier = '') {
  runEl.hidden = !run; flaskBtn.hidden = !run; if (!run) return;
  const at = { walk: -1, waves: run.wave - 1, lull: 3, boss: 3, won: 4 }[run.phase], pips = [0, 1, 2, 3].map((i) => `<i class="${i < at ? 'done' : i === at && run.fighting ? 'now' : ''}${i === 3 ? ' last' : ''}"></i>`).join('');
  runEl.innerHTML = `<div class="track">${pips}<span>${place} ${tier}</span></div><div class="carry">${Object.entries(pack.bag).filter(([, n]) => n).map(([k, n]) => `<span class="mat">${icon(k)}<b>${n}</b></span>`).join('')}${pack.items.length ? `<span class="mat">${icon('crown')}<b>${pack.items.length}</b></span>` : ''}</div><div class="flasks">${icon('flask').repeat(run.flasks)}<span>${run.flasks ? '' : 'No flasks'}</span></div>`;
  flaskBtn.dataset.n = run.flasks; flaskBtn.classList.toggle('out', !run.flasks);
}
const manaEl = $('mana'), spellEls = [...$('spells').children], spellBtns = [1, 2, 3].map((i) => $(`btn-spell${i}`)); let shownMana = -1, padKeys = null;
/** The mage's mana bar, and which spells it can pay for. */
export function updateManaHud(mana, spells) {
  if (!mana.on) return;
  const pad = document.body.classList.contains('pad'); if (pad !== padKeys) { padKeys = pad; spellEls.forEach((el, i) => { el.lastChild.textContent = pad ? `LB+${'XYB'[i]}` : i + 1; }); }
  const now = Math.floor(mana.now); manaEl.classList.toggle('denied', mana.denied > 0); if (now === shownMana) return; shownMana = now;
  manaEl.firstChild.style.transform = `scaleX(${mana.now / mana.max})`;
  spells.forEach((s, i) => { const off = mana.now < s.cost; spellEls[i].classList.toggle('off', off); spellBtns[i].classList.toggle('off', off); });
}
const voices = new Map();
/** A name, and sometimes a line of speech, floating over someone at home. */
export function say(id, name, line, x, y, z, seen) {
  let v2 = voices.get(id); if (!v2) { const el = document.createElement('div'); el.className = 'say'; el.innerHTML = '<b></b><span></span>'; layer.append(el); v2 = { el, name: '', line: '' }; voices.set(id, v2); }
  const show = seen && project(x, y, z); v2.el.style.opacity = show ? 1 : 0; if (!show) return;
  if (v2.name !== name) { v2.name = name; v2.el.firstChild.textContent = name; } if (v2.line !== line) { v2.line = line; v2.el.lastChild.textContent = line; }
  v2.el.style.transform = `translate(${v.x}px, ${v.y}px) translate(-50%, -100%)`;
}
export function hushAll() { for (const k of voices.values()) k.el.style.opacity = 0; }
/** Damage reads differently for elites: their bar takes the colour of their trait. */
const TRAIT_BAR = { swift: '#4fb4ff', molten: '#ff8a2a', warded: '#b47bff', vampiric: '#ff3a4a' };

export function updateHud(dt, vitals, foes) {
  const hp = vitals.hp / vitals.max;
  if (hp !== shownHp || vitals.max !== shownMax) { shownHp = hp; shownMax = vitals.max; barEl.classList.toggle('low', hp < 0.3 && hp > 0); fill.style.transform = `scaleX(${hp})`; hpText.textContent = `${Math.ceil(vitals.hp)} / ${vitals.max}`; }
  ghostHp = hp > ghostHp ? hp : Math.max(hp, ghostHp - dt * 0.45);
  ghost.style.transform = `scaleX(${ghostHp})`;
  fill.classList.toggle('venomed', vitals.poison > 0);
  hurtTime = Math.max(0, hurtTime - dt * 2.4);
  hurtEl.style.opacity = Math.max(hurtTime, hp < 0.28 && !vitals.dead ? 0.42 + Math.sin(performance.now() / 260) * 0.14 : 0);
  comboPop = Math.max(0, comboPop - dt * 6);
  comboEl.style.transform = `scale(${1 + comboPop * 0.28})`;
  toastTime -= dt; toastEl.style.opacity = Math.max(0, Math.min(1, toastTime * 2));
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
    if (foe && foe.active && foe.hp > 0 && (foe.def.boss || (foe.def.mini && !boss))) boss = foe;
    const show = !!foe && !foe.def.boss && !foe.def.mini && foe.targetable && (part < 1 || foe.trait) && project(foe.position.x, foe.def.height + 0.25, foe.position.z);
    if (b.el.hidden === show) b.el.hidden = !show;
    if (!show) continue;
    b.el.style.transform = `translate(${v.x}px, ${v.y}px) translate(-50%, -50%)`;
    const tone = foe.trait ? TRAIT_BAR[foe.trait] : ''; if (b.tone !== tone) { b.tone = tone; b.inner.style.background = tone; b.el.classList.toggle('elite', !!tone); }
    if (b.shown !== part) { b.shown = part; b.inner.style.transform = `scaleX(${part})`; }
  }
  if (boss !== shownBoss) { shownBoss = boss; bossEl.hidden = !boss; if (boss) { bossEl.children[0].textContent = boss.def.name; const cuts = boss.def.phases || []; bossEl.style.setProperty('--cuts', cuts.length ? cuts.map((c) => `linear-gradient(90deg, transparent ${c * 100 - 0.4}%, #000 ${c * 100 - 0.4}% ${c * 100 + 0.4}%, transparent ${c * 100 + 0.4}%)`).join() : 'none'); bossEl.style.setProperty('--tint', `#${(boss.def.tint || 0x4fe39a).toString(16).padStart(6, '0')}`); } }
  if (boss) bossEl.children[1].firstElementChild.style.transform = `scaleX(${Math.max(0, boss.hp / boss.maxHp)})`;
}
