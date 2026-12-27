import { renderer, canvas } from './world.js';
import { controls } from './controls.js';

// Corner readout: tap FPS (or press the ` key) to show it. Opens itself on an error.
const panel = document.getElementById('debug');
let frames = 0, elapsed = 0, worst = 0, seenErrors = 0;

export function initDebug() {
  const toggle = () => { panel.hidden = !panel.hidden; };
  document.getElementById('debug-toggle').addEventListener('click', (e) => { toggle(); e.currentTarget.blur(); });
  addEventListener('keydown', (e) => { if (e.code === 'Backquote') toggle(); });
}

export function updateDebug(dt) {
  frames++; elapsed += dt; worst = Math.max(worst, dt);
  if (elapsed < 0.5) return;
  const errors = window.__errors;
  if (errors.length > seenErrors) { seenErrors = errors.length; panel.hidden = false; }
  if (!panel.hidden) {
    const { calls, triangles } = renderer.info.render;
    panel.textContent = `${Math.round(frames / elapsed)} fps   worst ${(worst * 1000).toFixed(1)} ms\n`
      + `input ${controls.mode}\n${canvas.width}x${canvas.height}   ${calls} draws   ${Math.round(triangles / 1000)}k tris`
      + (errors.length ? `\n${errors.slice(-4).join('\n')}` : '');
  }
  frames = 0; elapsed = 0; worst = 0;
}
