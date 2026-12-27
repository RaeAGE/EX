import { controls, consume, clearPresses } from './controls.js';
import { save, writeSave, heroSave, xpNeeded, isTired, canPay, pay, MATERIALS, STATIONS, MAX_STATION, MAX_WEAPON, MAX_LEVEL, MAX_DEPTH, TIRED, stationCost, weaponCost, weaponCap, stashSize, packSize, flaskCount } from './save.js';
import { RARITY, ABILITIES, SLOT_NAMES, STAT_TEXT, heroStats } from './items.js';
import { HEROES } from './heroes.js';
import { playSound } from './audio.js';

// Every menu in the refuge and the crypt. Works by touch, mouse, keyboard and gamepad:
// the stick moves the highlight, A or E chooses, B or Escape goes back.
const root = document.getElementById('panel'), $ = (q) => root.querySelector(q);
let current = null, args = null, picked = null, tilt = 0, hooks = {}, locked = false, armed = 0;

export const isPanelOpen = () => !root.hidden;
export function initPanels(callbacks) {
  hooks = callbacks;
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) act(b); else if (e.target === root && !locked) closePanel(); });
}
export function openPanel(name, data = null) {
  current = name; args = data; picked = null; locked = name === 'blessing' || name === 'result'; armed = performance.now() + (locked ? 350 : 0);
  clearPresses(); tilt = 1; root.hidden = false; document.body.classList.add('menu'); playSound(name === 'blessing' ? 'bless' : 'open'); draw();
}
export function closePanel() { if (root.hidden) return; root.hidden = true; document.body.classList.remove('menu'); clearPresses(); current = null; if (hooks.closed) hooks.closed(); }

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const heroDef = (id = save.active) => HEROES.find((h) => h.id === id);
const mats = (bag, have = null) => Object.entries(bag).filter(([, n]) => n > 0).map(([k, n]) => `<span class="mat${have && have[k] < n ? ' short' : ''}" style="--c:${MATERIALS[k].color}"><i></i>${n} ${MATERIALS[k].name}</span>`).join('') || '<span class="mat none">Nothing</span>';
const button = (label, what, { off = false, main = false, value = '' } = {}) => `<button class="btn${main ? ' main' : ''}" data-do="${what}" data-v="${esc(value)}"${off ? ' disabled' : ''}>${label}</button>`;
const meter = (part, cls) => `<div class="meter ${cls}"><i style="transform:scaleX(${Math.max(0, Math.min(1, part))})"></i></div>`;
const frame = (title, sub, body, wide = false) => `<section class="sheet${wide ? ' wide' : ''}"><header><div><h2>${title}</h2><p>${sub}</p></div>${locked ? '' : '<button class="x" data-do="close" aria-label="Close">&times;</button>'}</header><div class="scroll">${body}</div></section>`;
const purse = () => `<div class="purse">${Object.keys(MATERIALS).map((k) => `<span class="mat" style="--c:${MATERIALS[k].color}"><i></i>${save.bag[k]} ${MATERIALS[k].name}</span>`).join('')}</div>`;

function stationBlock(id) {
  const n = save.base[id], s = STATIONS[id];
  if (n >= MAX_STATION) return `<div class="row"><div><h3>${s.name}, level ${n}</h3><p>${s.blurb(n)}. Fully built.</p></div></div>`;
  const cost = stationCost(n);
  return `<div class="row"><div><h3>${s.name}, level ${n}</h3><p>${s.blurb(n)}</p><p class="next">Level ${n + 1}: ${s.next(n + 1)}</p><div class="cost">${mats(cost, save.bag)}</div></div>${button('Build', 'build', { off: !canPay(cost), value: id })}</div>`;
}
const itemLine = (it) => Object.entries(it.stats).map(([k, v]) => STAT_TEXT[k](v)).join(', ');
const itemCard = (it, what, on = false) => `<button class="item${on ? ' on' : ''}" data-do="${what}" data-v="${it.id}" style="--c:${RARITY[it.rarity].color}"><b>${esc(it.name)}</b><span>${RARITY[it.rarity].name} ${SLOT_NAMES[it.slot].toLowerCase()}</span></button>`;
const itemFull = (it) => `<h3 style="color:${RARITY[it.rarity].color}">${esc(it.name)}</h3><p>${RARITY[it.rarity].name} ${SLOT_NAMES[it.slot].toLowerCase()}, found at depth ${it.depth}</p><p>${itemLine(it)}</p>${it.ability ? `<p class="power"><b>${ABILITIES[it.ability].name}.</b> ${ABILITIES[it.ability].text}</p>` : ''}`;

const VIEWS = {
  descend() {
    const h = heroSave(), d = Math.min(args || save.depth, save.best), tired = isTired(save.active);
    const steps = Array.from({ length: MAX_DEPTH }, (_, i) => i + 1).map((n) => `<button class="pip${n === d ? ' on' : ''}" data-do="depth" data-v="${n}"${n > save.best ? ' disabled' : ''} aria-label="Depth ${n}">${n}</button>`).join('');
    return frame('The Crypt', `${heroDef().name}, level ${h.level}`, `
      <h3>Depth</h3><div class="pips">${steps}</div><p>Deeper halls hit harder, and give better loot and more experience. Slay the Colossus to open the next.</p>
      <h3>Fatigue ${h.fatigue}%</h3>${meter(h.fatigue / 100, h.fatigue >= TIRED ? 'tired' : 'calm')}
      <p>${tired ? `${heroDef().name} is too tired to go. Speak to another hero, and this one will rest while they are away.` : `A run is tiring. At ${TIRED}% a hero must rest while someone else goes.`}</p>
      <p>You carry ${flaskCount()} flasks and have room for ${packSize()} finds. Leave by a portal to keep them. Die and they are lost.</p>
      <div class="end">${button('Descend', 'go', { main: true, off: tired, value: d })}</div>`);
  },
  forge() {
    const h = heroSave(), n = h.weapon, cap = weaponCap(), cost = weaponCost(n), done = n >= MAX_WEAPON;
    return frame('The Forge', `${heroDef().name}'s weapon is +${n}`, `${purse()}
      <div class="row"><div><h3>Reforge to +${done ? n : n + 1}</h3><p>${done ? 'It cannot be made any better.' : `Damage goes from +${n * 7}% to +${(n + 1) * 7}%`}</p>${done ? '' : n >= cap ? '<p class="next">Raise the forge first</p>' : `<div class="cost">${mats(cost, save.bag)}</div>`}</div>${done ? '' : button('Reforge', 'reforge', { off: n >= cap || !canPay(cost), main: true })}</div>${stationBlock('forge')}`);
  },
  vault() {
    const h = heroSave(), gear = h.gear, it = save.stash.find((k) => k.id === picked) || Object.values(gear).find((k) => k && k.id === picked), worn = it && gear[it.slot] && gear[it.slot].id === it.id, now = it && gear[it.slot];
    return frame('The Vault', `${heroDef().name}. ${save.stash.length} of ${stashSize()} stored`, `${purse()}
      <div class="split"><div><h3>Wearing</h3><div class="items">${Object.keys(SLOT_NAMES).map((s) => (gear[s] ? itemCard(gear[s], 'pick', picked === gear[s].id) : `<div class="item empty"><span>No ${SLOT_NAMES[s].toLowerCase()}</span></div>`)).join('')}</div>
      <h3>Stored</h3><div class="items">${[...save.stash].sort((a, b) => b.rarity - a.rarity).map((k) => itemCard(k, 'pick', picked === k.id)).join('') || '<p>Empty. Bring finds back from the crypt.</p>'}</div></div>
      <aside>${it ? `${itemFull(it)}${!worn && now ? `<p class="next">Now wearing ${esc(now.name)}: ${itemLine(now)}</p>` : ''}<div class="end">${worn ? button('Take off', 'unequip', { value: it.slot, off: save.stash.length >= stashSize() }) : button('Wear', 'equip', { main: true, value: it.id })}${worn ? '' : button('Melt down', 'salvage', { value: it.id })}</div>${worn ? '' : `<div class="cost">Melts into ${mats(RARITY[it.rarity].salvage)}</div>`}` : '<p>Pick a piece to see what it does.</p>'}</aside></div>${stationBlock('vault')}`, true);
  },
  shrine() {
    const h = heroSave(), s = heroStats(heroDef());
    const skills = { might: ['Might', '+4% damage'], vigor: ['Vigor', '+5% health'], cunning: ['Cunning', '+1.5% critical chance, +4% critical damage'], haste: ['Haste', '+1.5% movement'] };
    return frame('The Soul Shrine', `${heroDef().name}, level ${h.level}${h.level < MAX_LEVEL ? `. ${h.xp} of ${xpNeeded(h.level)} to the next` : ''}`, `${meter(h.level < MAX_LEVEL ? h.xp / xpNeeded(h.level) : 1, 'xp')}
      <p class="stats">${s.health} health, +${Math.round(s.damage * 100 - 100)}% damage, ${Math.round(s.crit * 100)}% critical chance, ${Math.round(s.armor * 100)}% less damage taken</p>
      <h3>${h.points ? `${h.points} skill point${h.points > 1 ? 's' : ''} to spend` : 'No skill points. Each level gives one'}</h3>
      <div class="skills">${Object.entries(skills).map(([k, [n, t]]) => `<button class="skill" data-do="skill" data-v="${k}"${h.points ? '' : ' disabled'}><b>${n} ${h.skills[k]}</b><span>${t}</span></button>`).join('')}</div>${purse()}${stationBlock('shrine')}`);
  },
  hearth() {
    return frame('The Hearth', 'Whoever stays behind rests here', `${HEROES.map((d) => { const h = heroSave(d.id); return `<div class="row"><div><h3>${d.name}, level ${h.level}</h3>${meter(h.fatigue / 100, h.fatigue >= TIRED ? 'tired' : 'calm')}<p>${h.fatigue}% fatigue. ${h.fatigue >= TIRED ? 'Must rest' : h.fatigue > 0 ? 'Ready' : 'Fully rested'}</p></div>${d.id === save.active ? '<span class="tag">With you</span>' : button('Switch', 'switch', { value: d.id })}</div>`; }).join('')}${purse()}${stationBlock('hearth')}`);
  },
  blessing() {
    return frame('The dead offer a gift', 'Choose one. It lasts until you leave the crypt', `<div class="gifts">${args.map((b) => `<button class="gift" data-do="bless" data-v="${b.id}"><b>${b.name}</b><span>${b.text}</span></button>`).join('')}</div>`);
  },
  result() {
    const r = args, h = heroSave(r.hero);
    return frame(r.title, r.sub, `<div class="split even"><div><h3>${r.died ? 'Lost in the crypt' : 'Brought home'}</h3><div class="cost">${mats(r.bag)}</div><div class="items">${r.items.map((it) => `<div class="item" style="--c:${RARITY[it.rarity].color}"><b>${esc(it.name)}</b><span>${itemLine(it)}</span></div>`).join('')}</div>${r.melted ? `<p>The vault was full, so ${r.melted} ${r.melted > 1 ? 'finds were' : 'find was'} melted down.</p>` : ''}</div>
      <div><h3>${heroDef(r.hero).name}, level ${h.level}</h3>${meter(h.level < MAX_LEVEL ? h.xp / xpNeeded(h.level) : 1, 'xp')}<p>+${r.xp} experience${r.levels ? `. <b class="up">Level up! ${r.levels} skill point${r.levels > 1 ? 's' : ''} to spend</b>` : ''}</p><p>${r.slain} slain in ${r.time}</p>
      <p>Fatigue is now ${h.fatigue}%${isTired(r.hero) ? '. Too tired to go again until rested' : ''}</p>${r.unlocked ? `<p><b class="up">Depth ${r.unlocked} is open</b></p>` : ''}</div></div><div class="end">${button('Back to the refuge', 'done', { main: true })}</div>`, true);
  },
  pause() {
    return frame('Paused', 'The crypt waits', `<p>Leaving now abandons everything in your pack.</p><div class="end">${button('Keep fighting', 'close', { main: true })}${button('Abandon the run', 'abandon')}</div>`);
  },
};

const ACTS = {
  close: () => closePanel(), depth: (v) => { args = Number(v); save.depth = args; writeSave(); draw(); },
  go: (v) => { closePanel(); hooks.descend(Number(v)); }, done: () => { closePanel(); hooks.done(); }, abandon: () => { closePanel(); hooks.abandon(); },
  build(id) { if (!pay(stationCost(save.base[id]))) return; save.base[id]++; writeSave(); playSound('build'); hooks.built(id); draw(); },
  reforge() { const h = heroSave(); if (h.weapon >= weaponCap() || !pay(weaponCost(h.weapon))) return; h.weapon++; writeSave(); playSound('anvil'); hooks.gear(); draw(); },
  pick: (v) => { picked = v; draw(); },
  equip(id) { const h = heroSave(), i = save.stash.findIndex((k) => k.id === id); if (i < 0) return; const [it] = save.stash.splice(i, 1), old = h.gear[it.slot]; if (old) save.stash.push(old); h.gear[it.slot] = it; writeSave(); playSound('take'); hooks.gear(); draw(); },
  unequip(slot) { const h = heroSave(); if (!h.gear[slot] || save.stash.length >= stashSize()) return; save.stash.push(h.gear[slot]); h.gear[slot] = null; writeSave(); playSound('take'); hooks.gear(); draw(); },
  salvage(id) { const i = save.stash.findIndex((k) => k.id === id); if (i < 0) return; const [it] = save.stash.splice(i, 1); for (const [k, n] of Object.entries(RARITY[it.rarity].salvage)) save.bag[k] += n; picked = null; writeSave(); playSound('anvil'); draw(); },
  skill(k) { const h = heroSave(); if (!h.points) return; h.points--; h.skills[k]++; writeSave(); playSound('level'); hooks.gear(); draw(); },
  switch: (id) => { closePanel(); hooks.switch(id); }, bless: (id) => { const b = args.find((k) => k.id === id); closePanel(); hooks.bless(b); },
};
function act(b) { if (performance.now() < armed) return; const what = b.dataset.do; if (!/build|reforge|equip|salvage|skill|bless/.test(what)) playSound('click'); ACTS[what](b.dataset.v); }

function draw() {
  const at = $('.scroll'), y = at ? at.scrollTop : 0, was = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset : null, mark = was && [was.do, was.v];
  root.innerHTML = VIEWS[current](); if ($('.scroll')) $('.scroll').scrollTop = y;
  if (controls.mode === 'touch') return;
  const all = choices(), same = mark && all.find((b) => b.dataset.do === mark[0] && b.dataset.v === mark[1]);
  const first = same || root.querySelector('.main:not(:disabled)') || all.find((b) => !b.classList.contains('x')) || all[0]; if (first) first.focus({ preventScroll: true });
}
const choices = () => [...root.querySelectorAll('button:not(:disabled)')];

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
