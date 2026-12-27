import * as THREE from 'three';
import { foes, vitals, healHero } from './combat.js';
import { AREAS, CRYPT_START, areaAt, openAllGates } from './crypt.js';
import { Portal, Chest } from './fixtures.js';
import { interactables, resolveCollisions } from './ground.js';
import { showBanner, setRunHud } from './hud.js';
import { clearMonsters, spawnFoe, setAggression } from './monsters.js';
import { TRAITS, forgetGraves } from './brains.js';
import { clearHazards, flourish } from './hazards.js';
import { onSlain } from './abilities.js';
import { pack, emptyPack, clearLoot, dropFrom, dropGear, dropMaterials, dropLife } from './loot.js';
import { bossItem, forgeItem, rollRarity } from './items.js';
import { flaskCount, flaskHeal, save } from './save.js';
import { setPull } from './world.js';
import { setMood } from './music.js';
import { playSound } from './audio.js';
import { tip } from './tips.js';
import { mana } from './spells.js';

// One trip through the crypt: seal the area, fight its waves, then loot, choose a blessing, leave or go deeper.
// A star marks an elite. A question mark is swapped for something nastier at greater depths.
const FIGHTS = [
  [['hollow', 'hollow', 'hollow'], ['hollow', 'archer', 'hollow', 'hound']],
  [['hound', 'hound', 'archer'], ['guard', 'hollow', 'widow', 'hollow'], ['bomber', 'bomber', 'hollow*', 'archer']],
  [['widow', 'widow', 'archer', 'archer'], ['necro', 'hollow', 'hollow', 'guard'], ['serpent', 'bomber', 'bomber', 'hound']],
  [['bomber', 'bomber', 'bomber', 'archer', 'archer'], ['guard*', 'necro', 'hound', 'hound'], ['drake', 'hollow', 'widow']],
  [['colossus']],
];
export const run = { active: false, depth: 1, area: -1, cleared: 0, fighting: false, flasks: 0, blessings: [], won: false, time: 0 };
const queue = [], spot = new THREE.Vector3(), done = [];
let wave = 0, spawnTimer = 0, gift = 0, portal, chest, chestPrompt, portalPrompt, onEvent;

export function initRun(notify) {
  onEvent = notify;
  portal = new Portal(0, -9999, Math.PI / 4, 0x4fb4ff, 'soul'); chest = new Chest();
  chestPrompt = { x: 0, z: 0, range: 1.9, on: false, label: 'Open the chest', use: openChest };
  portalPrompt = { x: 0, z: 0, range: 2.2, on: false, label: 'Return to the refuge with your loot', use: () => { portalPrompt.on = false; onEvent('extract'); } };
  interactables.push(chestPrompt, portalPrompt);
  for (const f of foes) { f.onDeath = fell; f.onPhase = (m) => { showBanner(m.phase === 1 ? 'The Colossus calls the dead' : 'The Colossus breaks its chains', ''); setMood('boss', m.phase); }; }
}

function reset() {
  clearMonsters(); clearHazards(); clearLoot(); forgetGraves(); emptyPack(); queue.length = 0; done.length = 0; gift = 0;
  portal.hide(); chest.hide(); chestPrompt.on = portalPrompt.on = false; openAllGates(); setPull(1);
}
export function startRun(depth) {
  reset();
  Object.assign(run, { active: true, depth, area: -1, cleared: 0, fighting: false, flasks: flaskCount(), blessings: [], won: false, time: 0 });
  setAggression(depth > 6 ? 4 : depth > 2 ? 3 : 2, 1 + (depth - 1) * 0.32);
  for (const a of AREAS) if (a.gates[1]) a.gates[1].set(true, true);
  setMood('crypt'); hud(); return CRYPT_START;
}
export function endRun() { reset(); run.active = false; setMood('refuge'); setRunHud(null); }
const hud = () => setRunHud(run, AREAS, pack);

/** Drinks a flask. Returns false if there is nothing to drink or no need. */
export function drinkFlask() {
  if (!run.active || run.flasks <= 0 || vitals.dead || vitals.hp >= vitals.max) return false;
  run.flasks--; vitals.poison = 0; healHero(vitals.max * flaskHeal() / 100); flourish(vitals.position.x, vitals.position.z, 1.6, 0xff5a4a); playSound('drink'); hud(); if (!run.flasks) tip('empty'); return true;
}

function begin(i) {
  if (gift > 0) { gift = 0; onEvent('blessing'); } // walked on before choosing
  run.area = i; run.fighting = true; wave = 0;
  for (const g of AREAS[i].gates) if (g) g.set(true);
  if (i === 4) { setPull(1.16); showBanner('The Crypt Colossus', `Depth ${run.depth}`); setMood('boss', 0); } else { showBanner(AREAS[i].name, i ? '' : 'Clear each hall. Take what you can carry.'); setMood('fight', i); }
  sendWave(); hud();
}
function sendWave() {
  const list = FIGHTS[run.area][wave++], traits = Object.keys(TRAITS);
  for (const name of list) {
    const elite = name.endsWith('*') || (run.area < 4 && Math.random() < (run.depth - 1) * 0.045), kind = name.replace('*', '');
    queue.push({ kind, trait: elite && kind !== 'drake' && kind !== 'bomber' ? traits[Math.floor(Math.random() * traits.length)] : null });
  }
  if (run.area < 4) for (let extra = Math.floor((run.depth + run.area) / 3); extra > 0; extra--) queue.push({ kind: ['hollow', 'hound', 'bomber', 'archer', 'widow'][Math.floor(Math.random() * 5)], trait: null });
  spawnTimer = wave === 1 ? 0.7 : 0.9; if (wave > 1) playSound('wave');
}

/** Picks a spot inside the area: close enough to matter, never on top of the hero. */
function place(next) {
  const a = AREAS[run.area], big = next.kind === 'colossus' || next.kind === 'drake';
  let bx = a.x, bz = a.z, best = -1;
  if (next.kind === 'colossus') { bz = a.z - 5; best = 1; } else for (let i = 0; i < 14; i++) {
    const t = Math.random() * 6.28, r = 4 + Math.random() * 3.5; spot.set(vitals.position.x + Math.cos(t) * r, 0, vitals.position.z + Math.sin(t) * r); resolveCollisions(spot, big ? 1 : 0.5);
    if (areaAt(spot.x, spot.z, 0.4) !== run.area) continue;
    const d = Math.hypot(spot.x - vitals.position.x, spot.z - vitals.position.z); if (d > best) { best = d; bx = spot.x; bz = spot.z; } if (d > 4.5) break;
  }
  return !!spawnFoe(next.kind, bx, bz, 1 + (run.depth - 1) * 0.17, { trait: next.trait });
}

function fell(foe) {
  if (!run.active) return;
  const worth = foe.def.xp * (foe.trait ? 2.4 : 1) * (foe.minion ? 0.2 : 1) * (1 + (run.depth - 1) * 0.3);
  pack.xp += worth; if (!foe.minion) { pack.slain++; pack.kills[foe.kind] = (pack.kills[foe.kind] || 0) + 1; }
  onSlain(foe);
  if (foe.def.boss) { // his fall ends everything he raised
    for (const f of foes) if (f !== foe && f.active && f.hp > 0) { f.immune = false; f.hp = 0; f.fuse = 0; f.trait = null; f.die(); f.fuse = 0; }
    queue.length = 0; run.won = true;
  } else dropFrom(foe, run.depth, run.area);
  hud();
}

function cleared() {
  const a = AREAS[run.area]; run.fighting = false; run.cleared++; done.push(run.area);
  for (const g of a.gates) if (g) g.set(false);
  chest.place(a.x + a.chest[0], a.z + a.chest[1]); chestPrompt.x = chest.root.position.x; chestPrompt.z = chest.root.position.z; chestPrompt.on = true;
  if (a.portal) { portal.hide(); const x = a.x + a.portal[0], z = a.z + a.portal[1]; portal.x = x; portal.z = z; portal.mesh.position.x = x + 0.1; portal.mesh.position.z = z + 0.1; Object.assign(portal.fire, { x, z, lx: x + 0.6, lz: z + 0.6 }); portal.show(true); portalPrompt.x = x + 0.5; portalPrompt.z = z + 0.5; portalPrompt.on = true; playSound('portal'); }
  if (run.won) { setPull(1); showBanner('The Colossus has fallen', 'Claim his hoard, then take the portal home'); setMood('victory'); } else { showBanner('Cleared', a.portal ? 'Leave with your loot, or go deeper' : 'The way is open'); setMood('crypt'); }
  hud();
}

function openChest() {
  if (chest.opened) return; chest.open(); chestPrompt.on = false;
  const { x, z } = chest.root.position, i = run.area, d = run.depth;
  if (run.won) { // the boss's hoard: the best there is
    dropGear(x, z, bossItem(d)); dropGear(x, z, forgeItem(d, Math.max(1, rollRarity(3 + d * 0.4))));
    dropMaterials(x, z, { iron: 10 + d * 2, stone: 10 + d * 2, ember: 4 + d, heart: 1 }); dropLife(x, z, 2);
  } else {
    dropMaterials(x, z, { iron: 2 + Math.round(i * 1.4) + Math.floor(d / 2), stone: 3 + Math.round(i * 1.4) + Math.floor(d / 2), ember: i ? 1 : 0 }); dropLife(x, z, 1);
    if (Math.random() < 0.3 + i * 0.17) dropGear(x, z, forgeItem(d, rollRarity(0.5 + i * 0.7 + d * 0.35)));
    gift = 0.9;
  }
}

export function updateRun(dt) {
  portal.update(dt); chest.update(dt);
  if (!run.active || vitals.dead) return;
  run.time += dt;
  if (vitals.hp < vitals.max * 0.55 && run.flasks) tip('flask'); else if (mana.on && run.fighting) tip('spells');
  if (gift > 0 && (gift -= dt) <= 0) { onEvent('blessing'); return; }
  if (!run.fighting) {
    const i = areaAt(vitals.position.x, vitals.position.z, 1.7);
    if (i >= 0 && !done.includes(i)) { if (i > 0) { chest.hide(); chestPrompt.on = false; portal.hide(); portalPrompt.on = false; } begin(i); }
    return;
  }
  if (queue.length) { if ((spawnTimer -= dt) <= 0) { if (place(queue[0])) queue.shift(); spawnTimer = 0.5; } return; }
  let left = 0; for (const f of foes) if (f.active && f.hp > 0) left++;
  if (left <= (run.area < 4 ? 1 : 0) && wave < FIGHTS[run.area].length) { sendWave(); return; }
  if (left === 0 && !foes.some((f) => f.fuse > 0)) cleared();
}
export const refreshRunHud = () => { if (run.active) hud(); };
export const bestDepth = () => save.best;
