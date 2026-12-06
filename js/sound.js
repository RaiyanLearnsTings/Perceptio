// Tiny synthesized sound effects (Web Audio, no files needed).

const KEY = 'perceptio:muted';
let ctx = null;
let muted = localStorage.getItem(KEY) === '1';

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, duration, { type = 'sine', gain = 0.07, delay = 0, slideTo = null } = {}) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.01);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

export const sound = {
  click() { tone(520, 0.08, { type: 'triangle', gain: 0.05 }); },
  start() { tone(330, 0.25, { slideTo: 660, gain: 0.05 }); },
  lock() {
    tone(523, 0.09, { type: 'triangle' });
    tone(784, 0.18, { type: 'triangle', delay: 0.08 });
  },
  tick(progress = 0) { tone(700 + progress * 700, 0.03, { type: 'square', gain: 0.012 }); },
  phase() { tone(880, 0.12, { gain: 0.04 }); },
  reveal(score) {
    // Brighter chord for better scores
    const root = score >= 75 ? 523 : score >= 45 ? 440 : 330;
    const third = score >= 45 ? 1.26 : 1.19;
    [1, third, 1.5, 2].forEach((ratio, i) =>
      tone(root * ratio, 0.6, { delay: i * 0.06, gain: 0.035 }));
  },
  error() { tone(220, 0.25, { type: 'sawtooth', gain: 0.03, slideTo: 140 }); },

  get muted() { return muted; },
  toggle() {
    muted = !muted;
    localStorage.setItem(KEY, muted ? '1' : '0');
    if (!muted) this.click();
    return muted;
  },
};
