import { save, writeSave } from './save.js';
import { controls } from './controls.js';

// Short pieces of advice, each shown once ever, the first time it matters.
const el = document.getElementById('tip'), KEY = { flask: ['Q', 'the red flask', 'a stick click'], spells: ['1, 2 and 3', 'the round spell buttons', 'LB with X, Y or B'] };
const press = (id) => KEY[id][controls.mode === 'touch' ? 1 : controls.mode === 'gamepad' ? 2 : 0];
const TIPS = {
  flask: () => `You're hurt. Drink a flask with ${press('flask')}: it heals a third of your health and cures poison. Flasks refill every run.`,
  empty: () => 'That was your last flask. They refill every run, and the Soul Shrine at home gives you more.',
  spells: () => `Cast spells with ${press('spells')}. They use the orange mana bar, which refills by itself and faster when your bolts hit.`,
  mana: () => 'Not enough mana for that yet. Keep throwing bolts: every hit gives some back.',
  bowl: () => 'Take the blue portal home to keep your loot, or light the bowl to wake the boss. Bosses hold powers found nowhere else.',
  close: () => 'Her staff is weak up close. Roll away and burn them from a distance.',
};
let left = 0;
/** Shows a tip if it hasn't been seen before. */
export function tip(id) {
  if (left > 0 || save.tips[id]) return; save.tips[id] = 1; writeSave();
  el.textContent = TIPS[id](); el.classList.add('on'); left = 8;
}
export function hushTip() { left = 0; el.classList.remove('on'); }
export function updateTips(dt) { if (left > 0 && (left -= dt) <= 0) el.classList.remove('on'); }
