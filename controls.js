// Unified input: keyboard + mouse, touch, and gamepad all write to one `controls` object.
export const controls = {
  mode: 'keyboard',            // 'keyboard' | 'touch' | 'gamepad'
  moveX: 0, moveY: 0,          // screen space: +x right, +y up, length 0..1
  pointerX: 0, pointerY: 0,    // mouse position in clip space, for aiming
  block: false,
  magic: false,                // true while the hero has spells: LB then picks spells instead of blocking
  pad: null,                   // the gamepad's state this frame, for menus
};

const BUFFER = 0.24;           // seconds a tap is remembered, so early presses still count
const queued = { attack: 0, dodge: 0, jump: 0, interact: 0, flask: 0, back: 0, cancel: 0, spell1: 0, spell2: 0, spell3: 0 };
const keys = new Set();
const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
const padPrev = [];
let padX = 0, padY = 0, mouseBlock = false, touchBlock = false, els;

function press(action) { queued[action] = BUFFER; }

/** True once per press; clears it. */
export function consume(action) {
  if (queued[action] <= 0) return false;
  queued[action] = 0;
  return true;
}

/** Forgets presses that haven't been used, so one tap can't act on two screens. */
export function clearPresses() { for (const k in queued) queued[k] = 0; }

function setMode(mode) {
  if (controls.mode === mode) return;
  controls.mode = mode;
  document.body.classList.toggle('pad', mode === 'gamepad');
  els.touch.hidden = mode !== 'touch';
  if (mode === 'touch') els.keys.hidden = true;
}

function releaseAll() {
  keys.clear(); mouseBlock = touchBlock = false;
  stick.id = null; stick.x = stick.y = 0;
  els.stick.style.cssText = ''; els.knob.style.transform = '';
  document.querySelectorAll('.act.down').forEach((b) => b.classList.remove('down'));
}

function moveStick(e) {
  const R = 52;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
  const len = Math.hypot(dx, dy);
  if (len > R) { dx *= R / len; dy *= R / len; }
  els.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  const dead = len < 7;
  stick.x = dead ? 0 : dx / R;
  stick.y = dead ? 0 : -dy / R;
}

function bindButton(id, down, up) {
  const el = document.getElementById(id);
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    el.classList.add('down'); down();
  });
  const end = () => { el.classList.remove('down'); if (up) up(); };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

export function initControls(canvas) {
  els = {};
  for (const id of ['touch', 'stick', 'knob', 'keys']) els[id] = document.getElementById(id);
  if (matchMedia('(pointer: coarse)').matches) setMode('touch'); else els.keys.hidden = false;

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    setMode('keyboard');
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space') press('jump');
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') press('dodge');
    if (e.code === 'KeyJ') press('attack');
    if (e.code === 'KeyE' || e.code === 'Enter') press('interact');
    if (e.code === 'KeyQ') press('flask');
    if (/^Digit[123]$/.test(e.code)) press(`spell${e.code.slice(5)}`);
    if (e.code === 'Escape') press('back');
    if (e.code === 'KeyF' && document.fullscreenEnabled) {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      setMode('keyboard');
      if (e.button === 0) press('attack');
      if (e.button === 2) mouseBlock = true;
      return;
    }
    e.preventDefault();
    setMode('touch');
    if (stick.id !== null || e.clientX > innerWidth * 0.5) return;
    // Floating stick: it re-centres under the thumb.
    stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY;
    els.stick.style.cssText = `left:${e.clientX - 64}px;top:${e.clientY - 64}px;bottom:auto`;
    canvas.setPointerCapture(e.pointerId);
    moveStick(e);
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      controls.pointerX = (e.clientX / innerWidth) * 2 - 1;
      controls.pointerY = 1 - (e.clientY / innerHeight) * 2;
    } else if (e.pointerId === stick.id) moveStick(e);
  });
  const end = (e) => {
    if (e.pointerType === 'mouse') { if (e.button === 2) mouseBlock = false; return; }
    if (e.pointerId !== stick.id) return;
    stick.id = null; stick.x = stick.y = 0;
    els.stick.style.cssText = ''; els.knob.style.transform = '';
  };
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);

  bindButton('btn-attack', () => press('attack'));
  bindButton('btn-dodge', () => press('dodge'));
  bindButton('btn-jump', () => press('jump'));
  bindButton('btn-interact', () => press('interact'));
  bindButton('btn-flask', () => press('flask'));
  for (let i = 1; i < 4; i++) bindButton(`btn-spell${i}`, () => press(`spell${i}`));
  bindButton('btn-block', () => { touchBlock = true; }, () => { touchBlock = false; });

  // Safari: no scroll, pinch, long-press menu, or double-tap zoom.
  const stop = (e) => { if (!(e.target.closest && e.target.closest('.scroll'))) e.preventDefault(); };
  document.addEventListener('contextmenu', stop);
  document.addEventListener('touchmove', stop, { passive: false });
  document.addEventListener('gesturestart', stop);
  document.addEventListener('dblclick', stop);
}

function readGamepad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : null;
  if (!pads) return null;
  let pad = null;
  for (let i = 0; i < pads.length && !pad; i++) if (pads[i] && pads[i].mapping === 'standard') pad = pads[i];
  if (!pad) return null;
  for (let i = 0; i < 12; i++) {
    if (!pad.buttons[i]) continue;
    const now = pad.buttons[i].pressed;
    if (now && !padPrev[i]) {
      setMode('gamepad');
      const spell = controls.magic && pad.buttons[4] && pad.buttons[4].pressed && { 2: 1, 3: 2, 1: 3 }[i]; // LB held turns X, Y and B into spells
      if (i === 1) press('cancel');
      if (spell) press(`spell${spell}`);
      else if (i === 2 || i === 7) press('attack');
      else if (i === 1 || i === 5) press('dodge');
      else if (i === 0) press('jump');
      else if (i === 3) press('interact');
      else if (i === 10 || i === 11) press('flask');
      else if (i === 8 || i === 9) press('back');
    }
    padPrev[i] = now;
  }
  // The D-pad works everywhere the left stick does, menus included.
  const held = (i) => !!pad.buttons[i] && pad.buttons[i].pressed;
  padX = (held(15) ? 1 : 0) - (held(14) ? 1 : 0); padY = (held(12) ? 1 : 0) - (held(13) ? 1 : 0);
  if (!padX && !padY && Math.hypot(pad.axes[0], pad.axes[1]) >= 0.2) { padX = pad.axes[0]; padY = -pad.axes[1]; }
  if (padX || padY) setMode('gamepad');
  return pad;
}

/** Call once per frame before anything reads `controls`. */
export function updateControls(dt) {
  for (const k in queued) queued[k] -= dt;
  const pad = controls.pad = readGamepad();
  let x = 0, y = 0;
  if (controls.mode === 'gamepad' && pad) {
    x = padX; y = padY;
  } else if (controls.mode === 'touch') {
    x = stick.x; y = stick.y;
  } else {
    if (keys.has('KeyD') || keys.has('ArrowRight')) x++;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x--;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y++;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y--;
  }
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  controls.moveX = x; controls.moveY = y;
  controls.block = mouseBlock || touchBlock || keys.has('KeyK') || !!(pad && ((!controls.magic && pad.buttons[4].pressed) || pad.buttons[6].pressed));
}
