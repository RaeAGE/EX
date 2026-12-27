import { foes } from './combat.js';
import { addCollider } from './ground.js';
import { sparks, dust } from './effects.js';
import { areaGroup, prop } from './kit.js';
import { MONSTERS } from './bestiary.js';
import { playSound } from './audio.js';

// Straw dummies in the refuge. They take blows like any foe, so a new weapon can be tried at home.
const YARD = [[8.4, 0.9, 1.1], [10.3, 2.1, 0.4], [7.6, 3.2, 1.7]], dummies = [];

class Dummy {
  constructor(x, z, yaw) {
    this.kind = 'dummy'; this.def = { ...MONSTERS.hollow, name: 'Straw dummy', radius: 0.36, height: 1.8, boss: false, mini: false }; this.x = x; this.z = z; this.yaw = yaw;
    this.root = prop('dummy'); this.root.position.set(x, 0, z); this.root.rotation.order = 'YXZ'; areaGroup().add(this.root); this.position = this.root.position;
    Object.assign(this, { active: false, targetable: false, hp: 1, maxHp: 1, state: 'off', fuse: 0, frozen: 0, lean: 0, swing: 0, axis: 0 }); addCollider(x, z, 0.24, 0.24); foes.push(this);
  }
  hurt(amount, dirX, dirZ, knock) { this.axis = Math.atan2(dirX, dirZ) - this.yaw; this.swing += 2.4 + knock * 0.5; dust(this.x, this.z, dirX, dirZ, 2); sparks(this.x, 1.1, this.z, 6, 0xd8a850, 3); playSound('tick'); return 'hit'; }
  update() {} set() {} parried() {} freeze() {} die() {}
  sway(dt) { this.swing += (-this.lean * 90 - this.swing * 5) * dt; this.lean += this.swing * dt; this.root.rotation.set(Math.cos(this.axis) * this.lean, this.yaw, -Math.sin(this.axis) * this.lean); }
}
export function buildYard() { for (const d of YARD) dummies.push(new Dummy(...d)); }
export function updateYard(dt, home) { for (const d of dummies) { d.targetable = home; d.root.visible = home; if (home) d.sway(dt); } }
