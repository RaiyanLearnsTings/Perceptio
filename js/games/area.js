// Area: resize a dotted outline until it has N times the shape's area.

import { h, button, gameFrame, fitCanvas, loop, palette, pointerPos,
  rand, pick, clamp } from '../ui.js';
import { percentErrorScore } from '../scoring.js';

const MAX_TARGET = 5;
const MIN_K = 0.25;                       // smallest linear scale of the outline
const MAX_K = Math.sqrt(MAX_TARGET) + 0.1;

// Traces a shape of "radius" r centered at (cx, cy)
function shapePoints(shape, cx, cy, r) {
  if (shape === 'square') {
    return [[cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]];
  }
  // Triangle, first corner at the top; pushed down a little so it looks centered
  const pts = [];
  for (let i = 0; i < 3; i++) {
    const a = (-90 + 120 * i) * Math.PI / 180;
    pts.push([cx + r * Math.cos(a), cy + r * 0.25 + r * Math.sin(a)]);
  }
  return pts;
}

function tracePath(ctx, shape, cx, cy, r) {
  ctx.beginPath();
  if (shape === 'circle') {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    return;
  }
  shapePoints(shape, cx, cy, r).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

// Evenly spaced points along the outline; `phase` (0..1) makes them march
function outlineDots(shape, cx, cy, r, spacing, phase) {
  if (shape === 'circle') {
    const n = Math.max(12, Math.round((2 * Math.PI * r) / spacing));
    return Array.from({ length: n }, (_, i) => {
      const a = 2 * Math.PI * (i + phase) / n;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    });
  }
  const corners = shapePoints(shape, cx, cy, r);
  const sides = corners.map((p, i) => [p, corners[(i + 1) % corners.length]]);
  const lengths = sides.map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));
  const perimeter = lengths.reduce((a, b) => a + b, 0);
  const n = Math.max(12, Math.round(perimeter / spacing));
  const dots = [];
  for (let i = 0; i < n; i++) {
    let along = ((i + phase) / n) * perimeter;
    let s = 0;
    while (along > lengths[s] && s < sides.length - 1) along -= lengths[s++];
    const [a, b] = sides[s];
    const t = along / lengths[s];
    dots.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return dots;
}

export default {
  id: 'area',
  name: 'Area',
  sense: 'Size perception',
  howTo: 'A shape appears with a dotted copy on top. Resize the copy until its area is the multiple you’re given. Drag outward to grow it, inward to shrink it.',

  mount(root, { finish, sound }) {
    const shape = pick(['square', 'triangle', 'circle']);
    const target = Math.round(rand(0.5, MAX_TARGET) * 10) / 10;
    let k = 1;              // outline size relative to the original shape
    let grab = null;
    const colors = palette();

    const frame = gameFrame(root, {
      title: `Make the outline ${target.toFixed(1)}× the area`,
      sub: 'Drag anywhere to resize it. Arrow keys work too.',
    });
    const canvas = h('canvas', {
      class: 'field-canvas', tabindex: 0,
      'aria-label': `Resizable ${shape} outline. Use arrow keys to resize.`,
    });
    frame.field.append(canvas);

    const geometry = () => {
      const rect = canvas.getBoundingClientRect();
      const maxR = Math.min(rect.width, rect.height) * 0.44;
      return { cx: rect.width / 2, cy: rect.height / 2, base: maxR / MAX_K };
    };

    canvas.addEventListener('pointerdown', (e) => {
      const { cx, cy } = geometry();
      const p = pointerPos(e, canvas);
      grab = { d: Math.max(20, Math.hypot(p.x - cx, p.y - cy)), k };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!grab) return;
      const { cx, cy } = geometry();
      const p = pointerPos(e, canvas);
      k = clamp(grab.k * Math.hypot(p.x - cx, p.y - cy) / grab.d, MIN_K, MAX_K);
    });
    const release = () => { grab = null; };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 0.05 : 0.01;
      if (e.key === 'ArrowUp' || e.key === 'ArrowRight') k = clamp(k + step, MIN_K, MAX_K);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') k = clamp(k - step, MIN_K, MAX_K);
      else return;
      e.preventDefault();
    });

    frame.actions.append(button('Lock in', () => {
      sound.lock();
      const actual = k * k;           // same shape scaled by k has k² the area
      finish(percentErrorScore(actual, target), {
        target: `${target.toFixed(1)}×`,
        you: `${actual.toFixed(2)}×`,
      });
    }));

    const stop = loop((dt, t) => {
      const { ctx, w, h: hgt } = fitCanvas(canvas);
      const { cx, cy, base } = geometry();
      ctx.clearRect(0, 0, w, hgt);

      // Original shape: solid, softly glowing
      ctx.save();
      ctx.shadowColor = colors.violet;
      ctx.shadowBlur = 30;
      ctx.fillStyle = colors.text;
      tracePath(ctx, shape, cx, cy, base);
      ctx.fill();
      ctx.restore();

      // Player's outline: marching amber dots
      const r = base * k;
      ctx.fillStyle = colors.accent;
      ctx.shadowColor = colors.accent;
      ctx.shadowBlur = 8;
      for (const [x, y] of outlineDots(shape, cx, cy, r, 14, (t * 0.6) % 1)) {
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // Center crosshair
      ctx.strokeStyle = colors.lineStrong;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy); ctx.lineTo(cx + 6, cy);
      ctx.moveTo(cx, cy - 6); ctx.lineTo(cx, cy + 6);
      ctx.stroke();
    });

    return stop;
  },
};
