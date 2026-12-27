import * as THREE from 'three';

// Works on top of the animation clips. It melts one pose into the next so nothing ever pops, puts
// hands and weapons where they belong (clear of the body), and keeps fingers closed on a grip.
// A hold is written from the chest, in the hero's own axes (x: their left, y: up, z: forward):
//   { r: { at, aim, own }, l: { at, aim, own }, both: metres up the shaft for the left hand }
// `own` is how much of the clip's own hand motion is kept, so held arms still swing a little; `nudge` shifts it.

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), t = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Vector3();
const u = new THREE.Vector3(), v = new THREE.Vector3(), aim = new THREE.Vector3(), chest = new THREE.Vector3(), spot = new THREE.Vector3();
const q = new THREE.Quaternion(), r = new THREE.Quaternion(), w = new THREE.Quaternion(), face = new THREE.Quaternion(), IDENTITY = new THREE.Quaternion();
const FINGER = /^(index|middle|ring|pinky|thumb)/;
// The body as a few capsules: from bone, to bone, thickness, and how far past the second bone it runs.
const BODY = [['pelvis', 'spine_02', 0.14], ['spine_02', 'neck_01', 0.14], ['neck_01', 'Head', 0.115, 0.2], ['thigh_l', 'calf_l', 0.085], ['thigh_r', 'calf_r', 0.085], ['calf_l', 'foot_l', 0.06], ['calf_r', 'foot_r', 0.06]];
const P0 = new THREE.Vector3(), P1 = new THREE.Vector3(), grip = new THREE.Vector3(), d1 = new THREE.Vector3(), d2 = new THREE.Vector3(), gap = new THREE.Vector3(), axis = new THREE.Vector3(), near1 = new THREE.Vector3(), near2 = new THREE.Vector3();
const ease = (x) => x * x * (3 - 2 * x);

/** Turns a bone in world space, whatever its parents are doing. */
function turnWorld(bone, delta) {
  bone.getWorldQuaternion(q); bone.parent.getWorldQuaternion(r).invert();
  bone.quaternion.copy(r.multiply(w.copy(delta)).multiply(q)); bone.updateWorldMatrix(false, true);
}

/** Melts the pose bones had last frame into the one a new clip gives them. Unlike cross-fading, it can be cut short at any moment without a jolt. */
export class Melt {
  constructor(bones) { this.left = 0; this.span = 1; this.fresh = false; this.bones = bones.map((bone) => ({ bone, was: bone.quaternion.clone(), off: new THREE.Quaternion(), at: bone.position.clone(), gap: new THREE.Vector3(), raw: bone.quaternion.clone(), rawAt: bone.position.clone() })); this.touched = false; }
  /** Undoes this frame's adjustments. The mixer only writes a bone when its clip moves, so without this they would pile up. */
  restore() { if (!this.touched) return; this.touched = false; for (const k of this.bones) { k.bone.quaternion.copy(k.raw); k.bone.position.copy(k.rawAt); } }
  /** Remembers the pose exactly as the clips made it. */
  keep() { this.touched = true; for (const k of this.bones) { k.raw.copy(k.bone.quaternion); k.rawAt.copy(k.bone.position); } }
  change(fade) { this.span = this.left = fade; this.fresh = fade > 0; }
  solve(dt) {
    if (this.fresh) { // measure how far the old pose is from the new one, then let that gap close
      this.fresh = false; for (const k of this.bones) { k.off.copy(k.bone.quaternion).invert().multiply(k.was); k.gap.subVectors(k.at, k.bone.position); }
    }
    if (this.left > 0) {
      const share = ease(Math.max(0, this.left / this.span)); this.left -= dt;
      for (const k of this.bones) { k.bone.quaternion.multiply(q.copy(IDENTITY).slerp(k.off, share)); k.bone.position.addScaledVector(k.gap, share); }
    }
    for (const k of this.bones) { k.was.copy(k.bone.quaternion); k.at.copy(k.bone.position); }
  }
}

export class Rig {
  /** `fist` holds a closed-hand rotation for each finger bone; `upper` tests which half a bone is in. */
  constructor(hero, upper, fist) {
    this.hero = hero; this.fist = [];
    const bones = Object.values(hero.bones);
    this.upper = new Melt(bones.filter((k) => upper.test(k.name))); this.lower = new Melt(bones.filter((k) => !upper.test(k.name)));
    for (const k of bones) if (FINGER.test(k.name) && fist[k.name]) this.fist.push({ bone: k, side: k.name.slice(-1), turn: fist[k.name] });
    this.upright = hero.bones.spine_03.getWorldQuaternion(new THREE.Quaternion()).invert();
    this.arms = {};
    for (const s of ['r', 'l']) {
      const hand = hero.bones[`hand_${s}`], x = s === 'r' ? -1 : 1;
      // Where a grip sits in the palm, and which way a held shaft points, both in hand space at rest.
      const palm = hand.worldToLocal(new THREE.Vector3(x * 0.82, 1.39, hand.getWorldPosition(a).z)), shaft = new THREE.Vector3(0, 0, 1).applyQuaternion(hand.getWorldQuaternion(q).invert());
      this.arms[s] = { x, shoulder: hero.bones[`upperarm_${s}`], elbow: hero.bones[`lowerarm_${s}`], hand, palm, shaft, scale: hand.getWorldScale(b).x };
    }
  }

  /** The next pose is a new clip: remember to melt into it over `fade` seconds. */
  change(half, fade) { this[half].change(fade); }

  restore() { this.upper.restore(); this.lower.restore(); }

  /** Bends one arm so its palm lands on `target`, with whatever it holds pointing along `dir`. */
  reach(arm, target, dir) {
    for (let pass = 0; pass < 2; pass++) {
      arm.shoulder.getWorldPosition(a); arm.elbow.getWorldPosition(b); arm.hand.getWorldPosition(c);
      t.copy(arm.palm).multiplyScalar(arm.scale).applyQuaternion(arm.hand.getWorldQuaternion(q)); t.subVectors(target, t);
      const upper = a.distanceTo(b), lower = b.distanceTo(c), far = Math.min(a.distanceTo(t), (upper + lower) * 0.985); n.subVectors(t, a).normalize(); t.copy(a).addScaledVector(n, far);
      // The elbow keeps the side it was on, nudged down and away from the ribs.
      p.set(arm.x * 0.55, -0.8, -0.45).applyQuaternion(face).multiplyScalar(0.7).add(u.subVectors(b, a).normalize().multiplyScalar(0.5)); p.addScaledVector(n, -p.dot(n)).normalize();
      const cos = THREE.MathUtils.clamp((upper * upper + far * far - lower * lower) / (2 * upper * far), -1, 1); e.copy(a).addScaledVector(n, cos * upper).addScaledVector(p, Math.sqrt(1 - cos * cos) * upper);
      turnWorld(arm.shoulder, q.setFromUnitVectors(u.subVectors(b, a).normalize(), v.subVectors(e, a).normalize()).clone());
      arm.elbow.getWorldPosition(b); arm.hand.getWorldPosition(c);
      turnWorld(arm.elbow, q.setFromUnitVectors(u.subVectors(c, b).normalize(), v.subVectors(t, b).normalize()).clone());
      if (dir) { u.copy(arm.shaft).applyQuaternion(arm.hand.getWorldQuaternion(q)); turnWorld(arm.hand, q.setFromUnitVectors(u, dir).clone()); }
    }
  }

  /** Turns a weapon in the hand just enough that no part of it passes through the body or the floor. */
  clear(blade, tail) {
    const { hero } = this, { bone } = blade;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      for (let i = 0; i <= BODY.length; i++) {
        grip.copy(blade.grip).applyMatrix4(bone.matrixWorld); P1.copy(blade.tip).applyMatrix4(bone.matrixWorld); bone.getWorldPosition(c); d1.subVectors(P1, grip).normalize(); P0.copy(tail ? grip : c).addScaledVector(d1, -tail); d1.subVectors(P1, P0);
        let depth;
        if (i < BODY.length) {
          const [from, to, thick, past = 0] = BODY[i]; hero.bones[from].getWorldPosition(a); hero.bones[to].getWorldPosition(b); d2.subVectors(b, a); if (past) { d2.addScaledVector(gap.copy(d2).normalize(), past); }
          // Closest points between the weapon and this limb.
          gap.subVectors(P0, a); const A = d1.dot(d1), E = d2.dot(d2), F = d2.dot(gap), C = d1.dot(gap), B = d1.dot(d2), den = A * E - B * B;
          let s = den > 1e-6 ? THREE.MathUtils.clamp((B * F - C * E) / den, 0, 1) : 0, k = (B * s + F) / E; if (k < 0 || k > 1) { k = THREE.MathUtils.clamp(k, 0, 1); s = THREE.MathUtils.clamp((B * k - C) / A, 0, 1); }
          near1.copy(P0).addScaledVector(d1, s); near2.copy(a).addScaledVector(d2, k); gap.subVectors(near1, near2); const far = gap.length(); depth = thick - far; if (depth <= 0.002 || far < 1e-4) continue;
          gap.divideScalar(far); depth *= Math.min(1, far / (thick * 0.3)); // eases to nothing dead centre, so a blade never snaps from one side to the other
        } else { near1.copy(P1.y < P0.y ? P1 : P0); depth = 0.03 - near1.y; if (depth <= 0) continue; gap.set(0, 1, 0); }
        near1.sub(c); const arm = near1.length(); if (arm < 0.16) continue;
        axis.crossVectors(near1, gap); const lever = axis.length(); if (lever < 1e-4) continue; axis.divideScalar(lever);
        turnWorld(bone, q.setFromAxisAngle(axis, Math.min(0.7, depth / (lever / 1))).clone()); moved = true;
      }
      if (!moved) return;
    }
  }

  place(hold) {
    const { hero, arms } = this; hero.root.getWorldQuaternion(face); hero.bones.spine_03.getWorldPosition(chest);
    if (hold.tucked) hero.bones.spine_03.getWorldQuaternion(face).multiply(this.upright); // in a roll, arms and blades turn over with the body
    for (const s of ['r', 'l']) {
      const h = hold[s]; if (!h) continue; const arm = arms[s];
      spot.fromArray(h.at).applyQuaternion(face).add(chest); if (h.aim) aim.fromArray(h.aim).normalize().applyQuaternion(face);
      if (h.own) { u.copy(arm.palm); arm.hand.localToWorld(u); spot.lerp(u, h.own); }
      if (h.nudge) spot.add(u.fromArray(h.nudge).applyQuaternion(face));
      if (!h.aim) aim.copy(arm.shaft).applyQuaternion(arm.hand.getWorldQuaternion(q)); // keep pointing the way the clip does
      this.reach(arm, spot, aim);
    }
    if (hold.both === undefined) return;
    const { r: right, l: left } = arms; aim.copy(right.shaft).applyQuaternion(right.hand.getWorldQuaternion(q)); spot.copy(right.palm); right.hand.localToWorld(spot).addScaledVector(aim, hold.both);
    this.reach(left, spot, aim);
  }

  /** Call right after the clips have posed the bones. */
  solve(dt, hold, closed) {
    this.upper.keep(); this.lower.keep();
    for (const f of this.fist) if (closed.includes(f.side) || (hold && hold.both !== undefined)) f.bone.quaternion.copy(f.turn);
    if (hold) { this.hero.root.updateMatrixWorld(true); this.place(hold); }
    this.lower.solve(dt); this.upper.solve(dt);
    this.hero.root.updateMatrixWorld(true); if (!hold || !hold.tucked) for (const k of this.hero.blades) this.clear(k, k.tail || 0);
  }
}
