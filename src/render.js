// Draws a checked chart spec as SVG. No dependencies and no DOM, so it runs
// the same in Node and in the browser.

import { ticks, extent, format } from './scale.js';

export const THEMES = {
  light: {
    bg: '#FFFFFF', text: '#0B1533', muted: '#4A5578', grid: '#E3E8F5', axis: '#B9C2DB',
    palette: ['#2F6BFF', '#FF4D6D', '#F5A524', '#12A594', '#7A5AF8', '#0B1533', '#E8590C', '#8A94B0', '#00A3D9', '#C2255C', '#5C940D', '#6741D9'],
  },
  dark: {
    bg: '#0B1533', text: '#F3F6FF', muted: '#A9B3CF', grid: '#1E2A4D', axis: '#3A4770',
    palette: ['#6E9BFF', '#FF7A93', '#FFC24D', '#3CCBB6', '#A38BFF', '#F3F6FF', '#FF8A4C', '#B5BDD3', '#4CC9F0', '#F06595', '#94D82D', '#9775FA'],
  },
};

export const FONT = "Figtree, 'Helvetica Neue', Helvetica, Arial, sans-serif";

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const r1 = (n) => Math.round(n * 10) / 10;

// A close enough estimate of text width, so labels can be laid out without a font engine.
export function textWidth(s, size) {
  let w = 0;
  for (const ch of String(s)) {
    if ('iIl.,:;\'|!j()[]{}ftr '.includes(ch)) w += ch === ' ' ? 0.27 : 0.3;
    else if ('mwMW@%'.includes(ch)) w += 0.86;
    else if (/[A-Z]/.test(ch)) w += 0.66;
    else if (/[0-9]/.test(ch)) w += 0.57;
    else if (ch.codePointAt(0) > 0x2e80) w += 1;
    else w += 0.53;
  }
  return w * size;
}

// Shortens text to fit a width, with an ellipsis.
export function fit(s, maxWidth, size) {
  s = String(s);
  if (textWidth(s, size) <= maxWidth) return s;
  const chars = [...s];
  while (chars.length > 1 && textWidth(chars.join('') + '…', size) > maxWidth) chars.pop();
  return chars.length <= 1 && textWidth(chars.join('') + '…', size) > maxWidth ? '' : chars.join('').trimEnd() + '…';
}

// Breaks text into lines that fit a width.
export function wrap(s, maxWidth, size, maxLines = 4) {
  const words = String(s).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (textWidth(next, size) <= maxWidth || !line) line = next;
    else { lines.push(line); line = w; }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = fit(lines[maxLines - 1] + '…', maxWidth, size); }
  return lines.map((l) => fit(l, maxWidth, size));
}

const text = (x, y, s, o = {}) => {
  const a = [`x="${r1(x)}"`, `y="${r1(y)}"`];
  if (o.size) a.push(`font-size="${o.size}"`);
  if (o.weight) a.push(`font-weight="${o.weight}"`);
  if (o.fill) a.push(`fill="${o.fill}"`);
  if (o.anchor) a.push(`text-anchor="${o.anchor}"`);
  if (o.baseline) a.push(`dominant-baseline="${o.baseline}"`);
  return `<text ${a.join(' ')}>${esc(s)}</text>`;
};

// A smooth line through points that never overshoots them (monotone cubic).
function smoothPath(pts) {
  const n = pts.length;
  if (n < 3) return linePath(pts);
  const dx = [], dy = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; dy[i] = pts[i + 1][1] - pts[i][1]; m[i] = dx[i] ? dy[i] / dx[i] : 0; }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
  t[n - 1] = m[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b;
    if (h > 9) { const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${r1(pts[i][0] + h)},${r1(pts[i][1] + t[i] * h)} ${r1(pts[i + 1][0] - h)},${r1(pts[i + 1][1] - t[i + 1] * h)} ${r1(pts[i + 1][0])},${r1(pts[i + 1][1])}`;
  }
  return d;
}
const linePath = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])},${r1(p[1])}`).join('');

// Splits a series into runs without gaps.
function runs(values, xOf, yOf) {
  const out = [];
  let cur = [];
  values.forEach((v, i) => {
    if (v == null) { if (cur.length) out.push(cur); cur = []; }
    else cur.push([xOf(i), yOf(v), i]);
  });
  if (cur.length) out.push(cur);
  return out;
}

function legendRows(items, maxWidth, size = 12) {
  const rows = [[]];
  let w = 0;
  for (const it of items) {
    const iw = 12 + 6 + textWidth(it.label, size) + 16;
    if (w + iw > maxWidth && rows.at(-1).length) { rows.push([]); w = 0; }
    rows.at(-1).push({ ...it, w: iw });
    w += iw;
  }
  return rows;
}

function drawLegend(rows, x, y, t, size = 12, line = false) {
  const out = [];
  rows.forEach((row, ri) => {
    let cx = x;
    const cy = y + ri * 20;
    for (const it of row) {
      out.push(line
        ? `<rect x="${r1(cx)}" y="${r1(cy - 1.5)}" width="12" height="3" rx="1.5" fill="${it.colour}"/>`
        : `<rect x="${r1(cx)}" y="${r1(cy - 5)}" width="10" height="10" rx="2.5" fill="${it.colour}"/>`);
      out.push(text(cx + 18, cy, fit(it.label, 220, size), { size, fill: t.muted, baseline: 'central' }));
      cx += it.w;
    }
  });
  return out.join('');
}

/**
 * @param {ReturnType<import('./spec.js').normalise>} spec
 * @returns {string} SVG
 */
export function render(spec) {
  const t = THEMES[spec.theme] || THEMES.light;
  const W = spec.width, H = spec.height;
  const palette = spec.palette?.length ? spec.palette : t.palette;
  const colourAt = (i) => palette[i % palette.length];
  const seriesColour = (i) => spec.series[i].color || colourAt(i);
  const fmt = (v) => format(v, { prefix: spec.prefix, suffix: spec.suffix, decimals: spec.decimals });
  const body = [];

  const bg = spec.background === 'transparent' ? null : spec.background || t.bg;
  if (bg) body.push(`<rect width="${W}" height="${H}" fill="${bg}"/>`);

  if (spec.type === 'sparkline') body.push(sparkline(spec, W, H, seriesColour(0)));
  else {
    const pad = Math.round(Math.max(8, Math.min(20, Math.min(W, H) * 0.05)));
    let top = pad;
    const innerW = W - pad * 2;
    if (spec.title) {
      const size = W < 320 ? 14 : 17;
      body.push(text(pad, top + size * 0.8, fit(spec.title, innerW, size), { size, weight: 600, fill: t.text }));
      top += size + 6;
    }
    if (spec.subtitle) {
      body.push(text(pad, top + 10, fit(spec.subtitle, innerW, 12.5), { size: 12.5, fill: t.muted }));
      top += 19;
    }
    if (spec.title || spec.subtitle) top += 8;
    const box = { x: pad, y: top, w: innerW, h: H - top - pad };
    if (spec.type === 'pie' || spec.type === 'donut') body.push(pie(spec, box, t, colourAt, fmt));
    else {
      if (spec.legend && spec.series.some((s, i) => s.name || spec.series.length > 1)) {
        const items = spec.series.map((s, i) => ({ label: s.name || `Series ${i + 1}`, colour: seriesColour(i) }));
        const rows = legendRows(items, box.w);
        body.push(drawLegend(rows, box.x, box.y + 6, t, 12, spec.type === 'line'));
        box.y += rows.length * 20 + 4;
        box.h -= rows.length * 20 + 4;
      }
      if (box.h < 20 || box.w < 40) body.push(text(W / 2, H / 2, 'Too small to draw', { size: 11, fill: t.muted, anchor: 'middle' }));
      else body.push(spec.type === 'hbar' ? hbar(spec, box, t, seriesColour, fmt) : cartesian(spec, box, t, seriesColour, fmt));
    }
  }

  const label = spec.title || `${spec.type === 'hbar' ? 'Bar' : spec.type[0].toUpperCase() + spec.type.slice(1)} chart`;
  const desc = describe(spec, fmt);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}" font-family="${esc(FONT)}">`
    + `<title>${esc(label)}</title><desc>${esc(desc)}</desc>${body.join('')}</svg>`;
}

// A short text version of the data for screen readers.
function describe(spec, fmt) {
  const parts = spec.series.map((s, i) => {
    const name = s.name || (spec.series.length > 1 ? `Series ${i + 1}` : '');
    const vals = s.data.slice(0, 40).map((v, j) => `${spec.labels[j] ? spec.labels[j] + ' ' : ''}${v == null ? 'no value' : fmt(v)}`).join(', ');
    return `${name ? name + ': ' : ''}${vals}${s.data.length > 40 ? ', and more' : ''}`;
  });
  return parts.join('. ').slice(0, 1500);
}

function cartesian(spec, box, t, colourOf, fmt) {
  const out = [];
  const n = Math.max(...spec.series.map((s) => s.data.length));
  const isBar = spec.type === 'bar';
  const stacked = spec.stacked && (isBar || spec.type === 'area') && spec.series.length > 1;

  // The value range.
  let all = [];
  let lows = [], highs = [];
  if (stacked) {
    for (let i = 0; i < n; i++) {
      let p = 0, m = 0;
      for (const s of spec.series) { const v = s.data[i]; if (v > 0) p += v; else if (v < 0) m += v; }
      highs.push(p); lows.push(m);
    }
    all = [...highs, ...lows];
  } else all = spec.series.flatMap((s) => s.data);
  let [lo, hi] = extent(all, { zero: isBar || spec.type === 'area' });
  if (spec.min != null) lo = spec.min;
  if (spec.max != null) hi = spec.max;
  if (lo > hi) [lo, hi] = [hi, lo];

  const labelsShown = spec.labels.some(Boolean);
  const bottom = labelsShown ? 22 : 6;
  const plotH0 = box.h - bottom;
  const tk = ticks(lo, hi, Math.max(2, Math.min(8, Math.floor(plotH0 / 42))));
  const yMin = spec.min != null ? spec.min : tk.min;
  const yMax = spec.max != null ? spec.max : tk.max;
  const tickVals = tk.values.filter((v) => v >= yMin - 1e-9 && v <= yMax + 1e-9);
  const tickLabels = tickVals.map(fmt);
  const left = Math.ceil(Math.max(...tickLabels.map((s) => textWidth(s, 11)), 8)) + 10;

  const plot = { x: box.x + left, y: box.y + 6, w: box.w - left - 4, h: plotH0 - 6 };
  const yOf = (v) => plot.y + plot.h - ((Math.min(Math.max(v, yMin), yMax) - yMin) / (yMax - yMin || 1)) * plot.h;

  // Grid and value labels.
  tickVals.forEach((v, i) => {
    const y = yOf(v);
    if (spec.grid || v === 0) out.push(`<line x1="${r1(plot.x)}" y1="${r1(y)}" x2="${r1(plot.x + plot.w)}" y2="${r1(y)}" stroke="${v === 0 && yMin < 0 ? t.axis : t.grid}" stroke-width="1"/>`);
    out.push(text(plot.x - 8, y, tickLabels[i], { size: 11, fill: t.muted, anchor: 'end', baseline: 'central' }));
  });

  // Category positions.
  const band = plot.w / Math.max(1, n);
  const xOf = isBar ? (i) => plot.x + band * (i + 0.5) : (i) => (n === 1 ? plot.x + plot.w / 2 : plot.x + (plot.w * i) / (n - 1));

  if (labelsShown) {
    const spacing = isBar ? band : n > 1 ? plot.w / (n - 1) : plot.w;
    const widest = Math.max(...spec.labels.map((l) => textWidth(l, 11)));
    const step = Math.max(1, Math.ceil((Math.min(widest, 120) + 10) / spacing));
    const room = spacing * step - 8;
    for (let i = 0; i < n; i += step) {
      const l = spec.labels[i];
      if (!l) continue;
      let anchor = 'middle';
      let x = xOf(i);
      if (!isBar && n > 1 && i === 0) anchor = 'start';
      if (!isBar && n > 1 && i === n - 1) anchor = 'end';
      out.push(text(x, plot.y + plot.h + 16, fit(l, room, 11), { size: 11, fill: t.muted, anchor }));
    }
  }
  out.push(`<line x1="${r1(plot.x)}" y1="${r1(plot.y + plot.h)}" x2="${r1(plot.x + plot.w)}" y2="${r1(plot.y + plot.h)}" stroke="${t.axis}" stroke-width="1"/>`);

  const zeroY = yOf(Math.min(Math.max(0, yMin), yMax));
  const showValues = spec.values;

  if (isBar) {
    const k = spec.series.length;
    const inner = band * (n === 1 ? 0.5 : 0.72);
    const groupW = Math.min(inner, stacked ? 56 : 56 * k);
    const bw = stacked ? groupW : Math.max(1, (groupW - (k - 1) * Math.min(3, band * 0.04)) / k);
    const gap = stacked || k === 1 ? 0 : Math.min(3, band * 0.04);
    const rx = Math.min(3, bw / 4);
    for (let i = 0; i < n; i++) {
      let up = 0, down = 0;
      spec.series.forEach((s, si) => {
        const v = s.data[i];
        if (v == null) return;
        let y0, y1, x;
        if (stacked) {
          x = xOf(i) - groupW / 2;
          if (v >= 0) { y0 = yOf(up); y1 = yOf(up + v); up += v; } else { y0 = yOf(down); y1 = yOf(down + v); down += v; }
        } else {
          x = xOf(i) - groupW / 2 + si * (bw + gap);
          y0 = zeroY; y1 = yOf(v);
        }
        const y = Math.min(y0, y1), h = Math.max(Math.abs(y1 - y0), v === 0 ? 0 : 1);
        out.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(bw)}" height="${r1(h)}" rx="${r1(rx)}" fill="${colourOf(si)}"/>`);
        if (showValues && !stacked) out.push(text(x + bw / 2, v >= 0 ? y - 5 : y + h + 12, fmt(v), { size: 10.5, fill: t.text, anchor: 'middle' }));
      });
      if (showValues && stacked) out.push(text(xOf(i), yOf(up) - 5, fmt(up + down), { size: 10.5, fill: t.text, anchor: 'middle' }));
    }
    return `<g>${out.join('')}</g>`;
  }

  // Lines and areas.
  const draw = spec.smooth ? smoothPath : linePath;
  const dots = spec.dots ?? n <= 20;
  const base = spec.series.map(() => null);
  let running = new Array(n).fill(0);
  spec.series.forEach((s, si) => {
    const colour = colourOf(si);
    const values = s.data.map((v, i) => (v == null ? null : stacked ? running[i] + v : v));
    const floor = stacked ? running.slice() : null;
    for (const run of runs(values, xOf, yOf)) {
      if (spec.type === 'area') {
        const bottomPts = stacked ? run.map(([x, , i]) => [x, yOf(floor[i])]).reverse() : [[run.at(-1)[0], zeroY], [run[0][0], zeroY]];
        const topD = draw(run.map(([x, y]) => [x, y]));
        const backD = stacked && spec.smooth ? smoothPath(bottomPts).replace(/^M/, 'L') : bottomPts.map((p) => `L${r1(p[0])},${r1(p[1])}`).join('');
        out.push(`<path d="${topD}${backD}Z" fill="${colour}" fill-opacity="${stacked ? 0.78 : 0.16}"/>`);
      }
      out.push(`<path d="${draw(run.map(([x, y]) => [x, y]))}" fill="none" stroke="${colour}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>`);
      if (dots || run.length === 1) for (const [x, y] of run) out.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="3" fill="${colour}" stroke="${spec.background === 'transparent' ? colour : spec.background || t.bg}" stroke-width="1.5"/>`);
      if (showValues && n <= 40) for (const [x, y, i] of run) out.push(text(x, y - 8, fmt(s.data[i]), { size: 10.5, fill: t.text, anchor: 'middle' }));
    }
    if (stacked) running = running.map((r, i) => r + (s.data[i] ?? 0));
    base[si] = values;
  });
  return `<g>${out.join('')}</g>`;
}

function hbar(spec, box, t, colourOf, fmt) {
  const out = [];
  const n = Math.max(...spec.series.map((s) => s.data.length));
  const k = spec.series.length;
  const stacked = spec.stacked && k > 1;
  let all;
  if (stacked) {
    all = [];
    for (let i = 0; i < n; i++) { let p = 0, m = 0; for (const s of spec.series) { const v = s.data[i]; if (v > 0) p += v; else if (v < 0) m += v; } all.push(p, m); }
  } else all = spec.series.flatMap((s) => s.data);
  let [lo, hi] = extent(all, { zero: true });
  if (spec.min != null) lo = spec.min;
  if (spec.max != null) hi = spec.max;

  const labelW = spec.labels.some(Boolean) ? Math.min(box.w * 0.35, Math.max(...spec.labels.map((l) => textWidth(l, 11.5)))) + 10 : 0;
  const plot = { x: box.x + labelW, y: box.y + 4, w: box.w - labelW - (spec.values ? 44 : 10), h: box.h - 22 };
  const tk = ticks(lo, hi, Math.max(2, Math.min(8, Math.floor(plot.w / 70))));
  const xMin = spec.min != null ? spec.min : tk.min, xMax = spec.max != null ? spec.max : tk.max;
  const xOf = (v) => plot.x + ((Math.min(Math.max(v, xMin), xMax) - xMin) / (xMax - xMin || 1)) * plot.w;
  for (const v of tk.values) {
    if (v < xMin - 1e-9 || v > xMax + 1e-9) continue;
    const x = xOf(v);
    if (spec.grid || v === 0) out.push(`<line x1="${r1(x)}" y1="${r1(plot.y)}" x2="${r1(x)}" y2="${r1(plot.y + plot.h)}" stroke="${v === 0 ? t.axis : t.grid}" stroke-width="1"/>`);
    out.push(text(x, plot.y + plot.h + 15, fmt(v), { size: 11, fill: t.muted, anchor: 'middle' }));
  }
  const band = plot.h / Math.max(1, n);
  const groupH = Math.min(band * 0.7, stacked ? 32 : 28 * k);
  const bh = stacked ? groupH : groupH / k;
  const zeroX = xOf(Math.min(Math.max(0, xMin), xMax));
  for (let i = 0; i < n; i++) {
    const cy = plot.y + band * (i + 0.5);
    if (spec.labels[i]) out.push(text(box.x + labelW - 10, cy, fit(spec.labels[i], labelW - 10, 11.5), { size: 11.5, fill: t.text, anchor: 'end', baseline: 'central' }));
    let right = 0, leftSum = 0;
    spec.series.forEach((s, si) => {
      const v = s.data[i];
      if (v == null) return;
      let x0, x1, y;
      if (stacked) {
        y = cy - groupH / 2;
        if (v >= 0) { x0 = xOf(right); x1 = xOf(right + v); right += v; } else { x0 = xOf(leftSum); x1 = xOf(leftSum + v); leftSum += v; }
      } else { y = cy - groupH / 2 + si * bh; x0 = zeroX; x1 = xOf(v); }
      const x = Math.min(x0, x1), w = Math.max(Math.abs(x1 - x0), v === 0 ? 0 : 1);
      out.push(`<rect x="${r1(x)}" y="${r1(y + (stacked ? 0 : 0.5))}" width="${r1(w)}" height="${r1(Math.max(1, bh - (stacked || k === 1 ? 0 : 1)))}" rx="${r1(Math.min(3, bh / 4))}" fill="${colourOf(si)}"/>`);
      if (spec.values && !stacked) out.push(text(v >= 0 ? x + w + 5 : x - 5, y + bh / 2, fmt(v), { size: 10.5, fill: t.text, anchor: v >= 0 ? 'start' : 'end', baseline: 'central' }));
    });
    if (spec.values && stacked) out.push(text(xOf(right) + 5, cy, fmt(right + leftSum), { size: 10.5, fill: t.text, baseline: 'central' }));
  }
  return `<g>${out.join('')}</g>`;
}

function pie(spec, box, t, colourAt, fmt) {
  const out = [];
  const values = spec.series[0].data.map((v) => (v > 0 ? v : 0));
  const total = values.reduce((a, b) => a + b, 0);
  const pct = (v) => (total ? (v / total) * 100 : 0);
  const pctText = (v) => { const p = pct(v); return `${p > 0 && p < 1 ? '<1' : Math.round(p)}%`; };
  const items = values.map((v, i) => ({ label: `${spec.labels[i] || `Slice ${i + 1}`} · ${pctText(v)}`, colour: colourAt(i), v })).filter((it) => it.v > 0);

  let cx, cy, radius;
  if (spec.legend) {
    const side = box.w >= box.h * 1.35;
    if (side) {
      const legendW = Math.min(box.w * 0.45, Math.max(...items.map((it) => textWidth(it.label, 12))) + 30);
      radius = Math.min((box.w - legendW - 24) / 2, box.h / 2) - 2;
      cx = box.x + Math.max(0, (box.w - (radius * 2 + 24 + legendW)) / 2) + radius; cy = box.y + box.h / 2;
      const rows = items.slice(0, Math.max(1, Math.floor(box.h / 20))).map((it) => [{ ...it, w: 0 }]);
      const lx = cx + radius + 24;
      const ly = cy - ((rows.length - 1) * 20) / 2;
      out.push(drawLegend(rows, lx, ly, t, 12));
    } else {
      const rows = legendRows(items, box.w).slice(0, 4);
      const lh = rows.length * 20 + 6;
      radius = Math.min(box.w, box.h - lh) / 2 - 2;
      cx = box.x + box.w / 2; cy = box.y + (box.h - lh) / 2;
      out.push(drawLegend(rows, box.x, box.y + box.h - lh + 12, t, 12));
    }
  } else {
    radius = Math.min(box.w, box.h) / 2 - 2;
    cx = box.x + box.w / 2; cy = box.y + box.h / 2;
  }
  radius = Math.max(4, radius);
  const inner = spec.type === 'donut' ? radius * 0.6 : 0;
  const sep = spec.background === 'transparent' ? 'none' : spec.background || t.bg;

  let angle = -Math.PI / 2;
  const pt = (a, rad) => [cx + rad * Math.cos(a), cy + rad * Math.sin(a)];
  values.forEach((v, i) => {
    if (v <= 0) return;
    const sweep = (v / total) * Math.PI * 2;
    const a0 = angle, a1 = angle + sweep;
    angle = a1;
    const colour = colourAt(i);
    if (sweep >= Math.PI * 2 - 1e-9) {
      out.push(inner
        ? `<path d="M${r1(cx - radius)},${r1(cy)}a${r1(radius)},${r1(radius)} 0 1,0 ${r1(radius * 2)},0a${r1(radius)},${r1(radius)} 0 1,0 ${r1(-radius * 2)},0ZM${r1(cx - inner)},${r1(cy)}a${r1(inner)},${r1(inner)} 0 1,1 ${r1(inner * 2)},0a${r1(inner)},${r1(inner)} 0 1,1 ${r1(-inner * 2)},0Z" fill="${colour}" fill-rule="evenodd"/>`
        : `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(radius)}" fill="${colour}"/>`);
    } else {
      const large = sweep > Math.PI ? 1 : 0;
      const [x0, y0] = pt(a0, radius), [x1, y1] = pt(a1, radius);
      let d = `M${r1(x0)},${r1(y0)}A${r1(radius)},${r1(radius)} 0 ${large},1 ${r1(x1)},${r1(y1)}`;
      if (inner) {
        const [x2, y2] = pt(a1, inner), [x3, y3] = pt(a0, inner);
        d += `L${r1(x2)},${r1(y2)}A${r1(inner)},${r1(inner)} 0 ${large},0 ${r1(x3)},${r1(y3)}Z`;
      } else d += `L${r1(cx)},${r1(cy)}Z`;
      out.push(`<path d="${d}" fill="${colour}" stroke="${sep}" stroke-width="${sep === 'none' ? 0 : 1.5}" stroke-linejoin="round"/>`);
    }
    if (spec.values && pct(v) >= 6) {
      const mid = (a0 + a1) / 2;
      const [lx, ly] = pt(mid, inner ? (radius + inner) / 2 : radius * 0.64);
      out.push(text(lx, ly, pctText(v), { size: 11, weight: 600, fill: contrastText(colour), anchor: 'middle', baseline: 'central' }));
    }
  });
  if (inner && inner > 22) {
    const big = Math.min(26, inner * 0.42);
    out.push(text(cx, cy - big * 0.15, fmt(total), { size: r1(big), weight: 600, fill: t.text, anchor: 'middle', baseline: 'central' }));
    if (inner > 40) out.push(text(cx, cy + big * 0.75, 'Total', { size: 11, fill: t.muted, anchor: 'middle', baseline: 'central' }));
  }
  return `<g>${out.join('')}</g>`;
}

function contrastText(hex) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return l > 0.4 ? '#0B1533' : '#FFFFFF';
}

function sparkline(spec, W, H, colour) {
  const data = spec.series[0].data;
  const n = data.length;
  const p = 3;
  let [lo, hi] = extent(data);
  if (spec.min != null) lo = spec.min;
  if (spec.max != null) hi = spec.max;
  if (lo === hi) { lo -= 1; hi += 1; }
  const xOf = (i) => (n === 1 ? W / 2 : p + ((W - p * 2) * i) / (n - 1));
  const yOf = (v) => p + (1 - (Math.min(Math.max(v, lo), hi) - lo) / (hi - lo)) * (H - p * 2);
  const draw = spec.smooth ? smoothPath : linePath;
  const id = `pp${hash(JSON.stringify([data, colour, W, H]))}`;
  const out = [`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colour}" stop-opacity="0.22"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></linearGradient></defs>`];
  for (const run of runs(data, xOf, yOf)) {
    const pts = run.map(([x, y]) => [x, y]);
    out.push(`<path d="${draw(pts)}L${r1(pts.at(-1)[0])},${H}L${r1(pts[0][0])},${H}Z" fill="url(#${id})"/>`);
    out.push(`<path d="${draw(pts)}" fill="none" stroke="${colour}" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"/>`);
  }
  const last = data.findLastIndex((v) => v != null);
  if (last >= 0) out.push(`<circle cx="${r1(xOf(last))}" cy="${r1(yOf(data[last]))}" r="2.5" fill="${colour}"/>`);
  return out.join('');
}

const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

/** An image that explains what went wrong, so a broken chart in an email says why. */
export function renderError(message, { width = 600, height = 320, theme = 'light' } = {}) {
  const t = THEMES[theme] || THEMES.light;
  const W = Math.min(Math.max(Number(width) || 600, 200), 2000), H = Math.min(Math.max(Number(height) || 320, 80), 2000);
  const lines = wrap(message, W - 48, 13, Math.max(1, Math.floor((H - 70) / 18)));
  const y0 = H / 2 - ((lines.length + 1) * 18) / 2 + 9;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Chart error" font-family="${esc(FONT)}">`
    + `<title>Chart error</title><rect width="${W}" height="${H}" fill="${t.bg}"/>`
    + `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="8" fill="none" stroke="${t.grid}" stroke-width="2" stroke-dasharray="6 5"/>`
    + text(24, y0, "Plotpoint couldn't draw this chart", { size: 14, weight: 600, fill: t.text })
    + lines.map((l, i) => text(24, y0 + 22 + i * 18, l, { size: 13, fill: t.muted })).join('')
    + '</svg>';
}
