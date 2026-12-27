# Project Rules & Architecture — Top-Down Isometric PvE Extraction Action RPG

## Game Concept & Core Loop
- **Genre:** Offline Top-Down Isometric PvE Extraction Action RPG (Hades / Diablo / Dark and Darker inspired).
- **Loop:** Camp (permanent Stash & Loadout via `localStorage`) -> Explore compact modular 3D dungeon rooms (real-time melee/ranged combat, block, dodge-roll) -> Scavenge randomized loot (Common/Rare/Epic/Legendary) into run Backpack -> Extract at mid-level portal OR push to Level Boss. Death forfeits unextracted Backpack loot.
- **Art Style:** Semi-realistic dark fantasy (cold blue stone, warm fire pools, burning weapon trails, realistic proportions; original designs only) using free CC0/CC-BY `.glb` assets in `./assets/`, unified by dramatic torch lighting, shadows, and `FogExp2`. Dropped loot emits rarity light beams (White, Blue, Purple, Gold).
- **Paper-Doll Gear:** Weapons/shields/hats attach directly to character bone sockets; armor slots adjust visual accents/stats.

## Camera & Combat Feel
- **Camera:** Fixed angled `PerspectiveCamera` (low FOV) or `OrthographicCamera` tilted ~45° looking down at the player with smooth follow damping. No camera-rotation thumb needed on mobile.
- **Aiming:** Character faces movement direction by default (or mouse cursor on PC); melee attacks snap toward the nearest enemy within a forward cone on mobile touch.

## Tech Stack & Targets
- **Engine:** Vanilla JavaScript (ES Modules) + Three.js (`0.170.0` via importmap CDN).
- **Build:** Zero build tools, zero npm packages, zero bundlers. Runs natively via GitHub Pages.
- **Platforms:** Locked 60fps target on **iPhone 17 Pro Max (Safari)** and **PC desktop browsers**.
- **Save System:** `localStorage` for permanent Stash, equipped Loadout, and gold.
- **Controls:** Unified input centralized in `controls.js` supporting **Mouse/Keyboard** (PC), **Touch Controls** (iPhone 17 Pro Max landscape: left virtual joystick + right-side action buttons for Attack, Block, Dodge, Interact), and optional **Gamepad API**.

## iOS Safari / Mobile Guardrails
- Use `height: 100dvh`, `touch-action: none`, `user-select: none`, and `-webkit-user-select: none` on the canvas/HUD so swipes never scroll or zoom Safari.
- Respect `env(safe-area-inset-*)` padding so touch buttons and HUD elements never sit behind the Dynamic Island or home indicator.
- Unlock Web Audio API on the first `pointerdown` / `touchend` event (required by iOS Safari).

## Flexible File Structure (Grow as needed)
- Keep all JS modules flat at the repo root—do not create nested `src/` folders unless explicitly asked.
- Keep modules small and focused (under ~300 lines each): split systems (`loot.js`, `inventory.js`, `enemies.js`, `dungeon.js`, `save.js`, `audio.js`, etc.) as needed.
- Reuse existing helpers (`scene`, `camera`, `controls`, `audio`) instead of duplicating logic.
- **Current Files** (always list exact exports so files don't need to be re-read):
  - `index.html` / `styles.css` — canvas, touch buttons, HUD, hero select, "You have fallen" screen, FPS readout, loading screen, importmap, early `window.__errors` capture.
  - `main.js` — loads assets, runs the frame loop, switches between hero select, play and fallen (no exports).
  - `world.js` — `canvas, renderer, scene, camera, heroLight, SCREEN_UP, SCREEN_RIGHT, resize(), lowerResolution(), shakeCamera(amount), updateCamera(dt, target, velocity, snap), updateSelectCamera(dt, target, snap)`
  - `controls.js` — `controls {mode, moveX, moveY, pointerX, pointerY, block}, consume(action), clearPresses(), initControls(canvas), updateControls(dt)`; actions: `attack`, `dodge`, `jump`, `interact`. Gamepad: stick or D-pad moves, A jump/confirm, B or RB dodge, X or RT attack, LB or LT block, Y interact.
  - `heroes.js` — `HEROES` (per-hero stats, `hp`, attacks: `combo`, `dash`, `counter`, `air`; trail colors, cape), `loadHeroes(manager)`; each hero: `{def, root, bones, blades, cape, mixer, current, holding, play(), playHalf(), idle(), update(dt)}`.
  - `player.js` — `player {position, velocity, yaw, state, nearby, hero}, setPlayerHero(hero), updatePlayer(dt)`; states: `move`, `attack`, `dodge`, `block`, `jump`, `knocked`, `dead`.
  - `combat.js` — `foes, vitals, comboMeter, worldTime(dt), hitStop(s), strikeArc(...), strikeCircle(...), nearestFoe(...), hurtHero(damage, x, z, opts), healHero(n), resetVitals(max), updateCombat(dt)`
  - `bestiary.js` — `MONSTERS` (stats and attack timelines for `hollow`, `widow`, `colossus`), `POOL`. Balance numbers live here and in `heroes.js`.
  - `monsters.js` — `loadMonsters(manager), updateMonsters(dt), clearMonsters()`; each foe: `{def, position, hp, state, active, targetable, spawn(), hurt(), parried(), begin(attack)}`.
  - `hazards.js` — `initHazards(), warnCircle(), warnCone(), shockwave(), venomPool(), spit(), eruption(), cancelWarnings(owner), clearHazards(), updateHazards(dt)`
  - `waves.js` — `initWaves(), startWaves(), updateWaves(dt), currentWave()`; also health orbs.
  - `hud.js` — `showNumber(x, y, z, text, kind), setCombo(hits), flashHurt(heavy), showBanner(title, sub), updateHud(dt, vitals, foes)`
  - `select.js` — `isSelecting(), initSelect(heroes, onEnter), openSelect(), updateSelect(dt, snap)`; remembers the last hero in `localStorage` key `ex.hero`.
  - `cape.js` — `Cape(hero, {color, top, length, w0, w1})` with `mesh, reset(), update(dt)` (cloth simulation held to the hero's back).
  - `trail.js` — `initTrails(manager), placeFissure(x, z, size, turn), crackFloor(x, z, size, color), setTrailColors(colors), traceBlades(blades, cutting), updateTrails(dt)`
  - `dungeon.js` — `colliders, interactables, resolveCollisions(pos, radius), buildDungeon(manager, openHeroSelect)`
  - `effects.js` — `initEffects(), addFire(x, y, z, {size, power, offX, offZ, soul}), dust(x, z, dirX, dirZ, amount), sparks(x, y, z, amount, color, force), updateEffects(dt)`
  - `audio.js` — `unlockAudio(), playSound(name)`; names are the keys of `SOUNDS`.
  - `debug.js` — `initDebug(), updateDebug(dt)`; the button always shows live FPS, tap for details.
  - `assets/` — heroes (`knight`, `warden`, `huntress`), monsters (`hollow`, `widow`, `colossus`), `moves.glb` (shared human clips; `m_` ones are monster-only), `widow_moves.glb`, and `.webp` textures. All CC0 or made for this game, see `assets/CREDITS.md`.

## 60 FPS Performance & Guardrails
- **Renderer Caps:** `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))`, `antialias: false`, `powerPreference: 'high-performance'`. Max 1 shadow-casting directional light (`1024x1024` shadow map max) and no heavy post-processing.
- **Zero Loop Allocations:** Reuse `THREE.Vector3`, `THREE.Quaternion`, `THREE.Matrix4`, and `THREE.Box3` outside `requestAnimationFrame`.
- **Instancing & Pooling:** Use `THREE.InstancedMesh` for repeated dungeon walls/tiles/props and object-pool loot beams, projectiles, and hit sparks.
- **Hitboxes:** Use lightweight capsule/AABB hitboxes for combat—never raycast against skinned mesh triangles.
- **Zero External URLs:** Use procedural `CanvasTexture`, Three.js geometries, Web Audio API synthesis, or local `./assets/` files only.
- **Debug Overlay:** Toggleable corner readout (FPS, input mode, `window.onerror` capture).

## Security & Assets
- Never put API keys, tokens, or live external fetch calls in client code.
- Commit static `.glb`/`.mp3` assets locally under `./assets/` (always state credit cost and wait for approval before generating paid assets).

## Bulletproof Token-Saving Rules
1. **Single Atomic Commit to `main`:** Batch all file creations/edits for a prompt into one single commit directly on `main`—no code blocks or diffs in chat.
2. **Read Only What You Edit, Never Guess:** Only inspect the specific file(s) being modified (never scan/grep the whole repo). Check `Current Files` before editing.
3. **Plan Major Features First:** If a request touches 3+ files or adds a core system, output a 3–5 bullet plan first and wait for approval.
4. **Keep File Map Current:** Update `Current Files` in `CLAUDE.md` inside the same commit whenever adding a file or changing exports.
5. **No Unrequested Refactors:** Do not rewrite or reformat working code outside the requested feature.
6. **One-Sentence Replies:** Reply with only a 1-sentence summary of what was committed.
