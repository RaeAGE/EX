import { save } from './save.js';

// The five stages: who lives there, who rules there, how hard it is and what it can give you.
export const MAX_TIER = 5;
export const NUMERALS = ['', '1', '2', '3', '4', '5'];
/**
 * `base` is how dangerous tier 1 is; each tier adds TIER_STEP. `slot` is the gear it favours, `rich` the material,
 * and `spoils` the powers only its boss holds. Three waves are drawn from `early`, `middle` and `late`, never the
 * same mix twice running. A star marks an elite.
 */
export const STAGES = [
  { boss: 'cavalier', art: 'edge5', base: 1, slot: 'weapon', rich: 'iron', spoils: ['oath'], lore: 'Raiders, their dogs, and the birds that follow them.',
    early: [['hollow', 'hollow', 'crow'], ['hollow', 'hound', 'hollow'], ['crow', 'crow', 'hollow']],
    middle: [['archer', 'hollow', 'hollow', 'hound'], ['hound', 'hound', 'hound', 'crow'], ['crow', 'archer', 'crow', 'hollow'], ['digger', 'hollow', 'hollow']],
    late: [['digger', 'archer', 'crow', 'hollow'], ['hollow*', 'hound', 'hound', 'archer'], ['crow', 'crow', 'crow', 'digger']] },
  { boss: 'weaver', art: 'skull', base: 2, slot: 'relic', rich: 'stone', spoils: ['thread'], lore: 'Those who bury the dead, and what nests in them.',
    early: [['digger', 'hollow', 'hollow'], ['widow', 'widow', 'hollow'], ['digger', 'archer', 'hollow']],
    middle: [['widow', 'widow', 'digger', 'archer'], ['serpent', 'hollow', 'hollow', 'widow'], ['guard', 'archer', 'archer', 'digger']],
    late: [['serpent', 'digger', 'digger', 'widow'], ['digger*', 'widow', 'widow', 'archer'], ['serpent', 'serpent', 'hollow', 'archer'], ['necro', 'digger', 'digger', 'hollow']] },
  { boss: 'abbot', art: 'cup', base: 3.1, slot: 'armor', rich: 'stone', spoils: ['tide'], lore: 'A drowned flock. Mind the water: it moves.',
    early: [['maw', 'hollow', 'hollow'], ['maw', 'maw', 'archer'], ['hollow', 'bomber', 'bomber', 'maw']],
    middle: [['guard', 'maw', 'maw', 'archer'], ['necro', 'hollow', 'hollow', 'maw'], ['bomber', 'bomber', 'maw', 'archer', 'hollow']],
    late: [['necro', 'guard', 'maw', 'maw'], ['maw*', 'maw', 'maw', 'archer', 'archer'], ['guard', 'guard', 'necro', 'maw']] },
  { boss: 'ashmother', art: 'ember', base: 4.3, slot: 'relic', rich: 'ember', spoils: ['ashen'], lore: 'Everything here is already on fire, and in a hurry.',
    early: [['wretch', 'wretch', 'wretch'], ['wretch', 'hound', 'hound', 'archer'], ['crow', 'crow', 'wretch', 'wretch']],
    middle: [['wretch', 'wretch', 'bomber', 'bomber', 'archer'], ['guard', 'wretch', 'wretch', 'crow', 'crow'], ['hound', 'hound', 'hound', 'necro']],
    late: [['drake', 'wretch', 'wretch'], ['guard*', 'necro', 'wretch', 'wretch'], ['drake', 'hound', 'hound', 'archer']] },
  { boss: 'colossus', art: 'crown', base: 7, slot: '', rich: 'ember', spoils: ['quake', 'phoenix'], lore: 'His chosen guard, and then him.', last: true,
    early: [['hollow*', 'hollow*', 'archer', 'crow'], ['digger*', 'widow', 'widow', 'wretch'], ['hound*', 'hound', 'hound', 'digger']],
    middle: [['guard*', 'archer*', 'wretch', 'wretch'], ['serpent*', 'widow*', 'digger', 'digger'], ['necro', 'guard', 'hollow*', 'hollow*']],
    late: [['drake', 'guard', 'archer*'], ['drake', 'necro', 'digger*'], ['guard*', 'guard', 'serpent', 'crow*', 'crow']] },
];
const TIER_STEP = 1.4;
/** One number for how hard a visit is. Monsters, loot and experience all scale from it. */
export const danger = (stage, tier) => Math.round((STAGES[stage].base + (tier - 1) * TIER_STEP) * 10) / 10;
/** The combat rank a hero should have. Only the Colossus enforces it. */
export const rankNeeded = (stage, tier) => Math.round((10 + (danger(stage, tier) - 1) * 17.5 + (STAGES[stage].last ? 20 : 0)) / 5) * 5;
export const isOpen = (stage) => stage === 0 || save.stages[stage - 1] > 0;
/** The hardest tier of a stage that can be tried: one past the best that has been beaten. */
export const topTier = (stage) => (isOpen(stage) ? Math.min(MAX_TIER, save.stages[stage] + 1) : 0);

/** What is different about a stage today. It changes after every run, and the map shows it before you go. */
export const OMENS = {
  none: { name: 'A quiet night', text: 'Nothing out of the ordinary.' },
  swarm: { name: 'Swarm', text: 'Far more of them, each one frailer.', health: 0.72, extra: 3, trait: 0, xp: 1.05 },
  blood: { name: 'Blood moon', text: 'Elites walk among them. Better finds.', trait: 0.3, luck: 1.2 },
  frenzy: { name: 'Frenzy', text: 'They move and strike faster. Twice the materials.', haste: 1.18, bag: 2 },
  giants: { name: 'Giants', text: 'Fewer, but huge and hard to kill. More experience.', health: 1.75, size: 1.22, power: 1.15, extra: -1, xp: 1.7 },
};
const roll = (n) => { const x = Math.sin(n * 91.7 + 13.1) * 43758.5453; return x - Math.floor(x); };
export function omenOf(stage) {
  if (!save.runs || !save.stages.some((n) => n)) return 'none'; // the first visits teach the plain rules
  const list = ['none', 'swarm', 'blood', 'frenzy', 'giants']; return list[Math.floor(roll(save.runs * 5 + stage) * list.length)];
}

const lastPick = {};
/** Draws the three waves of a visit, avoiding whatever was drawn last time. */
export function drawWaves(stage) {
  return ['early', 'middle', 'late'].map((part) => {
    const list = STAGES[stage][part], key = `${stage}${part}`; let i = Math.floor(Math.random() * list.length);
    if (i === lastPick[key]) i = (i + 1) % list.length; lastPick[key] = i; return list[i];
  });
}
/** Every kind of monster that can turn up in a stage. */
export const whoLives = (stage) => [...new Set(['early', 'middle', 'late'].flatMap((p) => STAGES[stage][p].flat()).map((n) => n.replace('*', '')))];
