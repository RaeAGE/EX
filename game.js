import { updateCamera, setPull } from './world.js';
import { traceBlades } from './trail.js';
import { player, setPlayerHero, applyGear, movePlayer } from './player.js';
import { vitals } from './combat.js';
import { interactables } from './ground.js';
import { dressRefuge, REST_SPOTS, START } from './refuge.js';
import { run, startRun, endRun, refreshRunHud } from './run.js';
import { pack } from './loot.js';
import { initPanels, openPanel, isPanelOpen } from './panels.js';
import { threeBlessings } from './blessings.js';
import { restAbilities } from './abilities.js';
import { flourish, column } from './hazards.js';
import { sparks } from './effects.js';
import { save, writeSave, heroSave, isTired, addXp, applyFatigue, stashSize, MAX_DEPTH, TIRED } from './save.js';
import { RARITY } from './items.js';
import { showToast, showBanner } from './hud.js';
import { playSound } from './audio.js';

// The loop that ties it together: refuge, descent, spoils, and back again.
const $ = (id) => document.getElementById(id);
const DEATH_XP = 0.4; // share of experience kept when a hero falls
let heroes, fallenTime = 0, hintTimer = 0, busy = false;
const resting = []; // the heroes who are not being played: { hero, prompt, clip }

export function initGame(list) {
  heroes = list;
  for (const hero of heroes) { const prompt = { x: 0, z: 0, range: 1.7, on: false, label: () => talk(hero), use: () => switchTo(hero.def.id) }; interactables.push(prompt); resting.push({ hero, prompt, clip: '' }); }
  initPanels({
    descend, done: () => {}, abandon: () => finish(true, true), built: (id) => { dressRefuge(); showToast(`${id === 'hearth' ? 'The hearth' : `The ${id}`} grows`); sparks(player.position.x, 1.2, player.position.z, 24, 0xffc04a, 5); },
    gear: () => { if (!run.active) applyGear(); }, switch: switchTo,
    bless(b) { run.blessings.push(b.id); b.take(run); refreshRunHud(); showToast(b.name, '#9fffc8'); column(player.position.x, player.position.z, 1, 0x33ff73); flourish(player.position.x, player.position.z, 3, 0x4dffa0); },
  });
}
function talk(hero) { const h = heroSave(hero.def.id); return `Play as ${hero.def.name} (level ${h.level}, ${h.fatigue >= TIRED ? 'must rest' : `${h.fatigue}% tired`})`; }

/** Called by anything you interact with, by name. */
export function openStation(name) {
  if (name === 'extract') finish(false);
  else if (name === 'blessing') { if (!isPanelOpen()) openPanel('blessing', threeBlessings(run.blessings)); }
  else openPanel(name, name === 'descend' ? save.depth : null);
}
export function pause() { if (run.active && !vitals.dead && !isPanelOpen() && !busy) openPanel('pause'); }

/** The two who stay home sit by the fire when tired, and keep busy when they're fresh. */
function settle() {
  let bench = 0, work = 2;
  for (const r of resting) {
    const { hero } = r, id = hero.def.id, mine = id === save.active, home = !run.active; hero.root.visible = mine || home; r.prompt.on = !mine && home;
    if (hero.cape) hero.cape.mesh.visible = hero.root.visible; if (mine) { r.clip = ''; continue; }
    const s = REST_SPOTS[heroSave(id).fatigue > 25 ? bench++ : work++]; r.clip = s.clip;
    hero.holding = false; hero.root.position.set(s.x, 0, s.z); hero.root.rotation.y = s.yaw; hero.play(s.clip, 0.2, 1); hero.update(0); if (hero.cape) hero.cape.reset(); r.prompt.x = s.x; r.prompt.z = s.z;
  }
}
function takeControl(id) { save.active = id; const hero = heroes.find((h) => h.def.id === id); traceBlades([], false); setPlayerHero(hero); $('hero-name').textContent = `${hero.def.name}, level ${heroSave(id).level}`; }

/** From the hero select screen into the refuge. */
export function enterRefuge(hero) {
  $('hud').hidden = false; takeControl(hero.def.id); movePlayer(START.x, START.z, Math.PI * 0.25); settle(); updateCamera(0, player.position, player.velocity, true);
  showBanner('The Refuge', save.runs ? '' : 'Walk to the blue gate to descend');
  $('keys').style.opacity = 1; clearTimeout(hintTimer); hintTimer = setTimeout(() => { $('keys').style.opacity = 0; }, 12000);
}
function switchTo(id) {
  const spot = resting.find((r) => r.hero.def.id === id), x = spot.prompt.x, z = spot.prompt.z; if (run.active || id === save.active) return;
  takeControl(id); writeSave(); movePlayer(x + (x > 0 ? -1.1 : 1.1), z + 0.9); settle(); flourish(player.position.x, player.position.z, 2, 0x8fe8ff); playSound('take'); showBanner(player.hero.def.name, isTired(id) ? 'Too tired to descend' : player.hero.def.style);
}

/** Fades out, runs `change`, and fades back in. */
function crossFade(change) { busy = true; $('fade').classList.add('on'); setTimeout(() => { change(); updateCamera(0, player.position, player.velocity, true); setTimeout(() => { $('fade').classList.remove('on'); busy = false; }, 120); }, 380); }

function descend(depth) {
  if (isTired(save.active) || busy) return;
  save.depth = depth; writeSave(); playSound('portal');
  crossFade(() => { const at = startRun(depth); applyGear(); movePlayer(at.x, at.z, Math.PI); settle(); $('pause').hidden = false; fallenTime = 0; });
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** The run is over: bank or lose the pack, tire the hero, and show what happened. */
function finish(died, gaveUp = false) {
  if (busy || !run.active) return;
  const id = save.active, won = run.won && !died, xp = Math.round(pack.xp * (died ? (gaveUp ? 0.2 : DEATH_XP) : 1)), bag = { ...pack.bag }, items = [...pack.items]; let melted = 0, unlocked = 0;
  if (!died) {
    for (const k in bag) save.bag[k] += bag[k];
    for (const it of items) if (save.stash.length < stashSize()) save.stash.push(it); else { melted++; for (const [k, n] of Object.entries(RARITY[it.rarity].salvage)) save.bag[k] += n; }
    save.extracted++; if (won) { save.bossKills++; if (run.depth === save.best && save.best < MAX_DEPTH) { save.best++; save.depth = save.best; unlocked = save.best; } }
  }
  const levels = addXp(id, xp); applyFatigue(id, run.cleared, died); save.runs++; save.slain += pack.slain; writeSave();
  const result = { hero: id, died, bag, items, melted, unlocked, xp, levels, slain: pack.slain, time: clock(run.time), title: gaveUp ? 'You turned back' : died ? 'You have fallen' : won ? 'The Colossus is slain' : 'You made it out', sub: gaveUp ? 'The pack was left behind' : died ? 'The crypt keeps what you carried' : won ? 'His hoard is yours' : `${run.cleared} of 5 areas cleared` };
  if (!died) playSound('portal');
  crossFade(() => {
    $('fallen').hidden = true; $('pause').hidden = true; endRun(); restAbilities(); setPull(1); takeControl(id); movePlayer(0.4, -6.4, 0.5); settle(); dressRefuge(); openPanel('result', result); if (levels) playSound('level');
  });
}

export function updateGame(dt) {
  if (!run.active) { for (const r of resting) if (r.clip) { r.hero.update(dt); if (r.hero.cape) r.hero.cape.update(dt); } return; }
  if (!vitals.dead) return;
  fallenTime += dt; if (fallenTime > 1.3) $('fallen').hidden = false; if (fallenTime > 3.4) finish(true);
}
