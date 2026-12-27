import { controls, consume, clearPresses } from './controls.js';
import { save, writeSave, heroSave, canPay, pay, weaponCost, weaponCap, stationCost, stashSize } from './save.js';
import { RARITY } from './items.js';
import { topTier, isOpen } from './stages.js';
import { VIEWS } from './views.js';
import { burst, shake, pop, countUp, sequence, stopSequence } from './uifx.js';
import { playSound, setVolume, volumeOf } from './audio.js';

// Runs the menus: opening, choosing, and the show that goes with it. Works by touch, mouse, keyboard
// and gamepad: the stick or D-pad moves the highlight, A or E chooses, B or Escape goes back.
const root = document.getElementById('panel'), $ = (q) => root.querySelector(q), $$ = (q) => [...root.querySelectorAll(q)];
const GLOW = ['#dfe6ee', '#6aa8ff', '#c07bff', '#ffb84a'], OPENING = { forge: 'slamUi', vault: 'chest', shrine: 'bless', hearth: 'page', descend: 'page', blessing: 'bless', pause: 'slamUi', settings: 'slamUi', result: 'slamUi' };
let current = null, args = null, picked = null, hot = null, tiltX = 0, tiltY = 0, hold = 0, hooks = {}, locked = false, armed = 0;

export const isPanelOpen = () => !root.hidden;
/** True for the refuge's stations, which are shown beside a live view of the hero. */
export const isStation = () => !root.hidden && ['forge', 'vault', 'shrine', 'hearth', 'descend'].includes(current);
export function initPanels(callbacks) {
  hooks = callbacks;
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && b.dataset.do === 'vol') { const r = b.querySelector('.track').getBoundingClientRect(); turnDial(b, Math.round((e.clientX - r.left) / r.width * 10)); } else if (b && !b.disabled) act(b); else if (e.target === root && !locked) closePanel(); });
  root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') light(null); });
}
export function openPanel(name, data = null) {
  if (name === 'descend') data = isOpen(save.stage) ? { stage: save.stage, tier: Math.max(1, Math.min(save.tier, topTier(save.stage))) } : { stage: 0, tier: topTier(0) };
  current = name; args = data; picked = null; locked = name === 'blessing' || name === 'result'; armed = performance.now() + (name === 'blessing' ? 900 : locked ? 500 : 0);
  clearPresses(); hot = null; tiltX = tiltY = 9; hold = 0.4; // whatever was held to get here doesn't count
  root.hidden = false; root.className = `at-${name}`; document.body.classList.add('menu'); document.body.classList.toggle('station', isStation()); playSound(OPENING[name]);
  if (name === 'vault') { const first = Object.values(heroSave().gear).find(Boolean) || save.stash[0]; if (first) picked = first.id; }
  draw(); const s = $('.sheet'); if (s) s.classList.add('enter');
  stopSequence(); if (name === 'result') show(data); else if (name === 'blessing') sequence([[420, () => playSound('page')], [130, () => playSound('page')], [130, () => playSound('page')]]);
}
export function closePanel() { if (root.hidden) return; root.hidden = true; stopSequence(); document.body.classList.remove('menu', 'station'); clearPresses(); current = null; hot = null; if (hooks.closed) hooks.closed(); }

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
  close: () => closePanel(), stage: (v) => { save.stage = Number(v); save.tier = topTier(save.stage); args = { stage: save.stage, tier: save.tier }; writeSave(); draw(); playSound('page'); }, tier: (v) => { save.tier = Number(v); args = { ...args, tier: save.tier }; writeSave(); draw(); playSound('page'); },
  go: () => { const { stage, tier } = args; closePanel(); hooks.descend(stage, tier); }, done: () => { closePanel(); hooks.done(); }, abandon: () => { closePanel(); hooks.abandon(); },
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

/** What the highlight can land on. The corner X is only for fingers and mice, unless it is all there is: B already closes. */
const choices = () => { const all = $$('button:not(:disabled)'), rest = all.filter((b) => !b.classList.contains('x')); return rest.length ? rest : all; };
const middle = (r) => [r.left + r.width / 2, r.top + r.height / 2];
/** Puts the highlight on a button. It is drawn by our own class, because phones hide the browser's focus ring after a touch. */
function light(b) { if (hot) hot.classList.remove('hot'); hot = b; if (b) { b.classList.add('hot'); b.focus({ preventScroll: true }); } }
const isLit = () => hot && root.contains(hot);

function draw() {
  const pane = $('.scroll'), y = pane ? pane.scrollTop : 0, mark = isLit() && [hot.dataset.do, hot.dataset.v, ...middle(hot.getBoundingClientRect())];
  root.innerHTML = VIEWS[current](args, picked); if ($('.scroll')) $('.scroll').scrollTop = y; hot = null;
  if (controls.mode === 'touch') return;
  const all = choices(); let next = mark && all.find((b) => b.dataset.do === mark[0] && b.dataset.v === mark[1]);
  if (mark && (!next || stay)) { let near = Infinity; const items = all.filter((b) => b.dataset.do === 'pick'); for (const b of current === 'vault' && items.length ? items : all) { const [x, z] = middle(b.getBoundingClientRect()), d = Math.hypot(x - mark[2], z - mark[3]); if (d < near) { near = d; next = b; } } } // what was here is gone: take the closest, and never slide from melting onto building
  light(next || first(all)); if (current === 'vault' && !picked && hot && hot.dataset.do === 'pick') { picked = hot.dataset.v; draw(); } // always show what is highlighted
}
let stay = false; // set while an item moves between chest and hero, so the highlight stays put instead of chasing it
const first = (all) => (picked && all.find((b) => b.dataset.do === 'pick' && b.dataset.v === picked)) || $('.main:not(:disabled)') || all[0];

/** Moves the highlight to the nearest button in a direction, judged from edge to edge so big and small buttons line up. */
function shift(dx, dy) {
  const all = choices(); if (!isLit()) { light(first(all)); return; }
  if (dx && hot.dataset.do === 'vol') { turnDial(hot, volumeOf(hot.dataset.v) + dx); return; }
  const a = hot.getBoundingClientRect(), [ax, ay] = middle(a); let best = null, score = Infinity;
  for (const b of all) {
    if (b === hot) continue; const r = b.getBoundingClientRect(), [x, y] = middle(r); if ((x - ax) * dx + (y - ay) * dy < 6) continue;
    const ahead = Math.max(0, dx ? (dx > 0 ? r.left - a.right : a.left - r.right) : (dy > 0 ? r.top - a.bottom : a.top - r.bottom)), aside = Math.max(0, dx ? Math.max(r.top - a.bottom, a.top - r.bottom) : Math.max(r.left - a.right, a.left - r.right)), drift = dx ? Math.abs(y - ay) : Math.abs(x - ax);
    const s = ahead + aside * 2.5 + drift * 0.3; if (s < score) { score = s; best = b; }
  }
  const pane = $('.scroll'); if (!best) { if (pane && dy) pane.scrollBy(0, dy * 90); return; }
  light(best); playSound('click'); if (best.dataset.do === 'pick' && picked !== best.dataset.v) { picked = best.dataset.v; draw(); } // looking at an item shows it
  if (isLit()) hot.scrollIntoView({ block: 'nearest' });
}

/** A on the highlighted button. On an item it wears it or takes it off, since it is already being looked at. */
function press() {
  if (!isLit()) { light(first(choices())); return; }
  if (hot.dataset.do !== 'pick') { if (!hot.disabled && hot.dataset.do !== 'vol') act(hot); return; }
  const b = $('.acts .btn'); if (!b || b.disabled) { playSound('deny'); shake(hot, 4); return; } stay = true; act(b); stay = false;
}
function turnDial(b, n) { const was = volumeOf(b.dataset.v); setVolume(b.dataset.v, n); const now = volumeOf(b.dataset.v); b.style.setProperty('--n', now); b.querySelector('b').textContent = now || 'Off'; if (now !== was) playSound(b.dataset.v === 'effects' ? 'hit_blade' : 'click'); }

/** Each frame a menu is open. */
export function updatePanel(dt) {
  // One axis at a time, with a little give so a shaky stick doesn't skip; holding a direction repeats.
  const mx = controls.moveX, my = -controls.moveY, wide = Math.abs(mx) >= Math.abs(my), k = tiltX || tiltY ? 0.35 : 0.55, x = wide && Math.abs(mx) > k ? Math.sign(mx) : 0, y = !wide && Math.abs(my) > k ? Math.sign(my) : 0;
  if (!x && !y) tiltX = tiltY = 0; else if (tiltX !== 9 && (x !== tiltX || y !== tiltY)) { tiltX = x; tiltY = y; hold = 0.36; shift(x, y); } else if ((hold -= dt) <= 0) { tiltX = x; tiltY = y; hold = 0.11; shift(x, y); }
  const pane = $('.scroll'), look = controls.pad ? controls.pad.axes[3] || 0 : 0; if (pane && Math.abs(look) > 0.25) pane.scrollTop += look * 700 * dt;
  if (consume('jump') || consume('interact')) press();
  else if (consume('attack') && current === 'vault') { const melt = $('.melt:not(:disabled)'); if (melt) { light(melt); melt.scrollIntoView({ block: 'nearest' }); playSound('click'); } } else if ((consume('cancel') || consume('back')) && !locked) closePanel();
}
