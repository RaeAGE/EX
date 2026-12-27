import * as THREE from 'three';
import { renderer, scene, camera, canvas, updateCamera, updateShowcase, setWarmth, lowerResolution } from './world.js';
import { controls, consume, clearPresses, initControls, updateControls } from './controls.js';
import { initEffects, updateEffects } from './effects.js';
import { initTrails, updateTrails, traceBlades } from './trail.js';
import { loadKit, cullAreas } from './kit.js';
import { buildRefuge, updateRefuge } from './refuge.js';
import { buildCrypt, updateCrypt } from './crypt.js';
import { buildLayouts } from './layouts.js';
import { loadHeroes } from './heroes.js';
import { initSelect, openSelect, updateSelect, isSelecting } from './select.js';
import { updatePlayer, player } from './player.js';
import { unlockAudio } from './audio.js';
import { updateMusic, setMood } from './music.js';
import { vitals, foes, worldTime, updateCombat } from './combat.js';
import { initHazards, updateHazards } from './hazards.js';
import { loadMonsters, updateMonsters } from './monsters.js';
import { initAbilities, updateAbilities } from './abilities.js';
import { initLoot, updateLoot } from './loot.js';
import { initRun, updateRun, run, duel } from './run.js';
import { initGame, updateGame, openStation, enterRefuge, pause } from './game.js';
import { isPanelOpen, isStation, openPanel, updatePanel } from './panels.js';
import { updateFx } from './uifx.js';
import { loadPet, updatePet } from './pet.js';
import { updateYard } from './training.js';
import { loadSave } from './save.js';
import { updateHud, updateManaHud } from './hud.js';
import { initDebug, updateDebug } from './debug.js';
import { initSpells, updateSpells, mana, SPELLS } from './spells.js';
import { updateTips } from './tips.js';

const $ = (id) => document.getElementById(id);
const promptEl = $('prompt'), interactBtn = $('btn-interact');
let last = 0, shownPrompt = null, slowTime = 0, warmup = 3;

initControls(canvas);
initDebug();
for (const type of ['pointerdown', 'touchend', 'keydown']) addEventListener(type, unlockAudio);
$('sound').addEventListener('pointerup', (e) => { e.preventDefault(); $('sound').blur(); if (!isPanelOpen() && !vitals.dead) openPanel('settings'); });
$('pause').addEventListener('pointerup', (e) => { e.preventDefault(); $('pause').blur(); pause(); });

function updatePrompt() {
  const near = player.nearby && player.nearby.on !== false && !isSelecting() && !isPanelOpen() && !vitals.dead ? player.nearby.label : '', label = typeof near === 'function' ? near() : near;
  const key = controls.mode === 'keyboard' ? 'E' : controls.mode === 'gamepad' ? 'Y' : '', text = label && key ? `${key}  ${label}` : label;
  if (text === shownPrompt) return;
  shownPrompt = text;
  promptEl.textContent = label; if (key && label) { const k = document.createElement('kbd'); k.textContent = key; promptEl.prepend(k); }
  promptEl.hidden = !text;
  interactBtn.hidden = !text;
}

/** If the device can't hold ~60fps for two seconds, trade a little sharpness for speed. */
function guardFrameRate(raw) {
  if (warmup > 0) { warmup -= raw; return; }
  if (raw > 0.1) return; // a hitch or tab switch, not a slow device
  slowTime = raw > 1 / 50 ? slowTime + raw : Math.max(0, slowTime - raw * 2);
  if (slowTime > 2) { slowTime = 0; warmup = 1; lowerResolution(); }
}

/** What the camera follows: the hero, leaning toward the boss so both stay on screen. */
const frameAt = new THREE.Vector3(), lean = new THREE.Vector3();
function framed(dt) {
  const foe = duel.foe, k = 1 - Math.exp(-2.6 * dt); let x = 0, z = 0;
  if (foe && foe.active) { x = (foe.position.x - player.position.x) * 0.5; z = (foe.position.z - player.position.z) * 0.5; const d = Math.hypot(x, z); if (d > 4.2) { x *= 4.2 / d; z *= 4.2 / d; } }
  lean.x += (x - lean.x) * k; lean.z += (z - lean.z) * k; return frameAt.copy(player.position).add(lean);
}

function play(dt) {
  if (isPanelOpen()) { // menus stop the fight, but home goes on around them
    updatePanel(dt); updateHud(0, vitals, foes); if (run.active) return 0;
    player.hero.update(dt); if (player.hero.cape) player.hero.cape.update(dt); updateRefuge(dt); updatePet(dt, true); updateGame(dt, true);
    if (isStation()) updateShowcase(dt, player.position, 0.17); return dt;
  }
  if (consume('back')) { pause(); return 0; }
  const slowed = worldTime(dt); // a beat of slow motion when a blow lands
  updatePlayer(slowed);
  updateMonsters(slowed);
  updateHazards(slowed);
  updateAbilities(slowed); updateSpells(slowed);
  updateRun(slowed);
  updateLoot(slowed);
  updateCombat(slowed);
  if (run.active) updateCrypt(slowed, player.position.x, player.position.z); else updateRefuge(slowed);
  updatePet(slowed, !run.active); updateYard(slowed, !run.active);
  updateCamera(dt, framed(dt), player.velocity);
  updateHud(dt, vitals, foes); updateManaHud(mana, SPELLS); updateTips(dt);
  updateGame(dt);
  return slowed;
}

function step(dt) {
  updateControls(dt);
  let world = dt;
  if (isSelecting() && isPanelOpen()) updatePanel(dt); else if (isSelecting()) { if (consume('back')) openPanel('settings'); updateSelect(dt); updateRefuge(dt); } else world = play(dt);
  cullAreas();
  updateEffects(world);
  updateTrails(world);
  updateMusic();
  updateFx(dt);
  updatePrompt();
}

function frame(now) {
  const raw = Math.max(0, (now - last) / 1000);
  last = now;
  step(Math.min(raw, 0.05));
  renderer.render(scene, camera);
  guardFrameRate(raw);
  updateDebug(raw);
}

async function start() {
  loadSave();
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_, done, total) => { $('bar').firstElementChild.style.transform = `scaleX(${done / total})`; };
  initEffects();
  await initTrails(manager);
  initHazards();
  const [heroes] = await Promise.all([loadHeroes(manager), loadMonsters(manager), loadKit(manager), loadPet(manager)]);
  buildRefuge(openStation);
  buildCrypt(); buildLayouts();
  initAbilities(); initLoot(); initSpells();
  for (const h of heroes) scene.add(h.root);
  initGame(heroes);
  initRun((what) => openStation(what));
  initSelect(heroes, enterRefuge);
  openSelect();
  setMood('refuge'); setWarmth(1);
  renderer.compile(scene, camera);
  $('loading').classList.add('done');
  last = performance.now();
  renderer.setAnimationLoop(frame);
}

start().catch((err) => {
  window.__errors.push(String(err && err.stack || err));
  $('loading-text').textContent = 'The dungeon failed to load. Check your connection and refresh.';
});
clearPresses();
