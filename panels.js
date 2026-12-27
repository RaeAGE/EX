import { controls, consume, clearPresses } from './controls.js';
import { save, writeSave, heroSave, canPay, pay, weaponCost, weaponCap, stationCost, stashSize } from './save.js';
import { RARITY } from './items.js';
import { VIEWS } from './views.js';
import { burst, shake, pop, countUp, sequence, stopSequence } from './uifx.js';
import { playSound } from './audio.js';

// Runs the menus: opening, choosing, and the show that goes with it. Works by touch, mouse, keyboard
// and gamepad: the stick moves the highlight, A or E chooses, B or Escape goes back.
const root = document.getElementById('panel'), $ = (q) => root.querySelector(q), $$ = (q) => [...root.querySelectorAll(q)];
const GLOW = ['#dfe6ee', '#6aa8ff', '#c07bff', '#ffb84a'], OPENING = { forge: 'slamUi', vault: 'chest', shrine: 'bless', hearth: 'page', descend: 'page', blessing: 'bless', pause: 'slamUi', result: 'slamUi' };
let current = null, args = null, picked = null, tilt = 0, hooks = {}, locked = false, armed = 0;

export const isPanelOpen = () => !root.hidden;
/** True for the refuge's stations, which are shown beside a live view of the hero. */
export const isStation = () => !root.hidden && ['forge', 'vault', 'shrine', 'hearth', 'descend'].includes(current);
export function initPanels(callbacks) {
  hooks = callbacks;
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) act(b); else if (e.target === root && !locked) closePanel(); });
}
export function openPanel(name, data = null) {
  current = name; args = data; picked = null; locked = name === 'blessing' || name === 'result'; armed = performance.now() + (name === 'blessing' ? 900 : locked ? 500 : 0);
  clearPresses(); tilt = 1; root.hidden = false; root.className = `at-${name}`; document.body.classList.add('menu'); document.body.classList.toggle('station', isStation()); playSound(OPENING[name]);
  if (name === 'vault') { const first = Object.values(heroSave().gear).find(Boolean) || save.stash[0]; if (first) picked = first.id; }
  draw(); const s = $('.sheet'); if (s) s.classList.add('enter');
  stopSequence(); if (name === 'result') show(data); else if (name === 'blessing') sequence([[420, () => playSound('page')], [130, () => playSound('page')], [130, () => playSound('page')]]);
}
export function closePanel() { if (root.hidden) return; root.hidden = true; stopSequence(); document.body.classList.remove('menu', 'station'); clearPresses(); current = null; if (hooks.closed) hooks.closed(); }

/** The end-of-run reveal: haul counts up, finds land one by one, experience fills, levels burst. */
function show(r) {
  const steps = [[360, () => shake($('.sheet'), 5)]];
  for (const el of $$('[data-step]')) steps.push([170, () => { el.classList.add('in'); const b = el.querySelector('b'); countUp(b, Number(b.dataset.count), 380, () => playSound('count')); }]);
  for (const el of $$('[data-find]')) { const k = Number(el.dataset.find); steps.push([k > 1 ? 650 : 330, () => { el.classList.add('in'); playSound(r.died ? 'deny' : k > 1 ? 'epic' : 'drop'); if (!r.died) { burst(el.querySelector('.tile'), GLOW[k], 12 + k * 16, 0.7 + k * 0.3, k > 1 ? 'star' : 'spark'); if (k > 1) shake($('.sheet'), 3 + k * 2); } }]); }
  steps.push([350, () => { const b = $('.who [data-count]'); countUp(b, Number(b.dataset.count), 800, () => playSound('count')); }]);
  const bar = () => $('#xp'); for (let i = 0; i < r.levels; i++) {
    steps.push([i ? 420 : 60, () => { bar().style.transform = 'scaleX(1)'; }]);
    steps.push([620, () => { const lv = $('#lv'); lv.textContent = r.levelFrom + i + 1; pop(lv, 2.6); playSound('level'); burst(lv, '#ffd46a', 54, 1.25, 'star'); $('.who').classList.add('levelled'); bar().style.transition = 'none'; bar().style.transform = 'scaleX(0)'; void bar().offsetWidth; bar().style.transition = ''; }]);
  }
  steps.push([r.levels ? 380 : 60, () => { bar().style.transform = `scaleX(${r.xpTo})`; }]);
  for (const el of $$('[data-news]')) steps.push([420, () => { el.classList.add('in'); playSound('take'); burst(el, '#8fffc0', 18, 0.8, 'star'); }]);
  sequence(steps);
}

const at = (q) => $(q) || $('.sheet');
const ACTS = {
  close: () => closePanel(), depth: (v) => { args = Number(v); save.depth = args; writeSave(); draw(); playSound('page'); },
  go: (v) => { closePanel(); hooks.descend(Number(v)); }, done: () => { closePanel(); hooks.done(); }, abandon: () => { closePanel(); hooks.abandon(); },
  build(id) { if (!pay(stationCost(save.base[id]))) return; save.base[id]++; writeSave(); playSound('build'); hooks.built(id); draw(); burst(at('.works .lit:last-of-type'), '#ffc04a', 46, 1); shake($('.sheet')); pop($('.works .pips')); },
  reforge() { const h = heroSave(); if (h.weapon >= weaponCap() || !canPay(weaponCost(h.weapon))) return; pay(weaponCost(h.weapon)); h.weapon++; writeSave(); playSound('anvil'); hooks.gear(); draw(); burst(at('.blank'), '#ffb04a', 70, 1.4); burst(at('.blank'), '#fff2c0', 20, 0.7, 'star'); shake($('.sheet'), 9); pop($('#plus'), 2.4); },
  pick: (v) => { picked = v; draw(); const c = $('.card'); if (c) c.classList.add('fresh'); playSound('click'); },
  equip(id) { const h = heroSave(), i = save.stash.findIndex((k) => k.id === id); if (i < 0) return; const [it] = save.stash.splice(i, 1), old = h.gear[it.slot]; if (old) save.stash.push(old); h.gear[it.slot] = it; writeSave(); playSound(it.rarity > 1 ? 'epic' : 'metal'); hooks.gear(it); draw(); const t = $(`.doll [data-v="${id}"]`); burst(t || $('.sheet'), GLOW[it.rarity], 20 + it.rarity * 14, 0.8, it.rarity > 1 ? 'star' : 'spark'); pop(t, 1.5); },
  unequip(slot) { const h = heroSave(); if (!h.gear[slot] || save.stash.length >= stashSize()) return; save.stash.push(h.gear[slot]); h.gear[slot] = null; writeSave(); playSound('take'); hooks.gear(); draw(); },
  salvage(id, b) { const i = save.stash.findIndex((k) => k.id === id); if (i < 0) return; const spot = b.getBoundingClientRect(), [it] = save.stash.splice(i, 1); for (const [k, n] of Object.entries(RARITY[it.rarity].salvage)) save.bag[k] += n; picked = null; writeSave(); playSound('burst'); draw(); burst({ x: spot.left + spot.width / 2, y: spot.top }, '#ff7a2a', 40, 0.9, 'ember'); },
  skill(k) { const h = heroSave(); if (!h.points) return; h.points--; h.skills[k]++; writeSave(); playSound('level'); hooks.gear(); draw(); const r = $(`.rune[data-v="${k}"]`); burst(r, '#8fd8ff', 44, 1, 'star'); pop(r, 1.2); },
  switch: (id) => { closePanel(); hooks.switch(id); },
  bless(id, b) { armed = Infinity; const gift = args.find((k) => k.id === id); b.classList.add('taken'); root.classList.add('chosen'); playSound('level'); burst(b, '#8fffc0', 60, 1.2, 'star'); setTimeout(() => { closePanel(); hooks.bless(gift); }, 520); },
};
function act(b) { if (performance.now() < armed) return; const what = b.dataset.do; if (what === 'close' || what === 'done') playSound('click'); ACTS[what](b.dataset.v, b); }

function draw() {
  const pane = $('.scroll'), y = pane ? pane.scrollTop : 0, was = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset : null, mark = was && [was.do, was.v];
  root.innerHTML = VIEWS[current](args, picked); if ($('.scroll')) $('.scroll').scrollTop = y;
  if (controls.mode === 'touch') return;
  const all = choices(), same = mark && all.find((b) => b.dataset.do === mark[0] && b.dataset.v === mark[1]);
  const first = same || $('.main:not(:disabled)') || all.find((b) => !b.classList.contains('x')) || all[0]; if (first) first.focus({ preventScroll: true });
}
const choices = () => $$('button:not(:disabled)');

/** Moves the highlight to the nearest button in a direction. */
function shift(dx, dy) {
  const all = choices(), from = root.contains(document.activeElement) ? document.activeElement : null; if (!from) { if (all[0]) all[0].focus(); return; }
  const a = from.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, score = Infinity;
  for (const b of all) {
    if (b === from) continue; const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx);
    if (along < 4) continue; const s = along + off * 2; if (s < score) { score = s; best = b; }
  }
  if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest' }); playSound('click'); }
}
export function updatePanel() {
  const x = Math.abs(controls.moveX) > 0.5 ? Math.sign(controls.moveX) : 0, y = Math.abs(controls.moveY) > 0.5 ? -Math.sign(controls.moveY) : 0;
  if ((x || y) && !tilt) shift(y ? 0 : x, y); tilt = x || y;
  if (consume('jump') || consume('interact')) { const b = document.activeElement; if (b && root.contains(b) && b.dataset.do && !b.disabled) act(b); }
  else if ((consume('dodge') || consume('back')) && !locked) closePanel();
}
