// Camera viewport used by the hand-tracking games: draws the mirrored
// webcam feed into the field and hands each frame's landmarks to the game.

import { h, fitCanvas, loop } from '../ui.js';
import { startCamera, stopCamera, detectHands } from '../hands.js';

export function cameraView(field) {
  const video = h('video', { playsinline: true, muted: true, autoplay: true });
  video.muted = true;
  const canvas = h('canvas', { class: 'field-canvas no-grab' });
  const status = h('div', { class: 'cam-status' },
    h('div', { class: 'scan' }),
    h('p', {}, 'Starting the camera and hand tracker…'),
    h('p', { class: 'kbd-hint' }, 'Allow camera access if your browser asks.'));
  field.append(video, canvas, status);

  let stopped = false;
  let stopLoop = null;

  return {
    // Resolves once the camera is live; rejects with a readable error.
    async start(onFrame) {
      await startCamera(video);
      if (stopped) { stopCamera(); return; }
      status.remove();

      let busy = false;
      let pendingDt = 0;
      stopLoop = loop(async (dt, t) => {
        pendingDt += dt;
        if (busy || stopped) return;
        busy = true;
        try {
          const raw = await detectHands(video);
          if (stopped) return;
          const vw = video.videoWidth, vh = video.videoHeight;
          if (!vw || !vh) return;

          const { ctx, w, h: hgt } = fitCanvas(canvas);
          // Cover-fit the video into the field, mirrored like a selfie
          const scale = Math.max(w / vw, hgt / vh);
          const ox = (w - vw * scale) / 2;
          const oy = (hgt - vh * scale) / 2;
          ctx.clearRect(0, 0, w, hgt);
          ctx.save();
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
          ctx.filter = 'saturate(0.35) brightness(0.72) contrast(1.08)';
          ctx.drawImage(video, ox, oy, vw * scale, vh * scale);
          ctx.restore();

          const hands = raw.map((hand) =>
            hand.map((p) => ({ x: p.x * scale + ox, y: p.y * scale + oy })));
          onFrame({ ctx, w, h: hgt, hands, dt: pendingDt, t });
          pendingDt = 0;
        } finally {
          busy = false;
        }
      });
    },
    stop() {
      stopped = true;
      if (stopLoop) stopLoop();
      stopCamera();
    },
  };
}

// Dark band behind on-video text so it stays readable
export function drawBand(ctx, w, text, color, bg) {
  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, 40);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.font = '500 14px "IBM Plex Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, 21);
  ctx.restore();
}
