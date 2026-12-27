import { might, vitals, healHero } from './combat.js';

// Gifts offered after an area is cleared. They last until the run ends.
export const BLESSINGS = [
  { id: 'fury', art: 'fury', name: 'Fury of the Buried', text: '+12% damage', take: () => { might.damage *= 1.12; } },
  { id: 'eye', art: 'relic1', name: 'The Unclosed Eye', text: '+7% critical chance', take: () => { might.crit += 0.07; } },
  { id: 'hammer', art: 'hammer', name: 'Executioner\'s Patience', text: '+35% critical damage', take: () => { might.critDamage += 0.35; } },
  { id: 'marrow', art: 'relic0', name: 'Second Marrow', text: '+18% health, and heal that much', take: () => { const n = vitals.max * 0.18; vitals.max = Math.round(vitals.max + n); healHero(n); } },
  { id: 'shroud', art: 'shield', name: 'Shroud of Iron', text: 'Take 9% less damage', take: () => { might.armor = 1 - (1 - might.armor) * 0.91; } },
  { id: 'wind', art: 'wing', name: 'Grave Wind', text: '+9% movement', take: () => { might.speed *= 1.09; } },
  { id: 'thirst', art: 'drop', name: 'Thirst', text: 'Heal for 2% of damage dealt', take: () => { might.leech += 0.02; } },
  { id: 'cup', art: 'cup', name: 'The Deep Cup', text: 'One more flask', take: (run) => { run.flasks++; } },
];
export function threeBlessings(taken) {
  const left = BLESSINGS.filter((b) => !taken.includes(b.id)), out = [];
  while (out.length < 3 && left.length) out.push(left.splice(Math.floor(Math.random() * left.length), 1)[0]);
  return out;
}
