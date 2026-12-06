// Results visuals: your scores as a constellation (radar chart) and your
// place on the bell curve of players.

import { h } from './ui.js';
import { SCORE_MEAN, SCORE_SD, percentile, ordinal } from './scoring.js';

const CX = 200, CY = 185, R = 120;

function radarPoint(i, n, percent) {
  const angle = (-90 + 360 * i / n) * Math.PI / 180;
  const r = R * percent / 100;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

const pointsAttr = (pts) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export function constellation(order, scores, games) {
  const n = order.length;
  const svg = h('svg', {
    class: 'constellation', viewBox: '-40 0 480 370', role: 'img',
    'aria-label': 'Score per challenge: ' +
      order.map((id) => `${games[id].name} ${Math.round(scores[id])}`).join(', '),
  });

  // Guide rings and spokes
  for (const percent of [25, 50, 75, 100]) {
    svg.append(h('polygon', {
      class: 'ring',
      points: pointsAttr(order.map((_, i) => radarPoint(i, n, percent))),
    }));
  }
  order.forEach((_, i) => {
    const [x, y] = radarPoint(i, n, 100);
    svg.append(h('line', { class: 'spoke', x1: CX, y1: CY, x2: x, y2: y }));
  });

  // Your shape (kept above 2 so it's never a single point)
  const shape = order.map((id, i) => radarPoint(i, n, Math.min(100, Math.max(2, scores[id]))));
  svg.append(h('polygon', { class: 'shape-fill', points: pointsAttr(shape) }));
  svg.append(h('polygon', { class: 'shape-line', points: pointsAttr(shape), pathLength: 1 }));

  // Stars appear in order as the line reaches them
  shape.forEach(([x, y], i) => {
    svg.append(h('circle', {
      class: 'node', cx: x, cy: y, r: 4.5,
      style: { animationDelay: `${0.3 + 1.6 * i / n}s` },
    }));
  });

  // Labels just outside each spoke
  order.forEach((id, i) => {
    const [x, y] = radarPoint(i, n, 128);
    const anchor = Math.abs(x - CX) < 10 ? 'middle' : x > CX ? 'start' : 'end';
    svg.append(h('text', { class: 'label', x, y: y - 3, 'text-anchor': anchor }, games[id].name));
    svg.append(h('text', { class: 'value', x, y: y + 13, 'text-anchor': anchor }, Math.round(scores[id])));
  });

  return svg;
}

export function bellCurve(overall) {
  const W = 400, BASE = 120, HEIGHT = 80;
  const MID = W / 2, PX_PER_SD = 58;
  const LEFT = MID - 3 * PX_PER_SD, RIGHT = MID + 3 * PX_PER_SD;
  const curveY = (x) => {
    const z = (x - MID) / PX_PER_SD;
    return BASE - HEIGHT * Math.exp(-z * z / 2);
  };
  const area = (from, to) => {
    let d = `M ${from} ${BASE}`;
    for (let x = from; x <= to; x += 3) d += ` L ${x} ${curveY(x).toFixed(2)}`;
    return d + ` L ${to} ${curveY(to).toFixed(2)} L ${to} ${BASE} Z`;
  };
  let line = `M ${LEFT} ${curveY(LEFT)}`;
  for (let x = LEFT; x <= RIGHT; x += 3) line += ` L ${x} ${curveY(x).toFixed(2)}`;

  const playerX = Math.min(RIGHT, Math.max(LEFT, MID + (overall - SCORE_MEAN) / SCORE_SD * PX_PER_SD));
  const pct = percentile(overall);
  const labelX = Math.min(W - 70, Math.max(70, playerX));

  return h('svg', {
    class: 'curve', viewBox: `0 0 ${W} 150`, role: 'img',
    'aria-label': `You scored higher than about ${pct}% of players`,
  },
    h('path', { class: 'area', d: area(LEFT, RIGHT) }),
    h('g', { class: 'reveal', style: { transformOrigin: `${LEFT}px 0` } },
      h('path', { class: 'beat', d: area(LEFT, playerX) })),
    h('path', { class: 'outline', d: line }),
    h('line', { class: 'axis', x1: LEFT - 20, y1: BASE, x2: RIGHT + 20, y2: BASE }),
    h('line', { class: 'mean', x1: MID, y1: BASE, x2: MID, y2: curveY(MID) }),
    h('line', { class: 'marker', x1: playerX, y1: BASE, x2: playerX, y2: 26 }),
    h('text', { class: 'pct', x: labelX, y: 18, 'text-anchor': 'middle' }, `${ordinal(pct)} percentile`),
    h('text', { x: MID, y: BASE + 20, 'text-anchor': 'middle' }, 'average'),
  );
}
