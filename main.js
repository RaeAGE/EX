import * as THREE from 'three';
import { renderer, scene, camera, canvas, updateCamera, lowerResolution } from './world.js';
import { controls, consume, clearPresses, initControls, updateControls } from './controls.js';
import { initEffects, updateEffects } from './effects.js';
import { initTrails, updateTrails, traceBlades } from './trail.js';
import { loadKit, cullAreas } from './kit.js';
import { buildRefuge, updateRefuge } from './refuge.js';
import { buildCrypt, updateCrypt } from './crypt.js';
import { loadHeroes } from './heroes.js';
import { initSelect, openSelect, updateSelect, isSelecting } from './select.js';
import { updatePlayer, player } from './player.js';
import { unlockAudio, cycleSound, soundLevel } from './audio.js';
import { updateMusic, setMood } from './music.js';
import { vitals, foes, worldTime, updateCombat } from './combat.js';
import { initHazards, updateHazards } from './hazards.js';
import { loadMonsters, updateMonsters } from './monsters.js';
import { initAbilities, updateAbilities } from './abilities.js';
import { initLoot, updateLoot } from './loot.js';
import { initRun, updateRun, run } from './run.js';
import { initGame, updateGame, openStation, enterRefuge, pause } from './game.js';
import { isPanelOpen, updatePanel } from './panels.js';
import { loadSave } from './save.js';
import { updateHud, showToast } from './hud.js';
import { initDebug, updateDebug } from './debug.js';

const $ = (id) => document.getElementById(id);
const promptEl = $('prompt'), interactBtn = $('btn-interact');
let last = 0, shownPrompt = null, slowTime = 0, warmup = 3;

initControls(canvas);
initDebug();
for (const type of ['pointerdown', 'touchend', 'keydown']) addEventListener(type, unlockAudio);
$('sound').dataset.level = soundLevel();
$('sound').addEventListener('pointerup', (e) => { e.preventDefault(); showToast(cycleSound()); $('sound').dataset.level = soundLevel(); $('sound').blur(); });
$('pause').addEventListener('pointerup', (e) => { e.preventDefault(); $('pause').blur(); pause(); });

function updatePrompt() {
  const near = player.nearby && player.nearby.on !== false && !isSelecting() && !isPanelOpen() && !vitals.dead ? player.nearby.label : '', label = typeof near === 'function' ? near() : near;
  const key = controls.mode === 'keyboard' ? 'E' : controls.mode === 'gamepad' ? 'Y' : '', text = label && key ? `${key}  ${label}` : label;
  if (text === shownPrompt) return;
  shownPrompt = text;
  promptEl.textContent = text;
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

function play(dt) {
  if (isPanelOpen()) { updatePanel(); updateHud(0, vitals, foes); return 0; } // menus stop the world
  if (consume('back')) { pause(); return 0; }
  const slowed = worldTime(dt); // a beat of slow motion when a blow lands
  updatePlayer(slowed);
  updateMonsters(slowed);
  updateHazards(slowed);
  updateAbilities(slowed);
  updateRun(slowed);
  updateLoot(slowed);
  updateCombat(slowed);
  if (run.active) updateCrypt(slowed, player.position.x, player.position.z); else updateRefuge(slowed);
  updateCamera(dt, player.position, player.velocity);
  updateHud(dt, vitals, foes);
  updateGame(dt);
  return slowed;
}

function step(dt) {
  updateControls(dt);
  let world = dt;
  if (isSelecting()) { updateSelect(dt); updateRefuge(dt); } else world = play(dt);
  cullAreas();
  updateEffects(world);
  updateTrails(world);
  updateMusic();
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
  const [heroes] = await Promise.all([loadHeroes(manager), loadMonsters(manager), loadKit(manager)]);
  buildRefuge(openStation);
  buildCrypt();
  initAbilities(); initLoot();
  for (const h of heroes) scene.add(h.root);
  initGame(heroes);
  initRun((what) => openStation(what));
  initSelect(heroes, enterRefuge);
  openSelect();
  setMood('refuge');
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
