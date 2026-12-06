// Angle: make a target angle.
// Camera mode: point both index fingers so their lines cross (as in the original).
// Pointer mode: rotate one ray of an angle around its corner.

import { h, button, gameFrame, fitCanvas, loop, palette, pointerPos,
  randInt, rand, drawDot, drawHoldRing } from '../ui.js';
import { cameraView, drawBand } from './camera.js';
import { INDEX_MCP, INDEX_TIP, isIndexUp, isMiddleUp } from '../hands.js';

const LOCK_SECONDS = 0.27;

function scoreAngle(finish, actual, target) {
  const score = Math.max(0, 100 - 2 * Math.abs(actual - target));
  finish(score, { target: `${target}°`, you: `${actual.toFixed(0)}°` });
}

// Point where the two pointing-finger lines meet, or null if parallel.
// Each line runs from the index knuckle through the index fingertip.
function findIntersection(a, b) {
  const p1 = a[INDEX_MCP], p2 = b[INDEX_MCP];
  const dx1 = a[INDEX_TIP].x - p1.x, dy1 = a[INDEX_TIP].y - p1.y;
  const dx2 = b[INDEX_TIP].x - p2.x, dy2 = b[INDEX_TIP].y - p2.y;
  const cross = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(cross) < 1e-6) return null;
  const t = ((p2.x - p1.x) * dy2 - (p2.y - p1.y) * dx2) / cross;
  return { x: p1.x + t * dx1, y: p1.y + t * dy1 };
}

const rayAngle = (corner, p) => Math.atan2(p.y - corner.y, p.x - corner.x) * 180 / Math.PI;

// Angle between two directions (degrees), 0..180
function between(deg1, deg2) {
  let diff = Math.abs(deg1 - deg2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

// Dashed rays from the corner and an arc between them, the short way round
function drawAngleMarker(ctx, corner, end1, end2, colors, radius = 42) {
  ctx.save();
  ctx.strokeStyle = colors.text;
  ctx.globalAlpha = 0.7;
  ctx.setLineDash([6, 6]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(corner.x, corner.y); ctx.lineTo(end1.x, end1.y);
  ctx.moveTo(corner.x, corner.y); ctx.lineTo(end2.x, end2.y);
  ctx.stroke();
  ctx.restore();

  const a1 = Math.atan2(end1.y - corner.y, end1.x - corner.x);
  const a2 = Math.atan2(end2.y - corner.y, end2.x - corner.x);
  let sweep = a2 - a1;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep < -Math.PI) sweep += 2 * Math.PI;
  ctx.save();
  ctx.strokeStyle = colors.accent;
  ctx.lineWidth = 3;
  ctx.shadowColor = colors.accent;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(corner.x, corner.y, radius, a1, a1 + sweep, sweep < 0);
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------
// Camera mode
// ------------------------------------------------------------
function mountCamera(root, { finish, sound, fallback, switchToPointer }) {
  const colors = palette();
  const target = randInt(15, 165);
  let lastAngle = null, hold = 0, done = false;

  const frame = gameFrame(root, {
    title: `Make a ${target}° angle with your index fingers`,
    sub: 'Point so the finger lines cross. Raise both middle fingers to lock in.',
  });
  frame.actions.append(button('Use mouse instead', switchToPointer, 'link-btn'));

  const view = cameraView(frame.field);
  view.start(({ ctx, w, h: hgt, hands, dt }) => {
    if (done) return;
    if (hands.length !== 2) {
      hold = 0;
      drawBand(ctx, w, 'Show both hands', colors.text, colors.bg);
      return;
    }
    const [a, b] = hands;

    // Lock gesture: both middle fingers raised
    if (isMiddleUp(a) && isMiddleUp(b)) {
      hold += dt;
      if (lastAngle !== null) {
        drawHoldRing(ctx, w / 2, hgt / 2, hold / LOCK_SECONDS, colors.accent);
        if (hold >= LOCK_SECONDS) {
          done = true;
          sound.lock();
          scoreAngle(finish, lastAngle, target);
        }
      }
      return;
    }
    hold = 0;

    if (isIndexUp(a) && isIndexUp(b)) {
      const corner = findIntersection(a, b);
      if (corner) {
        lastAngle = between(rayAngle(corner, a[INDEX_TIP]), rayAngle(corner, b[INDEX_TIP]));
        const onScreen = corner.x >= 0 && corner.x <= w && corner.y >= 0 && corner.y <= hgt;
        if (onScreen) drawAngleMarker(ctx, corner, a[INDEX_TIP], b[INDEX_TIP], colors);
      }
    }

    // Each pointing finger as a line from knuckle to fingertip
    for (const hand of hands) {
      ctx.strokeStyle = colors.accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(hand[INDEX_MCP].x, hand[INDEX_MCP].y);
      ctx.lineTo(hand[INDEX_TIP].x, hand[INDEX_TIP].y);
      ctx.stroke();
      drawDot(ctx, hand[INDEX_MCP].x, hand[INDEX_MCP].y, colors.text, 5);
      drawDot(ctx, hand[INDEX_TIP].x, hand[INDEX_TIP].y, colors.text, 6, colors.accent);
    }
  }).catch((err) => fallback(err.message));

  return () => view.stop();
}

// ------------------------------------------------------------
// Pointer mode
// ------------------------------------------------------------
function mountPointer(root, { finish, sound }) {
  const colors = palette();
  const target = randInt(15, 165);
  const baseDeg = rand(0, 360);                 // fixed ray, random direction
  let playerDeg = baseDeg + (Math.random() < 0.5 ? 1 : -1) * rand(20, 170);
  let dragging = false;

  const frame = gameFrame(root, {
    title: `Make a ${target}° angle`,
    sub: 'Drag to swing the amber ray around the corner. Arrow keys work too.',
  });
  const canvas = h('canvas', { class: 'field-canvas', tabindex: 0, 'aria-label': 'Adjustable angle. Use arrow keys to rotate the ray.' });
  frame.field.append(canvas);

  const geometry = () => {
    const rect = canvas.getBoundingClientRect();
    return { cx: rect.width / 2, cy: rect.height / 2, r: Math.min(rect.width, rect.height) * 0.4 };
  };
  const setFromPointer = (e) => {
    const { cx, cy } = geometry();
    const p = pointerPos(e, canvas);
    if (Math.hypot(p.x - cx, p.y - cy) < 8) return;
    playerDeg = Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI;
  };
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true;
    canvas.setPointerCapture(e.pointerId);
    setFromPointer(e);
  });
  canvas.addEventListener('pointermove', (e) => dragging && setFromPointer(e));
  canvas.addEventListener('pointerup', () => { dragging = false; });
  canvas.addEventListener('pointercancel', () => { dragging = false; });
  canvas.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 5 : 1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') playerDeg += step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') playerDeg -= step;
    else return;
    e.preventDefault();
  });

  frame.actions.append(button('Lock in', () => {
    sound.lock();
    scoreAngle(finish, between(baseDeg, playerDeg), target);
  }));

  return loop(() => {
    const { ctx, w, h: hgt } = fitCanvas(canvas);
    const { cx, cy, r } = geometry();
    ctx.clearRect(0, 0, w, hgt);
    const corner = { x: cx, y: cy };
    const toPoint = (deg) => ({
      x: cx + r * Math.cos(deg * Math.PI / 180),
      y: cy + r * Math.sin(deg * Math.PI / 180),
    });
    const baseEnd = toPoint(baseDeg), playerEnd = toPoint(playerDeg);

    drawAngleMarker(ctx, corner, baseEnd, playerEnd, colors, 46);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = colors.text;
    ctx.shadowColor = colors.violet;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(baseEnd.x, baseEnd.y);
    ctx.stroke();
    ctx.strokeStyle = colors.accent;
    ctx.shadowColor = colors.accent;
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(playerEnd.x, playerEnd.y);
    ctx.stroke();
    ctx.restore();

    drawDot(ctx, cx, cy, colors.text, 5);
    drawDot(ctx, playerEnd.x, playerEnd.y, colors.text, 7, colors.accent);
  });
}

export default {
  id: 'angle',
  name: 'Angle',
  sense: 'Angle perception',
  usesCamera: true,
  howTo: 'Point both index fingers so the lines through them cross and form the angle shown. Raise both middle fingers to lock in.',
  pointerHowTo: 'One ray is fixed. Swing the amber ray around the corner until the angle between them matches the target.',

  mount(root, ctx) {
    return ctx.mode === 'camera' ? mountCamera(root, ctx) : mountPointer(root, ctx);
  },
};
