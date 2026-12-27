import { TIRED } from './save.js';

// What the heroes at home say when you walk up to them.
const LINES = {
  knight: {
    any: ['Mind the sword. It minds back.', 'My armor has more dents than plans.', 'I held the gate alone once. Dull work.', 'If you find my other gauntlet, keep it.'],
    tired: ['Every bone. Every single bone.', 'Wake me when the stew is done.'], fresh: ['Rested. Point me at something heavy.'], boss: ['We felled him. I still hear the stones.'],
  },
  warden: {
    any: ['Two blades. No conversation.', 'The dead talk more than you do.', 'Biscuit stole my supper. I respect it.', 'I count the exits. There is one.'],
    tired: ['Too tired to be mysterious.', 'Shh. Resting. Menacingly.'], fresh: ['My knives are bored.'], boss: ['Big things fall slowly. I enjoyed it.'],
  },
  huntress: {
    any: ['Keep the fire high. The cold listens.', 'That drake singed my best braid.', 'Aim for the glowing bits.', 'Bring back wood next time. Or gold.'],
    tired: ['Five minutes. Or five years.', 'My arms have resigned.'], fresh: ['The hunt is calling. Loudly.'], boss: ['His skull looks better on our wall.'],
  },
};
let last = '';
export function lineFor(id, hero, save) {
  const l = LINES[id], pool = hero.fatigue >= TIRED ? l.tired : [...l.any, ...(hero.fatigue === 0 && save.runs ? l.fresh : []), ...(save.bossKills ? l.boss : [])], fresh = pool.filter((k) => k !== last);
  last = fresh[Math.floor(Math.random() * fresh.length)]; return last;
}
