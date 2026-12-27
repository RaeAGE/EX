// Everything that outlives a run: heroes, gear, materials and the refuge. Kept in localStorage.
const KEY = 'ex.save', VERSION = 1;
export const HERO_IDS = ['knight', 'warden', 'huntress'];
export const MATERIALS = {
  iron: { name: 'Iron', color: '#a9b4c4' }, stone: { name: 'Gravestone', color: '#7f93b5' },
  ember: { name: 'Ember', color: '#ff8a3a' }, heart: { name: 'Dread Heart', color: '#4fe39a' },
};
export const MAX_LEVEL = 20, MAX_WEAPON = 10, TIRED = 60;

const freshHero = () => ({ level: 1, xp: 0, points: 0, skills: { might: 0, vigor: 0, cunning: 0, haste: 0 }, fatigue: 0, weapon: 0, gear: { weapon: null, armor: null, relic: null } });
const fresh = () => ({
  version: VERSION, active: 'knight', stage: 0, tier: 1, stages: [0, 0, 0, 0, 0], luck: [0, 0, 0, 0, 0], runs: 0, extracted: 0, slain: 0, bossKills: 0, hauled: 0, kills: {}, trophies: [], tips: {},
  bag: { iron: 0, stone: 0, ember: 0, heart: 0 }, stash: [], base: { forge: 1, vault: 1, shrine: 1, hearth: 1 },
  heroes: Object.fromEntries(HERO_IDS.map((id) => [id, freshHero()])),
});

export let save = fresh();

/** Fills gaps so saves from older versions keep working. */
function mend(have, want) {
  if (have === null || typeof have !== 'object' || Array.isArray(want)) return Array.isArray(want) && !Array.isArray(have) ? want : have ?? want;
  for (const k of Object.keys(want)) have[k] = want[k] !== null && typeof want[k] === 'object' ? mend(have[k] ?? want[k], want[k]) : have[k] ?? want[k];
  return have;
}
export function loadSave() {
  try { const raw = JSON.parse(localStorage.getItem(KEY)); if (raw && raw.version === VERSION) { if (!raw.stages && raw.bossKills) raw.stages = [1, 1, 1, 1, 0]; save = mend(raw, fresh()); } } catch { /* private browsing or a damaged save: start fresh */ }
}
export function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* storage full or blocked */ } }

export const heroSave = (id = save.active) => save.heroes[id];
/** XP needed to go from `level` to the next. Steep on purpose. */
export const xpNeeded = (level) => Math.round(150 * level ** 1.7);

/** Returns how many levels were gained. */
export function addXp(id, amount) {
  const h = save.heroes[id]; let gained = 0;
  if (h.level >= MAX_LEVEL) return 0;
  h.xp += Math.round(amount);
  while (h.level < MAX_LEVEL && h.xp >= xpNeeded(h.level)) { h.xp -= xpNeeded(h.level); h.level++; h.points++; gained++; }
  if (h.level >= MAX_LEVEL) h.xp = 0;
  return gained;
}

/** The hero who ran gets tired; the two who stayed home recover. */
export function applyFatigue(id, areas, died) {
  for (const k of HERO_IDS) {
    const h = save.heroes[k];
    h.fatigue = k === id ? Math.min(100, h.fatigue + 14 + areas * 5 + (died ? 14 : 0)) : Math.max(0, h.fatigue - 24 - save.base.hearth * 8);
  }
}
export const isTired = (id) => save.heroes[id].fatigue >= TIRED;

// ---- the refuge ----
export const STATIONS = {
  forge: { name: 'The Forge', blurb: (n) => `Weapons can be reforged up to +${n * 2}`, next: (n) => `Raises the limit to +${n * 2}` },
  vault: { name: 'The Vault', blurb: (n) => `Carry ${packSize(n)} finds. Store ${stashSize(n)}`, next: (n) => `Carry ${packSize(n)} finds. Store ${stashSize(n)}` },
  shrine: { name: 'The Soul Shrine', blurb: (n) => `${flaskCount(n)} flasks a run, each healing ${flaskHeal(n)}%`, next: (n) => `${flaskCount(n)} flasks a run, each healing ${flaskHeal(n)}%` },
  hearth: { name: 'The Hearth', blurb: (n) => `Resting heroes recover ${24 + n * 8} fatigue each run`, next: (n) => `Resting heroes recover ${24 + n * 8} fatigue each run` },
};
export const packSize = (n = save.base.vault) => 2 + n;
export const stashSize = (n = save.base.vault) => 8 + n * 6;
export const flaskCount = (n = save.base.shrine) => 1 + Math.ceil(n / 2);
export const flaskHeal = (n = save.base.shrine) => 28 + n * 4;
export const weaponCap = () => save.base.forge * 2;
export const MAX_STATION = 5;

export const stationCost = (n) => ({ stone: Math.round(14 * n ** 1.6), iron: Math.round(6 * n ** 1.4), ember: n > 1 ? (n - 1) * 3 : 0, heart: n > 3 ? n - 3 : 0 });
export const weaponCost = (n) => ({ iron: Math.round(10 * (n + 1) ** 1.45), ember: n >= 2 ? Math.round((n - 1) * 1.7) : 0, heart: n >= 6 ? n - 5 : 0 });

export const canPay = (cost) => Object.entries(cost).every(([k, n]) => save.bag[k] >= n);
export function pay(cost) { if (!canPay(cost)) return false; for (const [k, n] of Object.entries(cost)) save.bag[k] -= n; return true; }
