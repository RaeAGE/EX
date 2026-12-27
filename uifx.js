// Punch for the menus: sparks and embers drawn over them, shakes, counting numbers and staged reveals.
const canvas = document.getElementById('fx'), g = canvas.getContext('2d'), bits = [];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let w = 0, h = 0, wasLive = false, stage = 0;

function fit() { const k = Math.min(devicePixelRatio, 2); w = innerWidth; h = innerHeight; canvas.width = w * k; canvas.height = h * k; g.setTransform(k, 0, 0, k, 0, 0); }
addEventListener('resize', fit); fit();

/** Throws bits out from the middle of an element (or from x,y). kind: spark, ember, star. */
export function burst(from, color, n = 24, force = 1, kind = 'spark') {
  if (calm) n = Math.min(n, 6);
  let x = from.x, y = from.y; if (from.getBoundingClientRect) { const r = from.getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
  for (let i = 0; i < n && bits.length < 260; i++) { const a = Math.random() * 6.28, f = (120 + Math.random() * 380) * force; bits.push({ x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f - 130 * force, age: 0, life: 0.45 + Math.random() * 0.7, size: 1.5 + Math.random() * 2.5, color, kind }); }
}
/** Rattles an element. */
export function shake(el, amount = 7) { if (el && !calm) el.animate([0, 1, 2, 3, 4, 5].map((i) => ({ transform: `translate(${(i % 2 ? -1 : 1) * amount * (1 - i / 5)}px, ${(i % 3 - 1) * amount * 0.6 * (1 - i / 5)}px)` })), { duration: 260 }); }
export function pop(el, from = 1.7) { if (el && !calm) el.animate([{ transform: `scale(${from})` }, { transform: 'scale(.94)', offset: 0.6 }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); }
/** Counts a number up inside an element. */
export function countUp(el, to, ms, tick) {
  const from = performance.now(), mine = stage; let shown = -1;
  const run = () => { if (mine !== stage || !el.isConnected) return; const f = Math.min(1, (performance.now() - from) / ms), n = Math.round(to * (1 - (1 - f) ** 2)); if (n !== shown) { shown = n; el.textContent = n; if (tick) tick(); } if (f < 1) setTimeout(run, 30); };
  run();
}
/** Runs steps one after another: [[delay ms, fn], ...]. Opening another screen cancels them. */
export function sequence(steps) { const mine = ++stage; let at = 0; for (const [wait, fn] of steps) { at += wait; setTimeout(() => { if (mine === stage) fn(); }, at); } }
export function stopSequence() { stage++; }

export function updateFx(dt) {
  if (!bits.length) { if (wasLive) { g.clearRect(0, 0, w, h); wasLive = false; } return; }
  wasLive = true; g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i]; b.age += dt; if (b.age > b.life) { bits.splice(i, 1); continue; }
    const f = 1 - b.age / b.life; b.vy += (b.kind === 'ember' ? -160 : 760) * dt; b.vx *= 1 - dt * 1.4; b.x += b.vx * dt; b.y += b.vy * dt;
    g.globalAlpha = f; g.strokeStyle = g.fillStyle = b.color;
    if (b.kind === 'spark') { g.lineWidth = b.size * f; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.035, b.y - b.vy * 0.035); g.stroke(); }
    else if (b.kind === 'star') { const s = b.size * 2.6 * f; g.beginPath(); g.moveTo(b.x, b.y - s * 2); g.lineTo(b.x + s * 0.5, b.y - s * 0.5); g.lineTo(b.x + s * 2, b.y); g.lineTo(b.x + s * 0.5, b.y + s * 0.5); g.lineTo(b.x, b.y + s * 2); g.lineTo(b.x - s * 0.5, b.y + s * 0.5); g.lineTo(b.x - s * 2, b.y); g.lineTo(b.x - s * 0.5, b.y - s * 0.5); g.fill(); }
    else { g.beginPath(); g.arc(b.x, b.y, b.size * f, 0, 6.28); g.fill(); }
  }
  g.globalAlpha = 1;
}
