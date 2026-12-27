import { save, heroSave } from './save.js';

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
  quake: { slot: 'weapon', name: 'Colossus Quake', text: 'Heavy blows send a shockwave through the whole room.', boss: true, trail: ['#f0fff2', '#4dffa0', '#0b7a44'] },
  phoenix: { slot: 'relic', name: 'Undying Heart', text: 'Once a run, death erupts in fire and you stand back up.', boss: true },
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
export function forgeItem(depth, rarity, { slot = pickFrom(SLOTS), ability = null } = {}) {
  const k = RARITY[rarity].scale * (1 + (depth - 1) * 0.16), roll = (n) => Math.max(1, Math.round(n * k * (0.85 + Math.random() * 0.3))), stats = {};
  if (slot === 'weapon') { stats.damage = roll(5); if (rarity > 0) stats.crit = Math.min(18, roll(1.8)); }
  else if (slot === 'armor') { stats.health = roll(8); if (rarity > 0) stats.armor = Math.min(22, roll(2.2)); }
  else { stats[pickFrom(['crit', 'speed'])] = Math.min(16, roll(2.4)); if (rarity > 0) stats.critDamage = roll(6); }
  if (rarity > 1 && !ability) ability = pickFrom(Object.keys(ABILITIES).filter((a) => ABILITIES[a].slot === slot && !ABILITIES[a].boss));
  const base = pickFrom(NAMES[slot]);
  return { id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`, slot, rarity, depth, stats, ability, name: ability ? `${base}: ${ABILITIES[ability].name}` : base };
}

/** The Colossus always gives something Epic or better, and sometimes a power only he holds. */
export function bossItem(depth) {
  const rarity = Math.random() < 0.16 + depth * 0.03 ? 3 : 2, unique = Math.random() < 0.34;
  if (!unique) return forgeItem(depth, rarity);
  const ability = pickFrom(['quake', 'phoenix']);
  return forgeItem(depth, 3, { slot: ABILITIES[ability].slot, ability });
}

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
