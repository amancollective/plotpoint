// Axis maths: nice tick values and number formats. No dependencies, runs in
// Node and in the browser.

const niceNum = (range, round) => {
  const exp = Math.floor(Math.log10(range));
  const f = range / 10 ** exp;
  let nf;
  if (round) nf = f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10;
  else nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
  return nf * 10 ** exp;
};

/**
 * Nice, round tick values that cover min..max.
 * @returns {{ min: number, max: number, step: number, values: number[] }}
 */
export function ticks(min, max, count = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) { min = 0; max = 1; }
  if (min === max) {
    if (min === 0) max = 1;
    else if (min > 0) min = 0;
    else max = 0;
  }
  if (min > max) [min, max] = [max, min];
  const step = niceNum(niceNum(max - min, false) / Math.max(1, count - 1), true);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const values = [];
  for (let v = lo, i = 0; v <= hi + step / 2 && i < 50; v += step, i++) values.push(clean(v));
  return { min: clean(lo), max: clean(hi), step, values };
}

// Removes floating point noise like 0.30000000000000004.
const clean = (v) => Number(v.toPrecision(12));

/** The smallest and largest of the values, ignoring gaps, optionally including zero. */
export function extent(values, { zero = false } = {}) {
  let lo = Infinity, hi = -Infinity;
  for (const v of values) if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo === Infinity) { lo = 0; hi = 1; }
  if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  return [lo, hi];
}

const COMPACT = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'k']];

/**
 * Formats a number for a label.
 * @param {number} v
 * @param {{ prefix?: string, suffix?: string, decimals?: number|null, compact?: boolean }} o
 */
export function format(v, { prefix = '', suffix = '', decimals = null, compact = true } = {}) {
  if (!Number.isFinite(v)) return '';
  const sign = v < 0 ? '-' : '';
  let a = Math.abs(v);
  let unit = '';
  if (compact) for (const [n, u] of COMPACT) if (a >= n) { a /= n; unit = u; break; }
  const d = decimals ?? (unit ? (a < 10 ? 1 : 0) : a === 0 || Number.isInteger(a) ? 0 : a < 1 ? 2 : a < 100 ? 1 : 0);
  let s = a.toFixed(d);
  if (decimals == null && s.includes('.')) s = s.replace(/\.?0+$/, '');
  s = s.replace(/^(\d+)/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  return `${sign}${prefix}${s}${unit}${suffix}`;
}
