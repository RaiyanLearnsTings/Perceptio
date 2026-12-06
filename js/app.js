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
function orbitDiagram() {
  const orbit = (r, seconds, bodies) => {
    const g = h('g', { class: 'spin', style: { animationDuration: `${seconds}s` } });
    for (const [deg, label, hot] of bodies) {
      const a = deg * Math.PI / 180;
      const x = 200 + r * Math.cos(a), y = 200 + r * Math.sin(a);
      g.append(h('circle', { class: `body${hot ? ' hot' : ''}`, cx: x, cy: y, r: hot ? 6 : 4.5 }));
      g.append(h('text', {
        class: 'counter', x, y: y - 12, 'text-anchor': 'middle',
        style: { animationDuration: `${seconds}s` },
      }, label));
    }
    return g;
  };
  return h('svg', { class: 'orbits', viewBox: '0 0 400 400', 'aria-hidden': 'true' },
    h('circle', { class: 'ring', cx: 200, cy: 200, r: 95 }),
    h('circle', { class: 'ring dash', cx: 200, cy: 200, r: 135 }),
    h('circle', { class: 'ring', cx: 200, cy: 200, r: 175 }),
    h('path', { class: 'eye-outer', d: 'M 150 200 Q 200 158 250 200 Q 200 242 150 200 Z' }),
    h('circle', { class: 'iris', cx: 200, cy: 200, r: 17 }),
    h('circle', { class: 'pupil', cx: 200, cy: 200, r: 7 }),
    orbit(95, 40, [[-40, 'size', true]]),
    orbit(135, 70, [[60, 'color'], [240, 'time']]),
    orbit(175, 110, [[150, 'distance'], [-20, 'angle', true]]),
  );
}

function menu() {
  state.order = [];
  show((root) => root.append(h('div', { class: 'menu' },
    h('div', { class: 'menu-copy' },
      h('h1', {}, 'How accurate are your senses?'),
      h('p', {}, 'Five short tests of how well you judge size, color, time, distance and angle. Two of them track your hands with your webcam.'),
      button('Begin session', () => { sound.start(); startSession(); }),
      h('p', { class: 'note' }, 'Takes about three minutes. No camera? You can play those two with a mouse or touch instead.'),
    ),
    orbitDiagram(),
  )));
  screenEl.querySelector('.btn').dataset.autofocus = '';
  screenEl.querySelector('.btn').focus({ preventScroll: true });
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
      h('p', { class: 'count' }, `Challenge ${state.index + 1} of ${state.order.length}`),
      h('h2', {}, game.name),
      h('p', { class: 'sense' }, game.sense),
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
      h('h2', {}, `${GAMES[id].name} complete`), big, compare, next));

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
    toast('Results copied. Paste them anywhere.');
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
