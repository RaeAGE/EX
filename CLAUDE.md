# Project Rules & Architecture — Top-Down Isometric PvE Extraction Action RPG

## Game Concept & Core Loop
- **Genre:** Offline Top-Down Isometric PvE Extraction Action RPG (Hades / Diablo / Dark and Darker inspired).
- **Loop:** Camp (permanent Stash & Loadout via `localStorage`) -> Pick one of five stages and a tier (1 to 5) on the map -> Three waves (real-time melee/ranged combat, block, dodge-roll) -> Scavenge randomized loot (Common/Rare/Epic/Legendary) into run Backpack -> Lull: extract by portal OR light the bowl and fight the stage's boss, then go home or walk on to the next stage. The Colossus is the final boss and shrugs off heroes below his combat rank. Death forfeits unextracted Backpack loot.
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
  - `menus.css` — fonts, icons, station frames and surfaces, all menu layouts, and the look of the HUD, touch buttons and hero cards.
  - `index.html` / `styles.css` — canvas, touch buttons, HUD, hero select, `#panel` menus, `#fx` spark layer, `#fade`, "You have fallen" screen, sound/pause/FPS buttons, loading screen, importmap, early `window.__errors` capture.
  - `main.js` — loads assets, runs the frame loop; menus pause the world (no exports).
  - `game.js` — the loop between refuge and crypt: `initGame(heroes), openStation(name), enterRefuge(hero), pause(), updateGame(dt)`; banks or loses the pack, XP, fatigue, hero switching.
  - `save.js` — `save, loadSave(), writeSave(), heroSave(id), addXp(id, n), xpNeeded(level), applyFatigue(id, areas, died), isTired(id), canPay(cost), pay(cost), stationCost(n), weaponCost(n), weaponCap(), packSize(), stashSize(), flaskCount(), flaskHeal()`, constants `HERO_IDS, MATERIALS, STATIONS, MAX_LEVEL, MAX_WEAPON, MAX_STATION, TIRED`; `localStorage` key `ex.save`.
  - `items.js` — `RARITY, ABILITIES, NAMES, SLOT_NAMES, STAT_TEXT, rollRarity(luck), forgeItem(depth, rarity, {slot, ability, favour}), spoilOdds(stage, tier), bossItem(stage, tier, depth), owns(ability), heroStats(def, id), combatRank(def, id), TITLES, titleOf(rank)`. Drop odds live here. Abilities with `boss: true` drop only from the boss whose `spoils` lists them.
  - `stages.js` — `STAGES` (boss, waves, favoured gear and danger of each stage), `OMENS` (what is different today), `MAX_TIER, NUMERALS, danger(stage, tier), rankNeeded(stage, tier), isOpen(stage), topTier(stage), omenOf(stage), drawWaves(stage), whoLives(stage)`. Progress is `save.stages` (best tier beaten per stage).
  - `layouts.js` — `buildLayouts(), setLayout(stage)` (three sets of ruins per stage, one shown per visit).
  - `loot.js` — `pack, emptyPack(), initLoot(), dropMaterials(x, z, bag), dropLife(x, z, n), dropGear(x, z, item), dropFrom(foe, depth, {favour, luck, bags}), clearLoot(), updateLoot(dt)`
  - `blessings.js` — `BLESSINGS, threeBlessings(taken)` (run-long gifts from chests).
  - `abilities.js` — `initAbilities(), setAbilities(set, power), hasAbility(id), onDodge(x, z), onSlain(foe), updateAbilities(dt), restAbilities()`
  - `run.js` — one trip: `run` (`phase`: walk, waves, lull, boss, won), `duel` (the boss being fought and the light on him), `initRun(notify), startRun(stage, tier), endRun(), drinkFlask(), updateRun(dt), refreshRunHud()`.
  - `views.js` — `VIEWS` (HTML for each menu), `itemCard(it, against), portrait(id), heroDef(id), esc(s)`
  - `icons.js` — `icon(name, cls), itemIcon(it), slotIcon(slot), SKILL_ICONS`; the sheet order is in `ORDER`.
  - `uifx.js` — `burst(from, color, n, force, kind), shake(el), pop(el), countUp(el, to, ms, tick), sequence(steps), stopSequence(), updateFx(dt)`
  - `panels.js` — `isPanelOpen(), isStation(), initPanels(callbacks), openPanel(name, data), closePanel(), updatePanel(dt)`; views: `descend, forge, vault, shrine, hearth, blessing, result, pause, settings`. The gamepad highlight is the `.hot` class.
  - `ground.js` — `colliders, floors, interactables, addCollider(), addFloor(), addRoundFloor(), addGap(), detour(from, to, out), resolveCollisions(pos, radius)`
  - `kit.js` — building pieces: `loadKit(manager), beginArea(x, z, reach), endArea(), areaGroup(), cullAreas(), put(), block(), paving(), roundPaving(), seal(), wall(), parapet(), pillar(), brazier(), banner(), pile(), candles(), prop(name), subArea(), backTo(group), rnd(), Q, areas, materials, textures`
  - `hideout.js` — furnishings, tents, rugs, string lights, trophies and hoard: `HEARTH, CORNERS, TROPHIES, rug(...), furnish(tier), dressHideout()`
  - `training.js` — `buildYard(), updateYard(dt, home)` (straw dummies you can hit).
  - `pet.js` — `loadPet(manager), updatePet(dt, home)` (Biscuit the fox).
  - `talk.js` — `lineFor(id, hero, save)` (what resting heroes say).
  - `refuge.js` — home base stations: `REST_SPOTS, START, buildRefuge(open), dressRefuge(), updateRefuge(dt)`
  - `crypt.js` — the five areas: `AREAS` (with `start, chest, portal, altar` spots), `areaAt(x, z, margin), buildCrypt(), updateCrypt(dt, x, z), openAllGates()`
  - `fixtures.js` — `Portal, Gate, Chest, Altar` (the bowl that wakes a boss)
  - `world.js` — `canvas, renderer, scene, camera, heroLight, viewFocus, SCREEN_UP, SCREEN_RIGHT, resize(), lowerResolution(), setPull(k), setWarmth(k), updateShowcase(dt, target, share), shakeCamera(amount), updateCamera(dt, target, velocity, snap), updateSelectCamera(dt, target, snap)`
  - `controls.js` — `controls {mode, moveX, moveY, pointerX, pointerY, block, magic, pad}, consume(action), clearPresses(), initControls(canvas), updateControls(dt)`; actions: `attack`, `dodge`, `jump`, `interact`, `flask`, `back`, `cancel`, `spell1..3`. Gamepad: stick or D-pad moves, A jump/confirm, B or RB dodge (B alone goes back in menus), X or RT attack, LT block (LB too, except for the mage), LB held with X, Y or B casts, Y interact, stick click flask, Start pause or sound menu.
  - `heroes.js` — `HEROES` (per-hero stats, `hp`, attacks: `combo`, `casts` (the mage's ranged combo), `dash`, `counter`, `air`; `holds`, trail colors, cape), `loadHeroes(manager)`; each hero: `{def, root, bones, blades, muzzle, cape, mixer, current, clip, rig, play(), playHalf(), idle(), update(dt)}`. The mage's id is still `huntress`.
  - `rig.js` — `Melt(bones)` (blends any pose into the next: `change(fade), restore(), keep(), solve(dt)`), `Rig(hero, upper, fist)` (hand placement from `holds`, closed grips, and keeping weapons out of the body and floor).
  - `spells.js` — `SPELLS, mana, initSpells(), resetMana(on), clearSpells(), beginSpell(i), castSpell(id, x, z, yaw), fireBolt(x, y, z, yaw, blow), updateSpells(dt)`
  - `tips.js` — `tip(id), updateTips(dt)`; `hushTip()`; ids `flask, empty, spells, mana, bowl, close`, each shown once ever.
  - `player.js` — `player {position, velocity, yaw, state, nearby, hero}, setPlayerHero(hero), applyGear(hero), movePlayer(x, z, yaw), updatePlayer(dt)`; states: `move`, `attack`, `dodge`, `block`, `jump`, `knocked`, `dead`.
  - `combat.js` — `foes, vitals, might, hooks, comboMeter, worldTime(dt), hitStop(s), strikeFoe(...), strikeArc(...), strikeCircle(...), wound(foe, n, ...), woundCircle(...), nearestFoe(...), hurtHero(damage, x, z, opts), healHero(n, quiet), resetVitals(max), updateCombat(dt)`
  - `bestiary.js` — `MONSTERS` (stats and attack timelines for `hollow, widow, archer, guard, bomber, necro, hound, serpent, drake, crow, digger, maw, wretch`, plus the bosses), `POOL`. Balance numbers live here, in `bosses.js` and in `heroes.js`.
  - `bosses.js` — `BOSSES`: `cavalier, weaver, abbot, ashmother, colossus` with `phases`, `says`, `tint`; attacks may have `phase`, `behind`, `stalk` (leaves the field and lands on the hero) or `chain`.
  - `bosscraft.js` — `CRAFT` (boss attack events: call, lances, web, toll, surge, pull, closing, ember), `ARRIVALS`, `rideOut(...), makeLances(), clearCraft(), updateCraft(dt)`.
  - `haunt.js` — `haunt(material, uniforms, edge)` (edge light, hit flash, ice and dissolve on monsters).
  - `monsters.js` — `loadMonsters(manager), spawnFoe(kind, x, z, power, {trait, health, minion}), setAggression(n, tough, pace, size), updateMonsters(dt), clearMonsters()`; each foe: `{def, position, hp, state, trait, phase, active, targetable, spawn(), hurt(), parried(), freeze(), begin(attack)}`.
  - `brains.js` — `TRAITS` (elites), `ENTRY` (arrivals), `SPECIAL` (attack events beyond swinging), `remember(x, z), forgetGraves()`
  - `hazards.js` — `initHazards(), warnCircle(), warnCone(), warnLine(), shockwave(), flourish(), column(), blast(), shoot(), venomPool(), webPool(), spit(), eruption(), cancelWarnings(owner), clearHazards(), updateHazards(dt)`
  - `hud.js` — `showNumber(x, y, z, text, kind), setCombo(hits), flashHurt(heavy), showBanner(title, sub), showToast(text, color), setRunHud(run, pack, place, tier), updateManaHud(mana, spells), say(id, name, line, x, y, z, seen), hushAll(), updateHud(dt, vitals, foes)`
  - `select.js` — `isSelecting(), initSelect(heroes, onEnter), openSelect(), updateSelect(dt, snap)`
  - `cape.js` — `Cape(hero, {color, top, length, w0, w1})` with `mesh, reset(), update(dt)` (cloth simulation held to the hero's back).
  - `trail.js` — `initTrails(manager), placeFissure(x, z, size, turn), crackFloor(x, z, size, color), setTrailColors(colors), traceBlades(blades, cutting), updateTrails(dt)`
  - `effects.js` — `initEffects(), addFire(x, y, z, {size, power, range, offX, offZ, soul}), lookOf(soul), dust(x, z, dirX, dirZ, amount), sparks(x, y, z, amount, color, force), flameJet(...), mote(x, y, z, color, size), updateEffects(dt)`; seven real lights are shared by the nearest fires.
  - `audio.js` — `unlockAudio(), playSound(name, loud), setVolume(kind, n), volumeOf(kind), VOLUMES, musicBus()`; kinds `music`, `effects` (0 to 10, saved in `ex.volume`). Recordings are named in `soundbank.js`; the rest are synthesised in `SOUNDS`.
  - `soundbank.js` — `BANK` (generated: where each recording sits in `assets/sounds.mp3`). Blow sounds are `hit_` + weapon (`great, blade, staff`), `burn`, and `on_` + the monster's `feel` (`bone, flesh, armor, stone`).
  - `music.js` — `setMood(name, heat), updateMusic()`; moods: `refuge, crypt, fight, boss, victory`.
  - `debug.js` — `initDebug(), updateDebug(dt)`; the button always shows live FPS, tap for details.
  - `assets/` — heroes (`knight, warden, huntress`), one `.glb` per monster, `props.glb`, `home.glb` (furniture, trophies), `staff.glb`, `spells.webp`, `sounds.mp3`, `fox.glb`, `icons.webp`, `portrait_*.webp`, `boss_*.webp` (faces on the map), `ui_*.webp` (menu frames and surfaces), `font_*.woff2`, `moves.glb` and `more_moves.glb` (shared human clips; `m_` monster-only, `h_` hero-only), `widow_moves.glb`, and `.webp` textures. All CC0 or made for this game, see `assets/CREDITS.md`.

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
