// Where feet can go: the rooms' floors, and the things standing on them.

/** Boxes nobody can enter: { minX, maxX, minZ, maxZ, on } */
export const colliders = [];
/** Rooms, corridors and bridges you can stand on. `r` makes a round one. */
export const floors = [];
/** Things with an Interact prompt: { x, z, range, label (or a function), use(), on } */
export const interactables = [];

export function addCollider(x, z, hx, hz) { const c = { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz, on: true }; colliders.push(c); return c; }
export function addFloor(minX, maxX, minZ, maxZ) { floors.push({ minX, maxX, minZ, maxZ, r: 0 }); }
export function addRoundFloor(x, z, r) { floors.push({ minX: x, maxX: x, minZ: z, maxZ: z, r }); }

/** Chasms: { minX, maxX, z0, z1, bridges: [x, ...] }. Monsters use these to find a way across. */
const gaps = [];
export function addGap(minX, maxX, z0, z1, bridges) { gaps.push({ minX, maxX, z0, z1, bridges }); }
/** If a chasm lies between two points, sets `out` to the next place to walk to and returns true. */
export function detour(from, to, out) {
  for (const g of gaps) {
    if (from.x < g.minX || from.x > g.maxX || (from.z < g.z0 && to.z < g.z0) || (from.z > g.z1 && to.z > g.z1)) continue;
    let bx = g.bridges[0]; for (const b of g.bridges) if (Math.abs(b - from.x) < Math.abs(bx - from.x)) bx = b;
    const crossing = from.z > g.z0 - 0.7 && from.z < g.z1 + 0.7;
    if (Math.abs(from.x - bx) > 0.8 && !crossing) out.set(bx, 0, from.z); else out.set(bx, 0, to.z);
    return true;
  }
  return false;
}

const best = { x: 0, z: 0, d: 0 };
/** Moves `pos` to the nearest spot that is on some floor. */
function keepOnFloor(pos, radius) {
  best.d = Infinity;
  for (let i = 0; i < floors.length; i++) {
    const f = floors[i]; let x, z;
    if (f.r) {
      const dx = pos.x - f.minX, dz = pos.z - f.minZ, d = Math.hypot(dx, dz), R = f.r - radius;
      if (d <= R) return;
      x = f.minX + dx / d * R; z = f.minZ + dz / d * R;
    } else {
      x = Math.max(f.minX + radius, Math.min(f.maxX - radius, pos.x)); z = Math.max(f.minZ + radius, Math.min(f.maxZ - radius, pos.z));
      if (x === pos.x && z === pos.z) return;
    }
    const d = (x - pos.x) ** 2 + (z - pos.z) ** 2;
    if (d < best.d) { best.d = d; best.x = x; best.z = z; }
  }
  if (best.d < Infinity) { pos.x = best.x; pos.z = best.z; }
}

/** Pushes a circle out of every wall and prop. Edits `pos` in place. */
export function resolveCollisions(pos, radius) {
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (!c.on || pos.x < c.minX - 2 || pos.x > c.maxX + 2 || pos.z < c.minZ - 2 || pos.z > c.maxZ + 2) continue;
    const nx = Math.max(c.minX, Math.min(pos.x, c.maxX)), nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
    const dx = pos.x - nx, dz = pos.z - nz, d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2), push = (radius - d) / d;
      pos.x += dx * push; pos.z += dz * push;
    } else { // centre is inside the box: leave by the nearest side
      const l = pos.x - c.minX, r = c.maxX - pos.x, n = pos.z - c.minZ, s = c.maxZ - pos.z, m = Math.min(l, r, n, s);
      if (m === l) pos.x = c.minX - radius; else if (m === r) pos.x = c.maxX + radius;
      else if (m === n) pos.z = c.minZ - radius; else pos.z = c.maxZ + radius;
    }
  }
  keepOnFloor(pos, radius);
}
