// Small DOM + canvas helpers shared by every screen and game.

const SVG_NS = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'g', 'circle', 'path', 'line', 'polygon',
  'polyline', 'rect', 'text', 'defs', 'clipPath', 'ellipse']);

// h('div', {class: 'x', onclick: fn}, child, 'text', ...)
export function h(tag, attrs = {}, ...children) {
  const isSvg = SVG_TAGS.has(tag);
  const el = isSvg ? document.createElementNS(SVG_NS, tag) : document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2), value);
    } else if (key === 'style' && typeof value === 'object') {
      Object.assign(el.style, value);
    } else {
      el.setAttribute(key, value === true ? '' : value);
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

export function button(label, onClick, cls = 'btn') {
  return h('button', { class: cls, type: 'button', onclick: onClick }, label);
}

// Standard layout for a game: prompt on top, play field, actions below.
export function gameFrame(root, { title, sub }) {
  const titleEl = h('h2', { class: 'prompt-title' }, title);
  const subEl = h('p', { class: 'prompt-sub' }, sub || '');
  const field = h('div', { class: 'field' }, h('span', { class: 'corner-b' }));
  const actions = h('div', { class: 'actions' });
  root.append(h('section', { class: 'game' },
    h('div', { class: 'prompt' }, titleEl, subEl), field, actions));
  return {
    field,
    actions,
    setPrompt(title, sub) {
      if (title !== undefined && titleEl.textContent !== title) titleEl.textContent = title;
      if (sub !== undefined && subEl.textContent !== sub) subEl.textContent = sub;
    },
  };
}

// Sizes a canvas to its CSS box (crisp on retina) and returns a ready context.
export function fitCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(rect.width * dpr));
  const hgt = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== hgt) {
    canvas.width = w;
    canvas.height = hgt;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height };
}

// requestAnimationFrame loop with delta time (seconds). Returns a stop function.
export function loop(fn) {
  let id;
  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    fn(dt, now / 1000);
    id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

// Reads the active theme's colors so canvas drawings match the CSS.
export function palette() {
  const style = getComputedStyle(document.documentElement);
  const v = (name) => style.getPropertyValue(name).trim();
  return {
    bg: v('--bg'), raised: v('--bg-raised'), line: v('--line'),
    lineStrong: v('--line-strong'), text: v('--text'), dim: v('--text-dim'),
    accent: v('--accent'), violet: v('--violet'), signal: v('--signal'),
    glow: v('--glow'), fontData: v('--font-data'), fontBody: v('--font-body'),
  };
}

export function pointerPos(event, el) {
  const rect = el.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

export const rand = (lo, hi) => lo + Math.random() * (hi - lo);
export const randInt = (lo, hi) => Math.floor(rand(lo, hi + 1));
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const reducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let toastTimer;
export function toast(message, ms = 2600) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

// Glowing dot used for hand landmarks and handles
export function drawDot(ctx, x, y, color, r = 6, ring = null) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 12;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (ring) {
    ctx.strokeStyle = ring;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// Ring that fills while a gesture is held (0..1)
export function drawHoldRing(ctx, x, y, progress, color) {
  if (progress <= 0) return;
  ctx.save();
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(x, y, 26, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
