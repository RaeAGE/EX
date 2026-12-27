import * as THREE from 'three';
import { foes, vitals, healHero } from './combat.js';
import { AREAS, areaAt, openAllGates } from './crypt.js';
import { setLayout } from './layouts.js';
import { Portal, Chest, Altar } from './fixtures.js';
import { interactables, resolveCollisions } from './ground.js';
import { showBanner, setRunHud } from './hud.js';
import { clearMonsters, spawnFoe, setAggression } from './monsters.js';
import { TRAITS, forgetGraves } from './brains.js';
import { clearHazards, flourish } from './hazards.js';
import { onSlain } from './abilities.js';
import { pack, emptyPack, clearLoot, dropFrom, dropGear, dropMaterials, dropLife } from './loot.js';
import { bossItem, forgeItem, rollRarity, combatRank } from './items.js';
import { flaskCount, flaskHeal, save, writeSave } from './save.js';
import { STAGES, OMENS, NUMERALS, danger, rankNeeded, topTier, omenOf, drawWaves } from './stages.js';
import { MONSTERS } from './bestiary.js';
import { player } from './player.js';
import { setPull } from './world.js';
import { setMood } from './music.js';
import { playSound } from './audio.js';
import { tip, hushTip } from './tips.js';
import { addFire, lookOf } from './effects.js';
import { mana } from './spells.js';

// One trip into the crypt. A stage is three waves, then a lull (chest, blessing, a portal home, and the bowl
// that wakes its master), then the boss. Beat him and the way to the next stage opens, if you dare.
/** The boss being fought, and a light that goes where he goes so he is never lost in the dark. */
export const duel = { foe: null, light: null };
export const run = { active: false, stage: 0, tier: 1, depth: 1, phase: 'walk', wave: 0, cleared: 0, fighting: false, flasks: 0, blessings: [], won: false, beaten: [], unlocked: [], omen: 'none', rank: 0, time: 0 };
const queue = [], spot = new THREE.Vector3(), done = [], EXTRAS = ['hollow', 'hollow', 'hound', 'archer', 'crow'];
let waves = [], spawnTimer = 0, gift = 0, portal, chest, altar, chestPrompt, portalPrompt, altarPrompt, onEvent;
const today = () => OMENS[run.omen], boss = () => MONSTERS[STAGES[run.stage].boss];

export function initRun(notify) {
  onEvent = notify;
  portal = new Portal(0, -9999, Math.PI / 4, 0x4fb4ff, 'soul'); chest = new Chest(); altar = new Altar();
  chestPrompt = { x: 0, z: 0, range: 1.9, on: false, label: 'Open the chest', use: openChest };
  altarPrompt = { x: 0, z: 0, range: 1.9, on: false, label: () => `Wake ${boss().name.replace('The ', 'the ')}`, use: wake };
  portalPrompt = { x: 0, z: 0, range: 2.2, on: false, label: 'Return to the refuge with your loot', use: () => { portalPrompt.on = false; onEvent('extract'); } };
  duel.light = addFire(0, 2.6, -9999, { size: 0, power: 46, soul: 'soul', range: 9 }); duel.light.on = false;
  interactables.push(chestPrompt, altarPrompt, portalPrompt);
  for (const f of foes) { f.onDeath = fell; f.onPhase = (m) => { showBanner(m.def.says[m.phase - 1], ''); setMood('boss', Math.min(2, m.phase)); }; }
}

function reset() {
  clearMonsters(); clearHazards(); clearLoot(); forgetGraves(); emptyPack(); queue.length = 0; done.length = 0; gift = 0; openAllGates(); setPull(1); tidy();
}
function tidy() { duel.foe = null; duel.light.on = false; portal.hide(); chest.hide(); altar.hide(); chestPrompt.on = altarPrompt.on = portalPrompt.on = false; }
/** Starts a visit and returns where the hero arrives. */
export function startRun(stage, tier) {
  reset();
  Object.assign(run, { active: true, stage, tier, phase: 'walk', wave: 0, cleared: 0, fighting: false, flasks: flaskCount(), blessings: [], won: false, beaten: [], unlocked: [], rank: combatRank(player.hero.def), time: 0 });
  enter(stage); for (const a of AREAS) if (a.gates[1]) a.gates[1].set(true, true);
  setMood('crypt'); hud(); const a = AREAS[stage]; return { x: a.x + a.start[0], z: a.z + a.start[1] };
}
/** Sets the difficulty for a stage. Walking on keeps the tier, as far as that stage has been opened. */
function enter(stage) {
  run.stage = stage; run.tier = Math.max(1, Math.min(run.tier, topTier(stage))); run.depth = danger(stage, run.tier); run.omen = omenOf(stage); setLayout(stage); const o = today(), d = run.depth;
  setAggression(d > 6 ? 4 : d > 2.5 ? 3 : 2, (1 + (d - 1) * 0.32) * (o.health || 1), o.haste || 1, o.size || 1);
}
export function endRun() { reset(); run.active = false; setMood('refuge'); setRunHud(null); }
const hud = () => setRunHud(run, pack, AREAS[run.stage].name, NUMERALS[run.tier]);

/** Drinks a flask. Returns false if there is nothing to drink or no need. */
export function drinkFlask() {
  if (!run.active || run.flasks <= 0 || vitals.dead || vitals.hp >= vitals.max) return false;
  run.flasks--; vitals.poison = 0; healHero(vitals.max * flaskHeal() / 100); flourish(vitals.position.x, vitals.position.z, 1.6, 0xff5a4a); playSound('drink'); hud(); if (!run.flasks) tip('empty'); return true;
}

function begin(i) {
  if (gift > 0) { gift = 0; onEvent('blessing'); } // walked on before choosing
  if (i !== run.stage) { tidy(); enter(i); }
  Object.assign(run, { phase: 'waves', wave: 0, fighting: true, won: false }); waves = drawWaves(i);
  for (const g of AREAS[i].gates) if (g) g.set(true);
  showBanner(AREAS[i].name, run.omen === 'none' ? `Tier ${NUMERALS[run.tier]}` : `${today().name}: ${today().text}`); setMood('fight', Math.min(3, i)); sendWave(); hud();
}
function sendWave() {
  const list = waves[run.wave++], traits = Object.keys(TRAITS), o = today(), odds = (run.depth - 1) * 0.035 + (o.trait || 0);
  for (const name of list) {
    const kind = name.replace('*', ''), plain = MONSTERS[kind].mini || MONSTERS[kind].volatile, elite = !plain && (name.endsWith('*') || Math.random() < odds);
    queue.push({ kind, trait: elite ? traits[Math.floor(Math.random() * traits.length)] : null });
  }
  let extra = Math.floor(run.depth / 2.6) + (run.wave > 1 ? 1 : 0) + (o.extra || 0); if (extra < 0 && queue.length > 2) queue.splice(queue.findIndex((q) => !MONSTERS[q.kind].mini), 1);
  const kin = STAGES[run.stage].early.flat().map((n) => n.replace('*', '')).filter((k) => !MONSTERS[k].mini);
  for (; extra > 0; extra--) queue.push({ kind: (Math.random() < 0.7 ? kin : EXTRAS)[Math.floor(Math.random() * (Math.random() < 0.7 ? kin.length : EXTRAS.length))] || 'hollow', trait: null });
  spawnTimer = run.wave === 1 ? 0.7 : 0.9; if (run.wave > 1) playSound('wave');
}

/** Picks a spot inside the stage: close enough to matter, never on top of the hero. */
function place(next) {
  const a = AREAS[run.stage], big = MONSTERS[next.kind].mini; let bx = a.x, bz = a.z, best = -1;
  for (let i = 0; i < 14; i++) {
    const t = Math.random() * 6.28, r = 4 + Math.random() * 3.5; spot.set(vitals.position.x + Math.cos(t) * r, 0, vitals.position.z + Math.sin(t) * r); resolveCollisions(spot, big ? 1 : 0.5);
    if (areaAt(spot.x, spot.z, 0.4) !== run.stage) continue;
    const d = Math.hypot(spot.x - vitals.position.x, spot.z - vitals.position.z); if (d > best) { best = d; bx = spot.x; bz = spot.z; } if (d > 4.5) break;
  }
  return !!spawnFoe(next.kind, bx, bz, power(), { trait: next.trait });
}
const power = () => (1 + (run.depth - 1) * 0.17) * (run.phase === 'boss' ? 1 : today().power || 1);

/** The bowl is lit. The last stage's master shrugs off heroes whose rank is too low. */
function wake() {
  const a = AREAS[run.stage], m = boss(); altarPrompt.on = portalPrompt.on = false; altar.sink(); portal.show(false); chest.hide(); if (gift > 0) { gift = 0; onEvent('blessing'); }
  run.phase = 'boss'; run.fighting = true; setPull(m.last ? 1.34 : 1.22); spot.set(a.x + a.altar[0], 0, a.z + a.altar[1] - 1.5);
  const dx = spot.x - vitals.position.x, dz = spot.z - vitals.position.z, d = Math.hypot(dx, dz) || 1; if (d < 5) { spot.x = vitals.position.x + dx / d * 5; spot.z = vitals.position.z + dz / d * 5; } resolveCollisions(spot, m.radius);
  const need = rankNeeded(run.stage, run.tier), gap = m.last ? Math.max(0, 1 - run.rank / need) : 0;
  setAggression(run.depth > 6 ? 4 : 3, 1 + (run.depth - 1) * 0.32); const foe = spawnFoe(STAGES[run.stage].boss, spot.x, spot.z, power() * (1 + gap * 1.3)); if (foe) foe.scorn = Math.max(0.05, 1 - gap * 2.4); duel.foe = foe; duel.light.on = true; duel.light.look = lookOf(m.lamp); hushTip();
  showBanner(m.name, gap ? `Your blows will barely mark him. You need combat rank ${need}` : `Tier ${NUMERALS[run.tier]}`); setMood('boss', 0); hud();
}

function fell(foe) {
  if (!run.active) return;
  pack.xp += foe.def.xp * (foe.trait ? 2.4 : 1) * (foe.minion ? 0.2 : 1) * (1 + (run.depth - 1) * 0.3) * (today().xp || 1); if (!foe.minion) { pack.slain++; pack.kills[foe.kind] = (pack.kills[foe.kind] || 0) + 1; }
  onSlain(foe);
  if (foe.def.boss) { // his fall ends everything he called
    for (const f of foes) if (f !== foe && f.active && f.hp > 0) { f.immune = false; f.hp = 0; f.fuse = 0; f.trait = null; f.die(); f.fuse = 0; }
    queue.length = 0; run.won = true; run.beaten.push(run.stage); const next = run.stage + 1, fresh = save.stages[run.stage] === 0, best = save.stages[run.stage];
    if (run.tier > best) { save.stages[run.stage] = run.tier; if (fresh && next < STAGES.length) run.unlocked.push(`${AREAS[next].name} is open`); if (run.tier < 5) run.unlocked.push(`${AREAS[run.stage].name}, tier ${NUMERALS[run.tier + 1]}`); }
    writeSave();
  } else dropFrom(foe, run.depth, { favour: STAGES[run.stage].slot, luck: today().luck || 0, bags: today().bag || 1 });
  hud();
}

/** The waves are over, or the boss is: treasure, and a way home. */
function cleared() {
  const a = AREAS[run.stage]; run.fighting = false; run.cleared++; const X = a.x + a.portal[0], Z = a.z + a.portal[1];
  chest.place(a.x + a.chest[0], a.z + a.chest[1]); chestPrompt.x = chest.root.position.x; chestPrompt.z = chest.root.position.z; chestPrompt.on = true;
  portal.hide(); portal.x = X; portal.z = Z; portal.mesh.position.x = X + 0.1; portal.mesh.position.z = Z + 0.1; Object.assign(portal.fire, { x: X, z: Z, lx: X + 0.6, lz: Z + 0.6 }); portal.show(true); portalPrompt.x = X + 0.5; portalPrompt.z = Z + 0.5; portalPrompt.on = true; playSound('portal');
  if (run.won) {
    run.phase = 'won'; done.push(run.stage); setPull(1); if (a.gates[1]) a.gates[1].set(false);
    showBanner(`${boss().name} has fallen`, a.gates[1] ? 'Claim the hoard. Go home, or walk on' : 'Claim his hoard, then take the portal home'); setMood('victory');
  } else {
    run.phase = 'lull'; altar.place(a.x + a.altar[0], a.z + a.altar[1]); altarPrompt.x = a.x + a.altar[0]; altarPrompt.z = a.z + a.altar[1];
    showBanner('It goes quiet', 'Open the chest, then go home or light the bowl'); setMood('crypt'); tip('bowl');
  }
  hud();
}

function openChest() {
  if (chest.opened) return; chest.open(); chestPrompt.on = false; if (run.phase === 'lull') altarPrompt.on = true; // treasure first, then the bowl
  const { x, z } = chest.root.position, i = run.stage, d = run.depth, s = STAGES[i], bags = today().bag || 1, bag = { iron: 2 + Math.round(d * 0.9), stone: 2 + Math.round(d * 0.9), ember: Math.round(d * 0.3) }; bag[s.rich] += s.rich === 'ember' ? 1 + Math.round(d * 0.2) : 3 + Math.round(d * 0.6);
  if (run.won) { // the hoard: the best there is
    dropGear(x, z, bossItem(i, run.tier, d)); dropGear(x, z, forgeItem(d, Math.max(1, rollRarity(1.5 + d * 0.4)), { favour: s.slot })); writeSave();
    for (const k in bag) bag[k] = Math.round(bag[k] * 1.8); bag.heart = s.last ? 2 + run.tier : i + run.tier > 1 || Math.random() < 0.35 ? 1 : 0; dropMaterials(x, z, bag); dropLife(x, z, 2);
  } else {
    for (const k in bag) bag[k] *= bags; dropMaterials(x, z, bag); dropLife(x, z, 2);
    if (Math.random() < 0.4 + (today().luck ? 0.25 : 0)) dropGear(x, z, forgeItem(d, rollRarity(0.4 + d * 0.4 + (today().luck || 0)), { favour: s.slot }));
    gift = 0.9;
  }
}

export function updateRun(dt) {
  portal.update(dt); chest.update(dt); altar.update(dt);
  if (!run.active || vitals.dead) return;
  run.time += dt;
  if (duel.foe) { const { x, z } = duel.foe.position, l = duel.light; l.x = x; l.z = z; l.lx = x + (vitals.position.x - x) * 0.3 + 1.2; l.lz = z + (vitals.position.z - z) * 0.3 + 1.2; if (!duel.foe.active) { duel.foe = null; l.on = false; } }
  if (duel.foe) { /* eyes on the boss */ } else if (vitals.hp < vitals.max * 0.55 && run.flasks) tip('flask'); else if (mana.on && run.fighting) tip('spells');
  if (gift > 0 && (gift -= dt) <= 0) { onEvent('blessing'); return; }
  if (!run.fighting) {
    const i = areaAt(vitals.position.x, vitals.position.z, 1.7);
    if (i >= 0 && !done.includes(i) && run.phase !== 'lull') begin(i);
    return;
  }
  if (queue.length) { if ((spawnTimer -= dt) <= 0) { if (place(queue[0])) queue.shift(); spawnTimer = 0.5; } return; }
  let left = 0; for (const f of foes) if (f.active && f.hp > 0) left++;
  if (run.phase === 'waves' && left <= 1 && run.wave < waves.length) { sendWave(); hud(); return; }
  if (left === 0 && !foes.some((f) => f.fuse > 0)) cleared();
}
export const refreshRunHud = () => { if (run.active) hud(); };
