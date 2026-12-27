import * as THREE from 'three';
import { renderer, scene, camera, canvas, updateCamera, lowerResolution } from './world.js';
import { controls, consume, clearPresses, initControls, updateControls } from './controls.js';
import { initEffects, updateEffects } from './effects.js';
import { initTrails, updateTrails, traceBlades } from './trail.js';
import { buildDungeon } from './dungeon.js';
import { loadHeroes } from './heroes.js';
import { initSelect, openSelect, updateSelect, isSelecting } from './select.js';
import { setPlayerHero, updatePlayer, player } from './player.js';
import { unlockAudio } from './audio.js';
import { vitals, foes, worldTime, updateCombat } from './combat.js';
import { initHazards, updateHazards } from './hazards.js';
import { loadMonsters, updateMonsters } from './monsters.js';
import { initWaves, startWaves, updateWaves, currentWave } from './waves.js';
import { updateHud } from './hud.js';
import { initDebug, updateDebug } from './debug.js';

const $ = (id) => document.getElementById(id);
const promptEl = $('prompt'), interactBtn = $('btn-interact');
const fallenEl = $('fallen');
let last = 0, fallenTime = 0, shownPrompt = null, slowTime = 0, warmup = 3, hintTimer = 0;

initControls(canvas);
initDebug();
addEventListener('pointerdown', unlockAudio);
addEventListener('touchend', unlockAudio);
addEventListener('keydown', unlockAudio);

function updatePrompt() {
  const label = player.nearby && !isSelecting() ? player.nearby.label : '';
  const key = controls.mode === 'keyboard' ? 'E' : controls.mode === 'gamepad' ? 'Y' : '';
  const text = label && key ? `${key}  ${label}` : label;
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
  const slowed = worldTime(dt); // a beat of slow motion when a blow lands
  updatePlayer(slowed);
  if (isSelecting()) return slowed;
  updateMonsters(slowed);
  updateHazards(slowed);
  updateWaves(slowed);
  updateCombat(slowed);
  updateCamera(dt, player.position, player.velocity);
  updateHud(dt, vitals, foes);
  if (vitals.dead) {
    fallenTime += dt;
    if (fallenTime > 1.6 && fallenEl.hidden) { clearPresses(); fallenEl.hidden = false; fallenEl.children[1].textContent = `You reached wave ${Math.max(1, currentWave())}`; }
    if (!fallenEl.hidden && consume('jump')) { riseAgain(); return slowed; }
    if (!fallenEl.hidden && consume('interact')) changeHero();
  }
  return slowed;
}

function step(dt) {
  updateControls(dt);
  let world = dt;
  if (isSelecting()) updateSelect(dt); else world = play(dt);
  updateEffects(world);
  updateTrails(world);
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

function enterDungeon(hero) {
  traceBlades([], false);
  player.position.set(0, 0, 1.5);
  setPlayerHero(hero);
  startWaves();
  fallenTime = 0; fallenEl.hidden = true;
  $('hud').hidden = false; $('hero-name').textContent = hero.def.name;
  updateCamera(0, player.position, player.velocity, true);
  $('keys').style.opacity = 1;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { $('keys').style.opacity = 0; }, 9000);
}

function riseAgain() { enterDungeon(player.hero); }
$('rise').addEventListener('click', riseAgain);
function changeHero() { fallenEl.hidden = true; startWaves(); openSelect(); }
$('swap').addEventListener('click', changeHero);

async function start() {
  const manager = new THREE.LoadingManager();
  manager.onProgress = (_, done, total) => { $('bar').firstElementChild.style.transform = `scaleX(${done / total})`; };
  initEffects();
  await initTrails(manager);
  initHazards();
  const leave = () => { startWaves(); openSelect(); }; // the shrine: the dead wait while you choose
  const [heroes] = await Promise.all([loadHeroes(manager), buildDungeon(manager, leave), loadMonsters(manager)]);
  initWaves();
  for (const h of heroes) scene.add(h.root);
  initSelect(heroes, enterDungeon);
  openSelect();
  renderer.compile(scene, camera);
  $('loading').classList.add('done');
  last = performance.now();
  renderer.setAnimationLoop(frame);
}

start().catch((err) => {
  window.__errors.push(String(err));
  $('loading-text').textContent = 'The dungeon failed to load. Check your connection and refresh.';
});
