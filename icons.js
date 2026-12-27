import { NAMES, ABILITIES } from './items.js';

// Pictures for menus, all cut from one sheet (assets/icons.webp, 8 across).
const ORDER = ['edge0', 'edge1', 'edge2', 'edge3', 'edge4', 'edge5', 'armor0', 'armor1', 'armor2', 'armor3', 'armor4', 'armor5', 'relic0', 'relic1', 'relic2', 'relic3', 'relic4', 'relic5', 'iron', 'stone', 'ember', 'heart', 'flask', 'fury', 'hammer', 'shield', 'wing', 'drop', 'cup', 'crown', 'skull'];
/** An icon as HTML. Its size follows the text around it unless `cls` says otherwise. */
export function icon(name, cls = '') { const i = Math.max(0, ORDER.indexOf(name)); return `<i class="ico ${cls}" style="background-position:${(i % 8) / 7 * 100}% ${Math.floor(i / 8) / 3 * 100}%"></i>`; }
const SHEET = { weapon: 'edge', armor: 'armor', relic: 'relic' };
export const itemIcon = (it, cls) => icon(it.ability && ABILITIES[it.ability].boss ? ABILITIES[it.ability].art : `${SHEET[it.slot]}${Math.max(0, NAMES[it.slot].findIndex((n) => it.name.startsWith(n)))}`, cls);
export const slotIcon = (slot, cls) => icon({ weapon: 'edge2', armor: 'armor1', relic: 'relic3' }[slot], cls);
export const SKILL_ICONS = { might: 'fury', vigor: 'heart', cunning: 'relic1', haste: 'wing' };
