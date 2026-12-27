import { save, heroSave } from './save.js';
import { STAGES } from './stages.js';

// Gear: what it is, how rare it is, and what it does. Abilities themselves run in abilities.js.
export const RARITY = [
  { name: 'Common', color: '#dfe6ee', hex: 0xc9d6e6, scale: 1, salvage: { iron: 2 } },
  { name: 'Rare', color: '#6aa8ff', hex: 0x3f8cff, scale: 1.6, salvage: { iron: 5, ember: 0 } },
  { name: 'Epic', color: '#c07bff', hex: 0xa44dff, scale: 2.3, salvage: { iron: 8, ember: 2 } },
  { name: 'Legendary', color: '#ffb84a', hex: 0xffa21f, scale: 3.1, salvage: { iron: 12, ember: 5 } },
];

/** Special powers. Epic and Legendary gear always carries one. */
export const ABILITIES = {
  storm: { slot: 'weapon', name: 'Stormcall', text: 'Every 7th hit throws chain lightning between foes.', trail: ['#ffffff', '#8fc4ff', '#4a4dff'] },
  frost: { slot: 'weapon', name: 'Grave Frost', text: 'Hits chill. The 4th freezes a foe solid, and the next blow shatters it.', trail: ['#f4feff', '#7fe6ff', '#1a7fc0'] },
  wildfire: { slot: 'weapon', name: 'Wildfire', text: 'Heavy blows burst into a pillar of flame.', trail: ['#fff6c0', '#ff9a1f', '#d42a00'] },
  thorns: { slot: 'armor', name: 'Thornward', text: 'Blocking or parrying sends out a ring of force.' },
  gravestep: { slot: 'armor', name: 'Gravestep', text: 'Dodging leaves a grave-burst behind you.' },
  bulwark: { slot: 'armor', name: 'Last Bulwark', text: 'Below a third of your health, take 35% less damage.' },
  blades: { slot: 'relic', name: 'Spectral Blades', text: 'Three ghost blades circle you and cut whatever they touch.' },
  souls: { slot: 'relic', name: 'Soulreaper', text: 'The slain release a soul that hunts the nearest foe.' },
  leech: { slot: 'relic', name: 'Blood Pact', text: 'Heal for 4% of the damage you deal.' },
  oath: { slot: 'weapon', name: "Rider's Oath", text: 'Heavy blows send a ghost lancer through everything ahead of you.', boss: true, art: 'edge5', trail: ['#ffffff', '#a8c8ff', '#3a5fd0'] },
  thread: { slot: 'relic', name: "Weaver's Thread", text: 'Every 6th hit binds a foe in bone silk. Bosses are slowed.', boss: true, art: 'relic4' },
  tide: { slot: 'armor', name: 'Drowned Vestment', text: 'When you are hurt, black water bursts out and throws foes back.', boss: true, art: 'armor2' },
  ashen: { slot: 'relic', name: 'Ashen Heart', text: 'The slain burst into fire and burn whoever stands near.', boss: true, art: 'relic5' },
  quake: { slot: 'weapon', name: 'Colossus Quake', art: 'edge4', text: 'Heavy blows send a shockwave through the whole room.', boss: true, trail: ['#f0fff2', '#4dffa0', '#0b7a44'] },
  phoenix: { slot: 'relic', name: 'Undying Heart', art: 'relic2', text: 'Once a run, death erupts in fire and you stand back up.', boss: true },
};

export const NAMES = {
  weapon: ['Notched Edge', 'Gravedigger\'s Edge', 'Warden\'s Temper', 'Cinder Edge', 'Hollow Fang', 'Oathbreaker'],
  armor: ['Burial Mail', 'Tomb Plate', 'Pilgrim\'s Coat', 'Ashwalker Mantle', 'Crypt Hide', 'Mourner\'s Guard'],
  relic: ['Bone Charm', 'Widow\'s Eye', 'Cracked Reliquary', 'Bell of the Dead', 'Ember Rosary', 'Saint\'s Knuckle'],
};
const SLOTS = ['weapon', 'armor', 'relic'];
export const SLOT_NAMES = { weapon: 'Weapon', armor: 'Armor', relic: 'Relic' };
export const STAT_TEXT = { damage: (v) => `+${v}% damage`, health: (v) => `+${v} health`, armor: (v) => `${v}% less damage taken`, crit: (v) => `+${v}% critical chance`, speed: (v) => `+${v}% movement`, critDamage: (v) => `+${v}% critical damage` };
const pickFrom = (list) => list[Math.floor(Math.random() * list.length)];

/** Rolls a rarity. `luck` 0 is a common foe; chests, elites and depth raise it. */
export function rollRarity(luck = 0) {
  const r = Math.random() * 100, legendary = 0.1 + luck * 0.3, epic = 1.2 + luck * 1.6, rare = 15 + luck * 6.5;
  return r < legendary ? 3 : r < legendary + epic ? 2 : r < legendary + epic + rare ? 1 : 0;
}

/** Makes one piece of gear. */
export function forgeItem(depth, rarity, { slot = pickFrom(SLOTS), ability = null, favour = '' } = {}) {
  if (favour && !ability && Math.random() < 0.55) slot = favour; // each stage leans toward one kind of gear
  const k = RARITY[rarity].scale * (1 + (depth - 1) * 0.16), roll = (n) => Math.max(1, Math.round(n * k * (0.85 + Math.random() * 0.3))), stats = {};
  if (slot === 'weapon') { stats.damage = roll(5); if (rarity > 0) stats.crit = Math.min(18, roll(1.8)); }
  else if (slot === 'armor') { stats.health = roll(8); if (rarity > 0) stats.armor = Math.min(22, roll(2.2)); }
  else { stats[pickFrom(['crit', 'speed'])] = Math.min(16, roll(2.4)); if (rarity > 0) stats.critDamage = roll(6); }
  if (rarity > 1 && !ability) ability = pickFrom(Object.keys(ABILITIES).filter((a) => ABILITIES[a].slot === slot && !ABILITIES[a].boss));
  const base = pickFrom(NAMES[slot]);
  return { id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, slot, rarity, depth, stats, ability, name: ability && ABILITIES[ability].boss ? ABILITIES[ability].name : ability ? `${base}: ${ABILITIES[ability].name}` : base };
}

/** Chance that a boss gives up a power only it holds. It climbs with the tier, and every empty-handed win. */
export const spoilOdds = (stage, tier) => Math.min(1, 0.16 + tier * 0.04 + save.luck[stage] * 0.16);
/** A boss always gives something Epic or better, and sometimes its own power. */
export function bossItem(stage, tier, depth) {
  const { spoils, slot } = STAGES[stage], legendary = Math.random() < 0.02 + depth * 0.025;
  if (Math.random() >= spoilOdds(stage, tier)) { save.luck[stage]++; return forgeItem(depth, legendary ? 3 : 2, { favour: slot }); }
  save.luck[stage] = 0; const missing = spoils.filter((a) => !owns(a)), ability = pickFrom(missing.length ? missing : spoils);
  return forgeItem(depth, tier > 2 || STAGES[stage].last ? 3 : 2, { slot: ABILITIES[ability].slot, ability });
}
/** Whether anyone at home already has a power. */
export const owns = (ability) => save.stash.some((k) => k.ability === ability) || Object.values(save.heroes).some((h) => Object.values(h.gear).some((g) => g && g.ability === ability));

/** Adds up level, skills, weapon level and gear into the numbers the fight uses. */
export function heroStats(def, id = save.active) {
  const h = heroSave(id), gear = Object.values(h.gear).filter(Boolean), sum = (s) => gear.reduce((n, g) => n + (g.stats[s] || 0), 0);
  return {
    damage: (1 + (h.level - 1) * 0.025 + h.skills.might * 0.04 + h.weapon * 0.07) * (1 + sum('damage') / 100),
    health: Math.round(def.hp * (1 + (h.level - 1) * 0.025 + h.skills.vigor * 0.05) + sum('health')),
    crit: 0.08 + h.skills.cunning * 0.015 + sum('crit') / 100, critDamage: 1.6 + h.skills.cunning * 0.04 + sum('critDamage') / 100,
    armor: Math.min(0.5, sum('armor') / 100), speed: 1 + Math.min(0.25, h.skills.haste * 0.015 + sum('speed') / 100),
    abilities: new Set(gear.map((g) => g.ability).filter(Boolean)),
  };
}

/** One number for how strong a hero is: how hard they hit times how much they can take, plus a little for powers. */
export function combatRank(def, id = save.active) {
  const s = heroStats(def, id), hit = s.damage * (1 + s.crit * (s.critDamage - 1)) / 1.048, last = s.health / def.hp / (1 - s.armor);
  return Math.max(1, Math.round(Math.sqrt(hit * last) * 100 - 90) + s.abilities.size * 4);
}
export const TITLES = [[0, 'Untested'], [30, 'Blooded'], [60, 'Hardened'], [95, 'Dreaded'], [135, 'Deathless'], [190, 'Legend']];
export const titleOf = (rank) => TITLES.reduce((name, [need, t]) => (rank >= need ? t : name), '');
