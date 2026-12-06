// Distance: judge a distance as a multiple of a reference length.
// Camera mode: the reference is your own hand length (as in the original).
// Pointer mode: the reference is a rod on screen, set at right angles to your line.

import { h, button, gameFrame, fitCanvas, loop, palette, pointerPos,
  rand, clamp, dist, drawDot, drawHoldRing } from '../ui.js';
import { percentErrorScore } from '../scoring.js';
import { cameraView, drawBand } from './camera.js';
import { INDEX_TIP, WRIST, MIDDLE_TIP, handLength, isHandOpen, isMiddleUp } from '../hands.js';

const STEADY_SECONDS = 2;     // calibration hold
const LOCK_SECONDS = 0.27;    // gesture must be held briefly to count
const MIN_MULT = 0.2;
const OFFSET = 0.3;           // keeps the biggest target a bit smaller than the view

const roundTo05 = (x) => Math.round(Math.round(x / 0.05) * 0.05 * 100) / 100;

function scoreResult(finish, actual, target) {
  finish(percentErrorScore(actual, target), {
    target: `${target.toFixed(2)}×`,
    you: `${actual.toFixed(2)}×`,
  });
}

// ------------------------------------------------------------
// Camera mode
// ------------------------------------------------------------
function mountCamera(root, { finish, sound, fallback, switchToPointer }) {
  const colors = palette();
  const frame = gameFrame(root, {
    title: 'Calibrate: hold one open hand still',
    sub: 'Keep it at the same distance from the camera for the whole game',
  });
  frame.actions.append(button('Use mouse instead', switchToPointer, 'link-btn'));

  let phase = 'calibrate';
  let steady = 0, lastLength = 0, unit = 0;
  let target = 0, lastMult = null, hold = 0, done = false;

  const view = cameraView(frame.field);
  view.start(({ ctx, w, h: hgt, hands, dt }) => {
    if (done) return;

    if (phase === 'calibrate') {
      if (hands.length === 1 && isHandOpen(hands[0])) {
        const length = handLength(hands[0]);
        // "Still" means the length changed by less than 4% since last frame
        if (lastLength > 0 && Math.abs(length - lastLength) / lastLength < 0.04) steady += dt;
        else steady = 0;
        lastLength = length;
      } else {
        steady = 0;
      }

      for (const hand of hands) {
        ctx.strokeStyle = colors.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(hand[WRIST].x, hand[WRIST].y);
        ctx.lineTo(hand[MIDDLE_TIP].x, hand[MIDDLE_TIP].y);
        ctx.stroke();
        drawDot(ctx, hand[WRIST].x, hand[WRIST].y, colors.text, 5);
        drawDot(ctx, hand[MIDDLE_TIP].x, hand[MIDDLE_TIP].y, colors.text, 5);
      }

      // Progress bar along the bottom
      const progress = Math.min(1, steady / STEADY_SECONDS);
      ctx.fillStyle = colors.raised;
      ctx.fillRect(w * 0.2, hgt - 28, w * 0.6, 8);
      ctx.fillStyle = colors.accent;
      ctx.fillRect(w * 0.2, hgt - 28, w * 0.6 * progress, 8);

      if (steady >= STEADY_SECONDS) {
        unit = lastLength;
        const maxMult = Math.max(MIN_MULT, w / unit - OFFSET);
        target = roundTo05(rand(MIN_MULT, maxMult));
        phase = 'estimate';
        sound.phase();
        frame.setPrompt(`Hold your index fingertips ${target.toFixed(2)} hand lengths apart`,
          'Raise both middle fingers to lock it in');
      }
      return;
    }

    // Estimate phase
    if (hands.length !== 2) {
      hold = 0;
      drawBand(ctx, w, 'Show both hands', colors.text, colors.bg);
      return;
    }
    const [a, b] = hands;
    if (isMiddleUp(a) && isMiddleUp(b)) {
      hold += dt;
      if (lastMult !== null) {
        drawHoldRing(ctx, w / 2, hgt / 2, hold / LOCK_SECONDS, colors.accent);
        if (hold >= LOCK_SECONDS) {
          done = true;
          sound.lock();
          scoreResult(finish, lastMult, target);
        }
      }
      return;
    }
    hold = 0;
    const tipA = a[INDEX_TIP], tipB = b[INDEX_TIP];
    lastMult = dist(tipA, tipB) / unit;

    ctx.save();
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 3;
    ctx.shadowColor = colors.accent;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(tipA.x, tipA.y);
    ctx.lineTo(tipB.x, tipB.y);
    ctx.stroke();
    ctx.restore();
    drawDot(ctx, tipA.x, tipA.y, colors.text, 6, colors.accent);
    drawDot(ctx, tipB.x, tipB.y, colors.text, 6, colors.accent);
  }).catch((err) => fallback(err.message));

  return () => view.stop();
}

// ------------------------------------------------------------
// Pointer mode
// ------------------------------------------------------------
function mountPointer(root, { finish, sound }) {
  const colors = palette();
  const unitFrac = rand(0.2, 0.3);    // reference rod length, as a share of the field
  let mult = 1;
  let target = null;
  let dragging = false;

  const frame = gameFrame(root, { title: '', sub: 'Drag to set the length of the amber line. Arrow keys work too.' });
  const canvas = h('canvas', { class: 'field-canvas', tabindex: 0, 'aria-label': 'Adjustable line. Use arrow keys to change its length.' });
  frame.field.append(canvas);

  const geometry = () => {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width, hgt = rect.height;
    const unit = unitFrac * Math.min(w, hgt);
    const anchorX = w * 0.2;
    const maxMult = (w * 0.92 - anchorX) / unit;
    return { w, hgt, unit, anchorX, lineY: hgt * 0.62, rodX: w * 0.09, maxMult };
  };

  {
    const { maxMult } = geometry();
    target = roundTo05(rand(0.5, Math.min(4, maxMult - 0.2)));
    mult = roundTo05(rand(0.3, 0.8) * maxMult);
    frame.setPrompt(`Make the line ${target.toFixed(2)}× the rod`);
  }

  const setFromPointer = (e) => {
    const { unit, anchorX, maxMult } = geometry();
    mult = clamp((pointerPos(e, canvas).x - anchorX) / unit, 0.1, maxMult);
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
    const { maxMult } = geometry();
    const step = e.shiftKey ? 0.1 : 0.02;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') mult = clamp(mult + step, 0.1, maxMult);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') mult = clamp(mult - step, 0.1, maxMult);
    else return;
    e.preventDefault();
  });

  frame.actions.append(button('Lock in', () => {
    sound.lock();
    scoreResult(finish, mult, target);
  }));

  return loop(() => {
    const { ctx, w, h: hgt } = fitCanvas(canvas);
    const { unit, anchorX, lineY, rodX } = geometry();
    ctx.clearRect(0, 0, w, hgt);

    // Reference rod, standing upright
    const rodTop = hgt / 2 - unit / 2;
    ctx.save();
    ctx.strokeStyle = colors.text;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.shadowColor = colors.violet;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(rodX, rodTop);
    ctx.lineTo(rodX, rodTop + unit);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = colors.dim;
    ctx.font = `13px ${colors.fontBody}`;
    ctx.textAlign = 'center';
    ctx.fillText('rod', rodX, rodTop + unit + 22);

    // Player's line, lying flat
    const endX = anchorX + mult * unit;
    ctx.save();
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.shadowColor = colors.accent;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(anchorX, lineY);
    ctx.lineTo(endX, lineY);
    ctx.stroke();
    ctx.restore();
    drawDot(ctx, anchorX, lineY, colors.text, 4);
    drawDot(ctx, endX, lineY, colors.text, 7, colors.accent);
  });
}

export default {
  id: 'distance',
  name: 'Distance',
  sense: 'Distance perception',
  usesCamera: true,
  howTo: 'First, hold one open hand still so the camera can measure it. Then hold your two index fingertips apart by the number of hand lengths shown, and raise both middle fingers to lock in.',
  pointerHowTo: 'An upright rod is your unit of length. Drag the flat amber line until it’s the given multiple of the rod.',

  mount(root, ctx) {
    return ctx.mode === 'camera' ? mountCamera(root, ctx) : mountPointer(root, ctx);
  },
};
