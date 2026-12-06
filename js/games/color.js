// Color: memorize a color for 3 seconds, then mix it from memory.

import { h, button, gameFrame, randInt } from '../ui.js';

const MEMORIZE_SECONDS = 3;
const MAX_COLOR_DISTANCE = Math.sqrt(3 * 255 ** 2);
const CHANNELS = ['R', 'G', 'B'];

const css = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;

export default {
  id: 'color',
  name: 'Color',
  sense: 'Color perception',
  howTo: 'A color shows for three seconds, then disappears. Mix it back from memory with the red, green and blue sliders.',

  mount(root, { finish, sound }) {
    const targetColor = [randInt(0, 255), randInt(0, 255), randInt(0, 255)];
    const playerColor = [128, 128, 128];
    const timers = [];

    const frame = gameFrame(root, { title: 'Memorize this color', sub: `${MEMORIZE_SECONDS}` });
    frame.field.classList.add('field--color');

    // ---------- Memorize phase ----------
    const sweep = h('circle', { class: 'sweep', cx: 50, cy: 50, r: 48, pathLength: 1 });
    const ring = h('svg', { class: 'countdown', viewBox: '0 0 100 100' },
      h('circle', { class: 'track', cx: 50, cy: 50, r: 48 }), sweep);
    const swatch = h('div', { class: 'swatch', style: { background: css(targetColor), color: css(targetColor) } });
    const swatchWrap = h('div', { class: 'swatch-wrap' }, ring, swatch);
    frame.field.append(swatchWrap);

    ring.style.setProperty('--dur', `${MEMORIZE_SECONDS}s`);
    requestAnimationFrame(() => ring.classList.add('run'));

    for (let s = MEMORIZE_SECONDS - 1; s >= 1; s--) {
      timers.push(setTimeout(() => {
        frame.setPrompt(undefined, `${s}`);
        sound.tick(0.2);
      }, (MEMORIZE_SECONDS - s) * 1000));
    }
    timers.push(setTimeout(startMixing, MEMORIZE_SECONDS * 1000));

    // ---------- Mix phase ----------
    function startMixing() {
      sound.phase();
      frame.setPrompt('Match the color you saw', 'Drag the sliders, then lock in');
      frame.field.replaceChildren(h('span', { class: 'corner-b' }));

      const preview = h('div', { class: 'swatch' });
      const sliders = CHANNELS.map((name, i) => {
        const input = h('input', {
          type: 'range', min: 0, max: 255, value: playerColor[i], id: `ch-${name}`,
          'aria-label': `${name} channel`,
        });
        const out = h('output', { for: `ch-${name}` }, playerColor[i]);
        input.addEventListener('input', () => {
          playerColor[i] = Number(input.value);
          out.textContent = input.value;
          update();
        });
        return { input, row: h('div', { class: 'slider-row' }, h('label', { for: `ch-${name}` }, name), input, out) };
      });

      // Each track shows what that slider does, given the other two channels
      function update() {
        preview.style.background = css(playerColor);
        preview.style.color = css(playerColor);
        sliders.forEach(({ input }, i) => {
          const lo = [...playerColor]; lo[i] = 0;
          const hi = [...playerColor]; hi[i] = 255;
          input.style.setProperty('--track', `linear-gradient(90deg, ${css(lo)}, ${css(hi)})`);
        });
      }
      update();

      frame.field.append(
        h('div', { class: 'swatch-wrap small' }, preview),
        h('div', { class: 'sliders' }, sliders.map((s) => s.row)));

      frame.actions.append(button('Lock in', () => {
        sound.lock();
        const [r1, g1, b1] = targetColor;
        const [r2, g2, b2] = playerColor;
        const distance = Math.hypot(r1 - r2, g1 - g2, b1 - b2);
        const score = Math.max(0, 100 - distance / MAX_COLOR_DISTANCE * 200);
        finish(score, {
          target: `${r1}, ${g1}, ${b1}`,
          you: `${r2}, ${g2}, ${b2}`,
          colors: [css(targetColor), css(playerColor)],
        });
      }));
    }

    return () => timers.forEach(clearTimeout);
  },
};
