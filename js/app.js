// Screen flow: menu -> (intro -> game -> feedback) x5 -> results

import { h, button, toast, reducedMotion } from './ui.js';
import { sound } from './sound.js';
import { initTheme, setCalm } from './theme.js';
import { overallScore, percentile, ordinal, scoreMessage } from './scoring.js';
import { constellation, bellCurve } from './results.js';
import area from './games/area.js';
import color from './games/color.js';
import timer from './games/timer.js';
import distance from './games/distance.js';
import angle from './games/angle.js';

const GAMES = { area, color, timer, distance, angle };

const state = {
  order: [],
  index: 0,
  scores: {},
  mode: {},          // 'camera' or 'pointer' for the hand games
  cleanup: null,     // stops whatever the current screen is running
  token: 0,          // bumps on every screen change so stale callbacks are ignored
};

const screenEl = document.getElementById('screen');
const progressEl = document.getElementById('progress');
const cameraAvailable = () => !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

// Replace the screen contents, running the previous screen's cleanup
function show(build, { calm = false } = {}) {
  if (state.cleanup) state.cleanup();
  state.cleanup = null;
  state.token++;
  setCalm(calm);
  screenEl.classList.remove('enter');
  screenEl.replaceChildren();
  build(screenEl);
  void screenEl.offsetWidth;      // restart the entrance animation
  screenEl.classList.add('enter');
  renderProgress();
  const focusTarget = screenEl.querySelector('[data-autofocus]');
  if (focusTarget) focusTarget.focus({ preventScroll: true });
}

function renderProgress() {
  const inSession = state.order.length > 0 && state.index < state.order.length;
  progressEl.replaceChildren(...(inSession ? state.order : []).map((id, i) => {
    const status = i < state.index ? 'done' : i === state.index ? 'current' : '';
    return h('li', {
      class: status,
      'aria-current': i === state.index ? 'step' : null,
      title: GAMES[id].name,
    }, h('span', { class: 'star' }));
  }));
}

const currentId = () => state.order[state.index];
const currentGame = () => GAMES[currentId()];

// ------------------------------------------------------------
// Menu
// ------------------------------------------------------------
// The five tests orbit a camera aperture that slowly opens and closes.
// Distance and angle carry a ring: those two can track your hands.
const C = 220;                       // center of the 440 x 440 diagram
const ORBITS = [
  { r: 104, period: 46, bodies: [[-40, 'size']] },
  { r: 152, period: 74, bodies: [[70, 'color'], [235, 'time']] },
  { r: 200, period: 118, bodies: [[160, 'distance', true], [-25, 'angle', true]] },
];
const APERTURE_R = 54;
const BLADES = 6;

function orbitDiagram() {
  const svg = h('svg', { class: 'orbits', viewBox: '0 0 440 440', 'aria-hidden': 'true' });
  for (const { r } of ORBITS) svg.append(h('circle', { class: 'ring', cx: C, cy: C, r }));

  // Aperture: violet light behind six overlapping blades
  svg.append(h('circle', { class: 'aperture-light', cx: C, cy: C, r: APERTURE_R }));
  const blades = Array.from({ length: BLADES }, () => h('path', { class: 'blade' }));
  svg.append(...blades, h('circle', { class: 'aperture-rim', cx: C, cy: C, r: APERTURE_R }));

  const bodies = [];
  for (const orbit of ORBITS) {
    for (const [deg, label, tracked] of orbit.bodies) {
      const halo = tracked ? h('circle', { class: 'halo', r: 13 }) : null;
      const dot = h('circle', { class: tracked ? 'body tracked' : 'body', r: 7 });
      const text = h('text', { 'text-anchor': 'middle' }, label);
      svg.append(...[halo, dot, text].filter(Boolean));
      bodies.push({ orbit, deg, halo, dot, text });
    }
  }

  const point = (r, a) => [C + r * Math.cos(a), C + r * Math.sin(a)];

  function draw(t) {
    // Opening breathes between small and wide; blades twist as it closes
    const open = 0.5 + 0.5 * Math.sin(t * 0.5);
    const inner = APERTURE_R * (0.18 + 0.42 * open);
    const twist = (1 - open) * 0.55 + 0.2;
    blades.forEach((blade, i) => {
      const a1 = (i / BLADES) * Math.PI * 2 + t * 0.05;
      const a2 = a1 + (Math.PI * 2) / BLADES;
      const [ox1, oy1] = point(APERTURE_R, a1);
      const [ox2, oy2] = point(APERTURE_R, a2);
      const [ix1, iy1] = point(inner, a1 + twist);
      const [ix2, iy2] = point(inner, a2 + twist);
      blade.setAttribute('d',
        `M ${ox1} ${oy1} A ${APERTURE_R} ${APERTURE_R} 0 0 1 ${ox2} ${oy2} L ${ix2} ${iy2} L ${ix1} ${iy1} Z`);
    });

    // Planets move along their orbits; labels stay upright under each one
    for (const b of bodies) {
      const a = b.deg * Math.PI / 180 + (t / b.orbit.period) * Math.PI * 2;
      const [x, y] = point(b.orbit.r, a);
      b.dot.setAttribute('cx', x); b.dot.setAttribute('cy', y);
      if (b.halo) { b.halo.setAttribute('cx', x); b.halo.setAttribute('cy', y); }
      b.text.setAttribute('x', x); b.text.setAttribute('y', y + (b.halo ? 34 : 28));
    }
  }

  let raf = null;
  if (reducedMotion()) {
    draw(2);
  } else {
    const start = performance.now();
    const frame = (now) => { draw((now - start) / 1000); raf = requestAnimationFrame(frame); };
    raf = requestAnimationFrame(frame);
  }
  return { svg, stop: () => cancelAnimationFrame(raf) };
}

function menu() {
  state.order = [];
  show((root) => {
    const diagram = orbitDiagram();
    const begin = button('Start the tests', () => { sound.start(); startSession(); });
    root.append(h('div', { class: 'menu' },
      h('div', { class: 'menu-copy' },
        h('h1', {}, 'How accurate are your senses?'),
        h('p', {}, 'Five quick tests of how well you judge size, color, time, distance and angle. Each one is scored out of 100.'),
        begin,
      ),
      h('figure', { class: 'orbit-figure' },
        diagram.svg,
        h('figcaption', {},
          h('span', { class: 'key', 'aria-hidden': 'true' }),
          'Distance and angle can follow your hands through your webcam, or you can play them with a mouse or touchscreen.'),
      ),
    ));
    state.cleanup = diagram.stop;
  });
}

// ------------------------------------------------------------
// Session
// ------------------------------------------------------------
function startSession() {
  state.order = Object.keys(GAMES);
  for (let i = state.order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [state.order[i], state.order[j]] = [state.order[j], state.order[i]];
  }
  state.index = 0;
  state.scores = {};
  state.mode = {};
  intro();
}

function intro() {
  const game = currentGame();
  const canUseCamera = game.usesCamera && cameraAvailable();

  show((root) => {
    const buttons = h('div', { class: 'btn-row' });
    if (canUseCamera) {
      const cam = button('Start with camera', () => { sound.click(); play('camera'); });
      cam.dataset.autofocus = '';
      buttons.append(cam,
        button('Use mouse or touch', () => { sound.click(); play('pointer'); }, 'btn ghost'));
    } else {
      const go = button('Start challenge', () => { sound.click(); play('pointer'); });
      go.dataset.autofocus = '';
      buttons.append(go);
    }

    const howTo = game.usesCamera && !canUseCamera ? game.pointerHowTo : game.howTo;
    root.append(h('div', { class: 'intro' },
      h('h2', {}, game.name),
      h('p', {}, howTo),
      game.usesCamera && !canUseCamera
        ? h('p', { class: 'kbd-hint' }, 'Camera play needs a secure (https or localhost) page, so this one uses mouse or touch.')
        : null,
      buttons,
    ));
  });
}

function play(mode) {
  state.mode[currentId()] = mode;
  mountGame();
}

function mountGame() {
  const id = currentId();
  const game = GAMES[id];
  show(() => {}, { calm: true });
  const token = state.token;
  const live = () => token === state.token;

  state.cleanup = game.mount(screenEl, {
    mode: state.mode[id] || 'pointer',
    sound,
    finish(score, detail) {
      if (!live()) return;
      feedback(Math.max(0, Math.min(100, score)), detail);
    },
    // Camera failed: explain, then swap in the mouse/touch version
    fallback(message) {
      if (!live()) return;
      sound.error();
      toast(`${message} Switched to the mouse and touch version.`, 4200);
      state.mode[id] = 'pointer';
      mountGame();
    },
    switchToPointer() {
      if (!live()) return;
      sound.click();
      state.mode[id] = 'pointer';
      mountGame();
    },
  }) || null;
}

// ------------------------------------------------------------
// Feedback after each challenge
// ------------------------------------------------------------
function feedback(score, detail) {
  const id = currentId();
  state.scores[id] = score;
  const isLast = state.index === state.order.length - 1;

  show((root) => {
    const number = h('span', {}, '0.00');
    const big = h('div', { class: 'score-big', 'aria-label': `Score ${score.toFixed(2)} out of 100` },
      number, h('small', {}, '/ 100'));

    const cell = (label, value, chipColor) => h('div', {},
      h('dt', {}, label),
      chipColor ? h('span', { class: 'chip', style: { background: chipColor } }) : null,
      h('dd', {}, value));
    const compare = h('dl', { class: 'compare' },
      cell('Target', detail.target, detail.colors?.[0]),
      cell('You', detail.you, detail.colors?.[1]));

    const next = button(isLast ? 'See results' : 'Continue', () => {
      sound.click();
      state.index++;
      if (state.index >= state.order.length) results();
      else intro();
    });
    next.dataset.autofocus = '';

    root.append(h('div', { class: 'feedback' },
      h('h2', {}, GAMES[id].name), big, compare, next));

    // Count the score up, ticking as it climbs
    if (reducedMotion()) {
      number.textContent = score.toFixed(2);
      sound.reveal(score);
      return;
    }
    const duration = 400 + score * 12;
    const start = performance.now();
    let lastTick = 0, raf;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const value = score * (1 - Math.pow(1 - t, 3));
      number.textContent = value.toFixed(2);
      if (value - lastTick >= 4) { lastTick = value; sound.tick(value / 100); }
      if (t < 1) raf = requestAnimationFrame(step);
      else sound.reveal(score);
    };
    raf = requestAnimationFrame(step);
    state.cleanup = () => cancelAnimationFrame(raf);
  });
}

// ------------------------------------------------------------
// Final results
// ------------------------------------------------------------
function shareText(overall) {
  const lines = [`Perceptio: ${overall}/100, ${ordinal(percentile(overall))} percentile`];
  for (const id of state.order) {
    const s = Math.round(state.scores[id]);
    const filled = Math.round(s / 10);
    lines.push(`${'▰'.repeat(filled)}${'▱'.repeat(10 - filled)} ${String(s).padStart(3)} ${GAMES[id].name}`);
  }
  lines.push(`“${scoreMessage(overall)}”`);
  if (location.protocol.startsWith('http') && !['localhost', '127.0.0.1'].includes(location.hostname)) {
    lines.push(location.origin + location.pathname);
  }
  return lines.join('\n');
}

async function share(overall) {
  const text = shareText(overall);
  try {
    await navigator.clipboard.writeText(text);
    sound.click();
    toast('Copied your results');
  } catch {
    if (navigator.share) {
      try { await navigator.share({ text }); } catch { /* cancelled */ }
    } else {
      toast('Copying isn’t allowed here. Try a different browser.');
    }
  }
}

function results() {
  const overall = overallScore(state.scores);
  show((root) => {
    const again = button('Play again', () => { sound.start(); startSession(); });
    again.dataset.autofocus = '';
    root.append(h('div', { class: 'results' },
      h('div', { class: 'results-head' },
        h('p', { class: 'overall' }, h('strong', {}, overall), ' / 100 overall'),
        h('h2', { class: 'verdict' }, scoreMessage(overall)),
        h('p', { class: 'dim' }, `You scored higher than about ${percentile(overall)}% of players.`),
      ),
      constellation(state.order, state.scores, GAMES),
      h('div', { class: 'curve-block' }, bellCurve(overall)),
      h('div', { class: 'btn-row' },
        again,
        button('Share results', () => share(overall), 'btn ghost')),
    ));
    sound.reveal(overall);
  });
}

// ------------------------------------------------------------
// Boot
// ------------------------------------------------------------
initTheme();

const muteBtn = document.getElementById('mute-btn');
const syncMute = () => {
  muteBtn.setAttribute('aria-pressed', String(sound.muted));
  muteBtn.setAttribute('aria-label', sound.muted ? 'Unmute sound' : 'Mute sound');
};
muteBtn.addEventListener('click', () => { sound.toggle(); syncMute(); });
syncMute();

menu();
