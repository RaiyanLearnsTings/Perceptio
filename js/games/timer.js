// Timer: stop the timer at exactly the target time, without seeing it.

import { h, button, gameFrame, loop, rand } from '../ui.js';
import { percentErrorScore } from '../scoring.js';

const MIN_TARGET = 0.5;   // seconds
const MAX_TARGET = 10;
const AUTO_STOP = 15;     // the timer stops itself after this long

export default {
  id: 'timer',
  name: 'Timer',
  sense: 'Time perception',
  howTo: 'Start the timer, then stop it when you think the target time has passed. No clock is shown, and the moon drifts at an uneven speed, so don’t count on it.',

  mount(root, { finish, sound }) {
    const target = Math.round(rand(MIN_TARGET, MAX_TARGET) * 10) / 10;
    let phase = 'ready';
    let startTime = 0;
    let done = false;

    const frame = gameFrame(root, {
      title: `Stop the timer at ${target.toFixed(1)} seconds`,
      sub: 'Press start, then stop when you think the time is up',
    });
    frame.field.classList.add('field--timer');

    // A moon orbiting at a deliberately irregular speed
    const moon = h('circle', { class: 'moon', r: 7, cx: 100, cy: 20 });
    const trail = h('path', { class: 'trail', d: '' });
    const orbit = h('svg', { class: 'timer-orbit', viewBox: '0 0 200 200', 'aria-hidden': 'true' },
      h('circle', { class: 'ring', cx: 100, cy: 100, r: 80 }),
      h('circle', { class: 'ring inner', cx: 100, cy: 100, r: 56 }),
      h('circle', { class: 'core', cx: 100, cy: 100, r: 26 }),
      trail, moon);
    frame.field.append(orbit);

    const btn = button('Start timer', press);
    const hint = h('p', { class: 'kbd-hint' }, 'or press ', h('kbd', {}, 'Space'));
    frame.actions.append(btn, hint);

    function stopTimer() {
      if (done) return;
      done = true;
      const elapsed = (performance.now() - startTime) / 1000;
      sound.lock();
      finish(percentErrorScore(elapsed, target), {
        target: `${target.toFixed(1)} s`,
        you: `${elapsed.toFixed(2)} s`,
      });
    }

    function press() {
      if (phase === 'ready') {
        phase = 'running';
        startTime = performance.now();
        sound.start();
        btn.textContent = 'Stop timer';
        orbit.classList.add('running');
        frame.setPrompt(undefined, 'Timer running…');
      } else {
        stopTimer();
      }
    }

    const onKey = (e) => {
      if (e.code !== 'Space' || e.repeat) return;
      e.preventDefault();
      // Avoid a double press when the button itself has focus
      if (document.activeElement === btn) return;
      press();
    };
    window.addEventListener('keydown', onKey);

    let angle = -Math.PI / 2;
    const stopLoop = loop((dt, t) => {
      // Speed wobbles from two out-of-sync waves so it can't be used as a clock
      const speed = phase === 'running'
        ? 1.6 + 0.9 * Math.sin(t * 1.3) + 0.6 * Math.sin(t * 3.7 + 1)
        : 0.25;
      angle += speed * dt;
      const x = 100 + 80 * Math.cos(angle);
      const y = 100 + 80 * Math.sin(angle);
      moon.setAttribute('cx', x.toFixed(2));
      moon.setAttribute('cy', y.toFixed(2));
      const tail = angle - 0.6;
      trail.setAttribute('d',
        `M ${100 + 80 * Math.cos(tail)} ${100 + 80 * Math.sin(tail)} A 80 80 0 0 1 ${x} ${y}`);

      if (phase === 'running' && (performance.now() - startTime) / 1000 >= AUTO_STOP) {
        stopTimer();
      }
    });

    return () => {
      stopLoop();
      window.removeEventListener('keydown', onKey);
    };
  },
};
