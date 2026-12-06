// Visual themes ("modes").
//
// A theme is two things:
//   1. a [data-theme="name"] block of CSS variables in css/style.css
//   2. an entry below with a background renderer for the #sky canvas
//
// To add a mode later, add both and it shows up in the theme button
// (the button stays hidden while only one theme exists).

import { palette, reducedMotion } from './ui.js';

const KEY = 'perceptio:theme';

// ---------- Cosmos: slowly turning starfield with shooting stars ----------

function cosmosBackground(canvas) {
  const ctx = canvas.getContext('2d');
  let stars = [];
  let meteors = [];
  let w = 0, hgt = 0, dpr = 1;
  let spin = 0;
  let calm = false;          // dimmer + slower during games
  let calmLevel = 0;         // eases toward calm
  let nextMeteor = 4;
  let colors = palette();

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    w = window.innerWidth;
    hgt = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = hgt * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Stars placed in polar coordinates around a pivot below the screen,
    // so the whole sky rotates like a long-exposure night sky.
    const radius = Math.hypot(w, hgt) * 1.25;
    const count = Math.round((w * hgt) / 4200);
    stars = Array.from({ length: count }, () => {
      const depth = Math.random();
      return {
        angle: Math.random() * Math.PI * 2,
        r: Math.sqrt(Math.random()) * radius,
        size: 0.4 + depth * 1.4,
        depth,
        twinkle: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 2,
        tint: Math.random() < 0.12 ? 'warm' : Math.random() < 0.2 ? 'violet' : 'white',
      };
    });
  }

  function spawnMeteor() {
    const fromLeft = Math.random() < 0.5;
    meteors.push({
      x: fromLeft ? Math.random() * w * 0.5 : w * 0.5 + Math.random() * w * 0.5,
      y: Math.random() * hgt * 0.4,
      vx: (fromLeft ? 1 : -1) * (500 + Math.random() * 300),
      vy: 180 + Math.random() * 140,
      life: 1,
    });
  }

  function draw(dt, t) {
    calmLevel += ((calm ? 1 : 0) - calmLevel) * Math.min(1, dt * 2);
    spin += dt * 0.006 * (1 - calmLevel * 0.8);

    ctx.clearRect(0, 0, w, hgt);
    const px = w / 2, py = hgt * 1.15;     // pivot
    const dimming = 1 - calmLevel * 0.55;

    for (const s of stars) {
      const a = s.angle + spin * (0.6 + s.depth * 0.4);
      const x = px + Math.cos(a) * s.r;
      const y = py + Math.sin(a) * s.r;
      if (x < -4 || x > w + 4 || y < -4 || y > hgt + 4) continue;
      const flicker = 0.55 + 0.45 * Math.sin(t * s.speed + s.twinkle);
      ctx.globalAlpha = (0.25 + s.depth * 0.6) * flicker * dimming;
      ctx.fillStyle = s.tint === 'warm' ? colors.accent
        : s.tint === 'violet' ? colors.violet : colors.text;
      ctx.beginPath();
      ctx.arc(x, y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shooting stars, only outside of games
    nextMeteor -= dt;
    if (nextMeteor <= 0 && !calm) {
      spawnMeteor();
      nextMeteor = 6 + Math.random() * 10;
    }
    for (const m of meteors) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt * 0.9;
      const len = 0.12;
      const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * len, m.y - m.vy * len);
      grad.addColorStop(0, colors.text);
      grad.addColorStop(1, 'transparent');
      ctx.globalAlpha = Math.max(0, m.life) * dimming;
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x - m.vx * len, m.y - m.vy * len);
      ctx.stroke();
    }
    meteors = meteors.filter((m) => m.life > 0);
    ctx.globalAlpha = 1;
  }

  resize();
  window.addEventListener('resize', resize);

  let rafId = null;
  let last = performance.now();
  const frame = (now) => {
    draw(Math.min(0.1, (now - last) / 1000), now / 1000);
    last = now;
    rafId = requestAnimationFrame(frame);
  };
  if (reducedMotion()) draw(0, 0);
  else rafId = requestAnimationFrame(frame);

  return {
    setCalm(value) { calm = value; },
    refreshColors() { colors = palette(); if (reducedMotion()) draw(0, 0); },
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    },
  };
}

// ---------- Registry ----------

export const THEMES = {
  cosmos: { label: 'Cosmos', background: cosmosBackground },
  // light: { label: 'Lab', background: labBackground },   <- future modes go here
};

let current = null;
let background = null;

export function applyTheme(name) {
  if (!THEMES[name]) name = Object.keys(THEMES)[0];
  current = name;
  document.documentElement.dataset.theme = name;
  localStorage.setItem(KEY, name);

  if (background) background.destroy();
  background = THEMES[name].background(document.getElementById('sky'));
}

export function initTheme() {
  applyTheme(localStorage.getItem(KEY) || 'cosmos');

  const names = Object.keys(THEMES);
  const btn = document.getElementById('theme-btn');
  if (names.length > 1) {
    btn.hidden = false;
    const label = () => btn.setAttribute('aria-label', `Theme: ${THEMES[current].label}. Switch theme`);
    label();
    btn.addEventListener('click', () => {
      applyTheme(names[(names.indexOf(current) + 1) % names.length]);
      label();
    });
  }
}

// Games call this so the background quiets down while you concentrate
export function setCalm(value) {
  document.body.classList.toggle('in-game', value);
  if (background) background.setCalm(value);
}
