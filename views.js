import { save, heroSave, xpNeeded, isTired, canPay, MATERIALS, STATIONS, MAX_STATION, MAX_WEAPON, MAX_LEVEL, MAX_DEPTH, TIRED, stationCost, weaponCost, weaponCap, stashSize, packSize, flaskCount } from './save.js';
import { RARITY, ABILITIES, SLOT_NAMES, heroStats } from './items.js';
import { HEROES } from './heroes.js';
import { AREAS } from './crypt.js';
import { VOLUMES, volumeOf } from './audio.js';
import { icon, itemIcon, slotIcon, SKILL_ICONS } from './icons.js';

// What each menu looks like. Every station is its own object: a scorched plate, a chest, a carved
// stone, a journal, a map. Behaviour lives in panels.js.
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const heroDef = (id = save.active) => HEROES.find((h) => h.id === id);
export const portrait = (id, cls = '') => `<span class="portrait ${cls}" style="background-image:url(assets/portrait_${id}.webp)"></span>`;
const button = (label, what, { off = false, main = false, value = '', art = '' } = {}) => `<button class="btn${main ? ' main' : ''}" data-do="${what}" data-v="${esc(value)}"${off ? ' disabled' : ''}>${art ? icon(art) : ''}<span>${label}</span></button>`;
const mats = (bag, have = null) => Object.entries(bag).filter(([, n]) => n > 0).map(([k, n]) => `<span class="mat${have && have[k] < n ? ' short' : ''}" title="${MATERIALS[k].name}">${icon(k)}<b data-n="${n}">${n}</b></span>`).join('');
const purse = () => `<div class="purse">${Object.keys(MATERIALS).map((k) => `<span class="mat" title="${MATERIALS[k].name}">${icon(k)}<b>${save.bag[k]}</b></span>`).join('')}</div>`;
const sheet = (skin, title, sub, body, { wide = false, shut = true, foot = '' } = {}) => `<section class="sheet ${skin}${wide ? ' wide' : ''}"><header><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</header>${shut ? '<button class="x" data-do="close" aria-label="Close"></button>' : ''}<div class="scroll">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</section>`;
const pips = (n, max, cls) => `<span class="pips ${cls}">${Array.from({ length: max }, (_, i) => `<i${i < n ? ' class="lit"' : ''}></i>`).join('')}</span>`;
/** Energy left, shown as a candle burning down. */
const candle = (fatigue) => { const left = 100 - fatigue; return `<span class="candle${fatigue >= TIRED ? ' out' : ''}" title="${left}% energy"><i style="height:${12 + left * 0.88}%"></i></span>`; };

const dials = () => `<div class="dials">${VOLUMES.map(([k, name]) => `<button class="dial" data-do="vol" data-v="${k}" style="--n:${volumeOf(k)}"><span>${name}</span><span class="track"><i></i></span><b>${volumeOf(k) || 'Off'}</b></button>`).join('')}</div>`;
/** What the pad's buttons do here; only shown while a gamepad is in use. */
const padHints = (list) => `<p class="hints">${list.map(([k, t]) => `<kbd>${k}</kbd>${t}`).join('')}</p>`;

function station(id) {
  const n = save.base[id], s = STATIONS[id];
  if (n >= MAX_STATION) return `<div class="works"><div><h3>${s.name.replace('The ', '')} ${pips(n, MAX_STATION, 'gold')}</h3><p>${s.blurb(n)}. Fully built.</p></div></div>`;
  const cost = stationCost(n);
  return `<div class="works"><div><h3>${s.name.replace('The ', '')} ${pips(n, MAX_STATION, 'gold')}</h3><p>${s.blurb(n)}</p><p class="next">Next: ${s.next(n + 1)}</p></div><div class="pay"><div class="cost">${mats(cost, save.bag)}</div>${button('Build', 'build', { off: !canPay(cost), value: id, art: 'hammer' })}</div></div>`;
}

const tile = (it, on = false, i = 0) => `<button class="tile r${it.rarity}${on ? ' on' : ''}" data-do="pick" data-v="${it.id}" aria-label="${esc(it.name)}" style="--i:${i}">${itemIcon(it)}${it.ability ? '<u></u>' : ''}</button>`;
const STAT_NAMES = { damage: ['Damage', '%'], health: ['Health', ''], armor: ['Armor', '%'], crit: ['Critical chance', '%'], speed: ['Speed', '%'], critDamage: ['Critical damage', '%'] };
/** An item's full card. `against` is what it would replace. */
export function itemCard(it, against = null) {
  const keys = [...new Set([...Object.keys(it.stats), ...(against ? Object.keys(against.stats) : [])])];
  const rows = keys.map((k) => { const v = it.stats[k] || 0, d = against ? v - (against.stats[k] || 0) : 0; return `<li><span>${STAT_NAMES[k][0]}</span><b>${v ? `+${v}${STAT_NAMES[k][1]}` : '0'}</b>${against ? `<em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '▲' : d < 0 ? '▼' : ''}${d ? Math.abs(d) : ''}</em>` : ''}</li>`; }).join('');
  return `<div class="card r${it.rarity}"><div class="art">${itemIcon(it)}</div><h3>${esc(it.name)}</h3><p class="kind">${RARITY[it.rarity].name} ${SLOT_NAMES[it.slot].toLowerCase()}</p><ul>${rows}</ul>${it.ability ? `<p class="power"><b>${ABILITIES[it.ability].name}</b>${ABILITIES[it.ability].text}</p>` : ''}</div>`;
}

export const VIEWS = {
  descend(args) {
    const h = heroSave(), d = Math.min(args || save.depth, save.best), tired = isTired(save.active), spots = [[8, 78], [27, 46], [47, 68], [66, 34], [86, 46]], art = ['relic2', 'skull', 'cup', 'ember', 'crown'];
    const path = spots.map(([x, y], i) => (i ? `S ${x - 8} ${y + (i % 2 ? 14 : -14)} ${x} ${y}` : `M ${x} ${y}`)).join(' ');
    return sheet('map', 'The Crypt', '', `<div class="chart"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${path}"/></svg>${AREAS.map((a, i) => `<span class="stop${i === 4 ? ' boss' : ''}" style="left:${spots[i][0]}%;top:${spots[i][1]}%">${icon(art[i])}<em>${a.name.replace('The ', '')}</em></span>`).join('')}</div>
      <div class="depths"><span>Depth</span>${Array.from({ length: MAX_DEPTH }, (_, i) => i + 1).map((n) => `<button class="step${n === d ? ' on' : ''}" data-do="depth" data-v="${n}"${n > save.best ? ' disabled' : ''} aria-label="Depth ${n}">${n > save.best ? '' : n}</button>`).join('')}</div>
      <div class="ready">${portrait(save.active)}${candle(h.fatigue)}<p><b>${heroDef().name}</b>${tired ? 'Too tired to go. Wake someone else at the hearth.' : `${100 - h.fatigue}% energy. Room for ${packSize()} finds.`}</p><span class="flaskrow">${icon('flask').repeat(flaskCount())}</span></div>`,
    { foot: `<p>Leave by a portal to keep your loot. Die and the crypt keeps it.</p>${button('Descend', 'go', { main: true, off: tired, value: d, art: 'skull' })}` });
  },
  forge() {
    const h = heroSave(), n = h.weapon, cap = weaponCap(), cost = weaponCost(n), done = n >= MAX_WEAPON, worn = h.gear.weapon;
    return sheet('iron', 'The Forge', `${heroDef().name}'s weapon`, `${purse()}<div class="anvil"><div class="blank r${worn ? worn.rarity : 0}">${worn ? itemIcon(worn) : slotIcon('weapon')}<strong id="plus">+${n}</strong></div>
      <div><div class="sockets">${Array.from({ length: MAX_WEAPON }, (_, i) => `<i class="${i < n ? 'lit' : i < cap ? '' : 'locked'}"></i>`).join('')}</div><p class="jump"><span>+${n * 7}%</span>${done ? '<b>Perfect</b>' : `<i>▶</i><b>+${(n + 1) * 7}%</b>`} damage</p>
      ${done ? '' : n >= cap ? '<p class="next">The forge burns too low. Build it up to go further.</p>' : `<div class="cost">${mats(cost, save.bag)}</div>`}${done ? '' : button('Strike', 'reforge', { off: n >= cap || !canPay(cost), main: true, art: 'hammer' })}</div></div>${station('forge')}`);
  },
  vault(args, picked) {
    const h = heroSave(), { gear } = h, all = [...save.stash].sort((a, b) => b.rarity - a.rarity), it = save.stash.find((k) => k.id === picked) || Object.values(gear).find((k) => k && k.id === picked), worn = it && gear[it.slot] && gear[it.slot].id === it.id, now = it && gear[it.slot], room = stashSize();
    return sheet('wood', 'The Vault', `${save.stash.length} of ${room} stored`, `${purse()}<div class="split"><div><div class="doll">${Object.keys(SLOT_NAMES).map((s) => `<div><span>${SLOT_NAMES[s]}</span>${gear[s] ? tile(gear[s], picked === gear[s].id) : `<div class="tile bare">${slotIcon(s)}</div>`}</div>`).join('')}</div>
      <div class="chest">${all.map((k, i) => tile(k, picked === k.id, i)).join('')}${'<div class="tile bare"></div>'.repeat(Math.max(0, Math.min(room, Math.max(12, Math.ceil(all.length / 6) * 6)) - all.length))}</div></div>
      <aside>${it ? `${itemCard(it, worn ? null : now)}<div class="acts">${worn ? button('Take off', 'unequip', { value: it.slot, off: save.stash.length >= room }) : button('Wear', 'equip', { main: true, value: it.id })}${worn ? '' : `<button class="btn melt" data-do="salvage" data-v="${it.id}"><span>Melt</span>${mats(RARITY[it.rarity].salvage)}</button>`}</div>` : `<div class="card hint">${icon('crown')}<p>${all.length ? 'Pick a piece to look it over.' : 'Empty. Bring something back from the crypt.'}</p></div>`}</aside></div>${station('vault')}`, { wide: true, foot: it ? padHints([['A', worn ? 'Take off' : 'Wear'], ...(worn ? [] : [['X', 'Melt']]), ['B', 'Close']]) : '' });
  },
  shrine() {
    const h = heroSave(), s = heroStats(heroDef()), full = h.level >= MAX_LEVEL, part = full ? 1 : h.xp / xpNeeded(h.level);
    const skills = { might: ['Might', '+4% damage'], vigor: ['Vigor', '+5% health'], cunning: ['Cunning', '+1.5% critical chance'], haste: ['Haste', '+1.5% speed'] };
    return sheet('stone', 'The Soul Shrine', heroDef().name, `<div class="soul"><div class="medal" style="--p:${part * 360}deg"><b>${h.level}</b><span>level</span></div><div><p class="xpnote">${full ? 'As strong as the shrine can make you' : `${h.xp} of ${xpNeeded(h.level)} experience`}</p>
      <ul class="sums"><li>${icon('heart')}<b>${s.health}</b> health</li><li>${icon('fury')}<b>+${Math.round(s.damage * 100 - 100)}%</b> damage</li><li>${icon('relic1')}<b>${Math.round(s.crit * 100)}%</b> critical</li><li>${icon('shield')}<b>${Math.round(s.armor * 100)}%</b> armor</li></ul></div></div>
      <p class="points${h.points ? ' some' : ''}">${h.points ? `${h.points} soul${h.points > 1 ? 's' : ''} to offer` : 'Each level gives a soul to offer'}</p>
      <div class="runes">${Object.entries(skills).map(([k, [n, t]]) => `<button class="rune" data-do="skill" data-v="${k}"${h.points ? '' : ' disabled'}>${icon(SKILL_ICONS[k])}<b>${n}</b><span>${t}</span><strong>${h.skills[k]}</strong></button>`).join('')}</div>${purse()}${station('shrine')}`);
  },
  hearth() {
    return sheet('leather', 'The Hearth', 'Who goes next, and who rests', `<div class="bunks">${HEROES.map((d) => { const h = heroSave(d.id), on = d.id === save.active, tired = h.fatigue >= TIRED; return `<div class="bunk${on ? ' on' : ''}${tired ? ' tired' : ''}">${portrait(d.id)}<b>${d.name.replace('The ', '')}</b><span>Level ${h.level}</span>${candle(h.fatigue)}<em>${tired ? 'Asleep on their feet' : h.fatigue ? `${100 - h.fatigue}% energy` : 'Fully rested'}</em>${on ? '<span class="tag">With you</span>' : button('Play', 'switch', { value: d.id })}</div>`; }).join('')}</div>${purse()}${station('hearth')}`);
  },
  blessing(args) {
    return `<div class="offer"><h2>The dead offer a gift</h2><p>Take one. It lasts until you leave the crypt.</p><div class="gifts">${args.map((b, i) => `<button class="gift" data-do="bless" data-v="${b.id}" style="--i:${i}"><span class="back">${icon('skull')}</span><span class="face">${icon(b.art, 'big')}<b>${b.name}</b><span>${b.text}</span></span></button>`).join('')}</div></div>`;
  },
  result(r) {
    const skin = r.died ? 'iron lost' : r.won ? 'stone won' : 'wood';
    return sheet(skin, r.title, r.sub, `<div class="split even"><div><h3>${r.died ? 'Lost to the crypt' : 'The haul'}</h3><div class="haul">${Object.entries(r.bag).filter(([, n]) => n).map(([k, n]) => `<span class="mat" data-step>${icon(k)}<b data-count="${n}">0</b></span>`).join('') || '<p>Nothing but bruises</p>'}</div>
      <div class="finds">${r.items.map((it) => `<div class="find r${it.rarity}" data-find="${it.rarity}"><span class="tile r${it.rarity}">${itemIcon(it)}</span><b>${esc(it.name)}</b></div>`).join('')}</div>${r.melted ? `<p>No room in the vault, so ${r.melted} ${r.melted > 1 ? 'were' : 'was'} melted down.</p>` : ''}</div>
      <div class="who">${portrait(r.hero, 'large')}<h3>${heroDef(r.hero).name}</h3><p class="lv">Level <b id="lv">${r.levelFrom}</b></p><div class="xpbar"><i id="xp" style="transform:scaleX(${r.xpFrom})"></i></div><p>+<b data-count="${r.xp}">0</b> experience</p><p class="tally">${icon('skull')}${r.slain} slain in ${r.time}</p>${candle(heroSave(r.hero).fatigue)}<p>${isTired(r.hero) ? 'Worn out. Let someone else go next.' : `${100 - heroSave(r.hero).fatigue}% energy left`}</p></div></div>
      ${r.unlocked || r.trophies.length ? `<div class="news">${r.unlocked ? `<p data-news>${icon('crown')}Depth ${r.unlocked} is open</p>` : ''}${r.trophies.map((t) => `<p data-news>${icon('skull')}New trophy on the wall: ${t}</p>`).join('')}</div>` : ''}`, { wide: true, shut: false, foot: button('Come home', 'done', { main: true }) });
  },
  settings() { return sheet('iron small', 'Sound', '', dials(), { foot: button('Done', 'close', { main: true }) }); },
  pause() {
    return sheet('iron small', 'Paused', '', '<p>The crypt holds its breath. Walk away now and everything in your pack stays behind.</p>' + dials(), { foot: `${button('Abandon', 'abandon')}${button('Fight on', 'close', { main: true })}` });
  },
};
