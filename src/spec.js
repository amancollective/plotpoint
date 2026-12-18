// Reads a chart request, from a URL's query or a JSON body, checks it and
// fills in defaults. Problems become plain sentences.

export const TYPES = ['line', 'area', 'bar', 'hbar', 'pie', 'donut', 'sparkline'];

export const LIMITS = {
  points: 1000,      // values per series
  series: 12,
  cells: 5000,       // values in total
  text: 120,         // characters in a title or label
  minWidth: 60, maxWidth: 2000,
  minHeight: 30, maxHeight: 2000,
};

export class SpecError extends Error {
  constructor(message) { super(message); this.name = 'SpecError'; this.status = 400; }
}

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export function colour(v) {
  if (v == null || v === '') return null;
  const s = String(v).trim();
  if (!HEX.test(s)) return undefined;
  let h = s.replace('#', '').toUpperCase();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return `#${h}`;
}

const text = (v, where) => {
  if (v == null) return '';
  const s = String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (s.length > LIMITS.text) throw new SpecError(`${where} is too long. Keep it under ${LIMITS.text} characters.`);
  return s;
};

const num = (v) => {
  if (v === null || v === undefined || v === '' || v === 'null' || v === '_') return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim().replace(/,/g, ''));
  return Number.isFinite(n) ? n : undefined;
};

const bool = (v, fallback) => {
  if (v == null || v === '') return fallback;
  if (typeof v === 'boolean') return v;
  return !/^(0|false|no|off)$/i.test(String(v));
};

const int = (v, where, lo, hi, fallback) => {
  if (v == null || v === '') return fallback;
  const n = Number(v);
  if (!Number.isInteger(n)) throw new SpecError(`${where} should be a whole number of pixels, like ${fallback}.`);
  if (n < lo || n > hi) throw new SpecError(`${where} should be between ${lo} and ${hi} pixels.`);
  return n;
};

// Splits "a,b,c". A list with a "|" in it is split on "|" instead, so labels can hold commas.
const splitList = (s) => (String(s).includes('|') ? String(s).split('|') : String(s).split(','));

/**
 * Turns URL query parameters into the same shape as a JSON request.
 * Short names: t=type, l=labels, d=data, n=names, c=colors, w=width, h=height.
 * Several series: data=1,2,3|4,5,6 with names=Sales|Costs.
 * @param {URLSearchParams} q
 */
export function fromQuery(q) {
  const get = (...keys) => { for (const k of keys) if (q.has(k)) return q.get(k); return undefined; };
  const raw = {};
  for (const [k, ks] of Object.entries({
    type: ['type', 't'], title: ['title'], subtitle: ['subtitle'], width: ['width', 'w'], height: ['height', 'h'],
    theme: ['theme'], format: ['format', 'f'], stacked: ['stacked'], legend: ['legend'], min: ['min'], max: ['max'],
    prefix: ['prefix'], suffix: ['suffix'], decimals: ['decimals'], background: ['background', 'bg'], scale: ['scale'],
    values: ['values'], grid: ['grid'], smooth: ['smooth'], dots: ['dots'],
  })) { const v = get(...ks); if (v !== undefined) raw[k] = v; }

  const labels = get('labels', 'l');
  if (labels !== undefined) raw.labels = labels === '' ? [] : splitList(labels);
  const data = get('data', 'd');
  const names = get('names', 'n');
  const colors = get('colors', 'colours', 'c');
  if (data !== undefined) {
    const groups = String(data).split('|');
    const nameList = names ? String(names).split('|') : [];
    raw.series = groups.map((g, i) => ({ name: nameList[i] ?? '', data: g === '' ? [] : g.split(',') }));
  }
  if (colors !== undefined) raw.colors = String(colors).split(/[,|]/);
  return raw;
}

/**
 * Checks a request and fills in defaults.
 * @param {object} raw  from fromQuery or a parsed JSON body
 */
export function normalise(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new SpecError('Send the chart settings as a JSON object, like {"type": "bar", "data": [1, 2, 3]}.');
  const type = String(raw.type ?? 'line').trim().toLowerCase();
  if (!TYPES.includes(type)) throw new SpecError(`"${text(raw.type, 'The type').slice(0, 30)}" isn't a chart type Plotpoint knows. Use one of: ${TYPES.join(', ')}.`);

  let seriesIn = raw.series;
  if (seriesIn == null && raw.data != null) seriesIn = [{ name: raw.name ?? '', data: raw.data }];
  if (!Array.isArray(seriesIn) || !seriesIn.length) throw new SpecError('Add some numbers to chart, like data=12,19,7.');
  if (seriesIn.every((s) => typeof s === 'number' || typeof s === 'string' || s === null)) seriesIn = [{ data: seriesIn }];
  if (seriesIn.length > LIMITS.series) throw new SpecError(`A chart can have up to ${LIMITS.series} series.`);

  const colourList = Array.isArray(raw.colors ?? raw.colours) ? (raw.colors ?? raw.colours) : [];
  let cells = 0;
  const series = seriesIn.map((s, i) => {
    const obj = Array.isArray(s) ? { data: s } : s && typeof s === 'object' ? s : null;
    if (!obj || !Array.isArray(obj.data)) throw new SpecError(`Series ${i + 1} needs a list of numbers under "data".`);
    if (obj.data.length > LIMITS.points) throw new SpecError(`Series ${i + 1} has ${obj.data.length} values. The most is ${LIMITS.points}.`);
    cells += obj.data.length;
    const data = obj.data.map((v, j) => {
      const n = num(v);
      if (n === undefined) throw new SpecError(`Series ${i + 1}, value ${j + 1}: "${String(v).slice(0, 20)}" isn't a number. Leave it empty for a gap.`);
      return n;
    });
    const c = colour(obj.color ?? obj.colour);
    if (c === undefined) throw new SpecError(`Series ${i + 1}: "${String(obj.color ?? obj.colour).slice(0, 20)}" isn't a colour. Use a hex code like 2F6BFF.`);
    return { name: text(obj.name, `The name of series ${i + 1}`), data, color: c };
  });
  if (colourList.length > 50) throw new SpecError('Give up to 50 colours.');
  const palette = colourList.map((v, i) => {
    const c = colour(v);
    if (!c) throw new SpecError(`Colour ${i + 1}: "${String(v).slice(0, 20)}" isn't a colour. Use hex codes like 2F6BFF,FF4D6D.`);
    return c;
  });
  if (cells > LIMITS.cells) throw new SpecError(`That's ${cells} values in total. The most is ${LIMITS.cells}.`);
  if (!series.some((s) => s.data.some((v) => v !== null))) throw new SpecError('Add some numbers to chart, like data=12,19,7.');

  const longest = Math.max(...series.map((s) => s.data.length));
  let labels = raw.labels == null ? [] : raw.labels;
  if (typeof labels === 'string') labels = splitList(labels);
  if (!Array.isArray(labels)) throw new SpecError('"labels" should be a list, like ["Jan", "Feb", "Mar"].');
  if (labels.length > LIMITS.points) throw new SpecError(`There can be up to ${LIMITS.points} labels.`);
  labels = labels.map((l, i) => text(l, `Label ${i + 1}`));
  while (labels.length < longest) labels.push('');

  if (type === 'pie' || type === 'donut') {
    const first = series[0].data;
    if (first.some((v) => v !== null && v < 0)) throw new SpecError('Pie and donut charts need values of 0 or more.');
    if (!first.some((v) => v > 0)) throw new SpecError('Pie and donut charts need at least one value above 0.');
  }

  const sparkline = type === 'sparkline';
  const theme = String(raw.theme ?? 'light').toLowerCase();
  if (!['light', 'dark'].includes(theme)) throw new SpecError('"theme" should be light or dark.');
  const format = String(raw.format ?? 'svg').toLowerCase();
  if (!['svg', 'png'].includes(format)) throw new SpecError('"format" should be svg or png.');

  let background = null;
  if (raw.background != null && raw.background !== '') {
    if (String(raw.background).toLowerCase() === 'transparent') background = 'transparent';
    else {
      background = colour(raw.background);
      if (!background) throw new SpecError('"background" should be a hex colour like FFFFFF, or transparent.');
    }
  }

  const min = num(raw.min), max = num(raw.max);
  if (min === undefined || max === undefined) throw new SpecError('"min" and "max" should be numbers.');
  if (min != null && max != null && min >= max) throw new SpecError('"min" should be smaller than "max".');

  let decimals = raw.decimals == null || raw.decimals === '' ? null : Number(raw.decimals);
  if (decimals != null && !(Number.isInteger(decimals) && decimals >= 0 && decimals <= 6)) throw new SpecError('"decimals" should be a whole number from 0 to 6.');

  const scale = raw.scale == null || raw.scale === '' ? 2 : Number(raw.scale);
  if (!(scale >= 1 && scale <= 4)) throw new SpecError('"scale" should be between 1 and 4.');

  return {
    type,
    title: sparkline ? '' : text(raw.title, 'The title'),
    subtitle: sparkline ? '' : text(raw.subtitle, 'The subtitle'),
    labels,
    series,
    palette,
    width: int(raw.width, '"width"', LIMITS.minWidth, LIMITS.maxWidth, sparkline ? 160 : 600),
    height: int(raw.height, '"height"', LIMITS.minHeight, LIMITS.maxHeight, sparkline ? 40 : (type === 'pie' || type === 'donut') ? 360 : 320),
    theme,
    format,
    scale,
    background,
    stacked: bool(raw.stacked, false),
    legend: bool(raw.legend, series.length > 1 || type === 'pie' || type === 'donut'),
    values: bool(raw.values, false),
    grid: bool(raw.grid, true),
    smooth: bool(raw.smooth, false),
    dots: raw.dots == null || raw.dots === '' ? null : bool(raw.dots, null),
    min, max,
    prefix: text(raw.prefix, '"prefix"').slice(0, 8),
    suffix: text(raw.suffix, '"suffix"').slice(0, 8),
    decimals,
  };
}

/** A stable key for a checked spec, for caching. */
export const keyOf = (spec) => JSON.stringify(spec);

/** Builds the query string for a spec, the reverse of fromQuery. Used by the playground. */
export function toQuery(spec) {
  const q = new URLSearchParams();
  const d = normalise({ type: spec.type, data: [1] });
  q.set('type', spec.type);
  if (spec.title) q.set('title', spec.title);
  if (spec.subtitle) q.set('subtitle', spec.subtitle);
  if (spec.labels.some(Boolean)) q.set('labels', spec.labels.some((l) => l.includes(',')) ? spec.labels.join('|') : spec.labels.join(','));
  q.set('data', spec.series.map((s) => s.data.map((v) => (v == null ? '' : v)).join(',')).join('|'));
  if (spec.series.some((s) => s.name)) q.set('names', spec.series.map((s) => s.name.replace(/\|/g, '/')).join('|'));
  if (spec.palette.length) q.set('colors', spec.palette.map((c) => c.replace('#', '')).join(','));
  if (spec.width !== d.width) q.set('width', spec.width);
  if (spec.height !== d.height) q.set('height', spec.height);
  for (const k of ['theme', 'format']) if (spec[k] !== d[k]) q.set(k, spec[k]);
  for (const k of ['stacked', 'values', 'smooth']) if (spec[k]) q.set(k, '1');
  if (!spec.grid) q.set('grid', '0');
  const legendDefault = spec.series.length > 1 || spec.type === 'pie' || spec.type === 'donut';
  if (spec.legend !== legendDefault) q.set('legend', spec.legend ? '1' : '0');
  if (spec.background) q.set('background', spec.background.replace('#', ''));
  for (const k of ['min', 'max', 'decimals']) if (spec[k] != null) q.set(k, spec[k]);
  for (const k of ['prefix', 'suffix']) if (spec[k]) q.set(k, spec[k]);
  if (spec.scale !== 2) q.set('scale', spec.scale);
  return q.toString();
}
