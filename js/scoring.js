// Scoring, percentile and verdict messages (ported from GameManager.py)

// Assumed bell curve of overall scores. These are estimates:
// change them if you collect real player scores.
export const SCORE_MEAN = 60;
export const SCORE_SD = 15;

// (minimum overall score, message), checked from the top down
const SCORE_MESSAGES = [
  [85, "wait you're goated"],
  [75, 'decent'],
  [65, 'I mean its alr..'],
  [55, 'lowk mid'],
  [45, 'lock in twin'],
  [35, 'recommend you meditate'],
  [0, 'get yo senses checked'],
];

// 100 for a perfect answer, minus 2 points per percent off
export function percentErrorScore(actual, target) {
  const percentError = Math.abs(actual - target) / target * 100;
  return Math.max(0, 100 - 2 * percentError);
}

export function overallScore(scores) {
  const values = Object.values(scores);
  if (values.length === 0) return 0;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

// Abramowitz & Stegun approximation of the error function
function erf(x) {
  const sign = Math.sign(x);
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t
    - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return sign * y;
}

export function percentile(score) {
  const z = (score - SCORE_MEAN) / SCORE_SD;
  const fraction = 0.5 * (1 + erf(z / Math.SQRT2));
  return Math.min(99, Math.max(1, Math.round(fraction * 100)));
}

export function scoreMessage(score) {
  for (const [minimum, message] of SCORE_MESSAGES) {
    if (score >= minimum) return message;
  }
  return SCORE_MESSAGES.at(-1)[1];
}

export function ordinal(n) {
  if (n % 100 >= 11 && n % 100 <= 13) return `${n}th`;
  return n + ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
}
