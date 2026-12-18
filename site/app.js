// The Plotpoint playground. Draws charts in the browser with the same code the
// server uses, and writes the link that asks your server for the same chart.

import { normalise, toQuery } from './src/spec.js';
import { render } from './src/render.js';

const $ = (s) => document.querySelector(s);
const form = $('#form');
const preview = $('#preview');
const problem = $('#problem');
const baseInput = $('#base');

const EXAMPLES = {
  line: { type: 'line', title: 'Monthly visitors', subtitle: 'Last 12 months', labels: 'Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec', series: 'Visitors: 1200, 1900, 1700, 2400, 2800, 2600, 3100, 3500, 3300, 4100, 4600, 5200\nSign-ups: 800, 1100, 900, 1500, 1700, 1600, 2000, 2300, 2100, 2600, 2900, 3400', smooth: true },
  bar: { type: 'bar', title: 'Tickets this week', labels: 'Mon, Tue, Wed, Thu, Fri', series: 'Opened: 12, 19, 7, 15, 9\nClosed: 10, 16, 9, 13, 11', values: true },
  area: { type: 'area', title: 'Revenue by plan', labels: 'Q1, Q2, Q3, Q4', series: 'Pro: 12, 19, 22, 30\nTeam: 5, 8, 9, 14', stacked: true, prefix: '$', suffix: 'k' },
  hbar: { type: 'hbar', title: 'Most visited pages', labels: 'Home, Pricing, Blog, Docs, About', series: '5400, 3200, 2100, 1500, 600', values: true },
  pie: { type: 'pie', title: 'Where visitors come from', labels: 'Search, Direct, Social, Email', series: '45, 25, 20, 10', values: true },
  donut: { type: 'donut', title: 'Project budget', labels: 'Design, Build, Testing', series: '30, 50, 20', prefix: '$', suffix: 'k' },
  sparkline: { type: 'sparkline', series: '3, 5, 4, 8, 6, 9, 12, 10, 14' },
};

// "Sales: 12, 19, 7" on each line becomes one series.
function parseSeries(textValue) {
  return textValue.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^([^:]*[^\d\s.,:-][^:]*):(.*)$/);
    const name = m ? m[1].trim() : '';
    const values = (m ? m[2] : line).split(/[,;\t]/).map((v) => v.trim());
    return { name, data: values };
  });
}

function readForm() {
  const f = new FormData(form);
  const get = (k) => String(f.get(k) ?? '').trim();
  const raw = {
    type: get('type'), theme: get('theme'), title: get('title'), subtitle: get('subtitle'),
    labels: get('labels') ? get('labels').split(',').map((s) => s.trim()) : [],
    series: parseSeries(get('series')),
    width: get('width') || undefined, height: get('height') || undefined,
    prefix: get('prefix'), suffix: get('suffix'),
    stacked: f.has('stacked'), values: f.has('values'), smooth: f.has('smooth'),
  };
  if (get('colors')) raw.colors = get('colors').split(',').map((s) => s.trim()).filter(Boolean);
  return raw;
}

function fill(example) {
  form.reset();
  for (const [k, v] of Object.entries(example)) {
    const field = form.elements.namedItem(k);
    if (!field) continue;
    if (field.type === 'checkbox') field.checked = Boolean(v);
    else field.value = v;
  }
  update();
}

let current = null;

function update() {
  try {
    const spec = normalise(readForm());
    current = spec;
    preview.innerHTML = render(spec);
    preview.classList.toggle('dark', spec.theme === 'dark');
    problem.hidden = true;
    writeLinks();
  } catch (e) {
    problem.textContent = e.message;
    problem.hidden = false;
  }
}

function base() {
  const v = baseInput.value.trim().replace(/\/+$/, '');
  return /^https?:\/\/[^\s"'<>]+$/i.test(v) ? v : 'https://your-plotpoint.example.com';
}

function links() {
  if (!current) return null;
  const forEmail = { ...current, format: 'png' };
  const svgLink = `${base()}/chart?${toQuery(current)}`;
  const pngLink = `${base()}/chart?${toQuery(forEmail)}`;
  const alt = current.title || 'Chart';
  const attr = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return {
    link: svgLink,
    html: `<img src="${attr(pngLink)}" width="${current.width}" height="${current.height}" alt="${attr(alt)}">`,
    md: `![${alt.replace(/[[\]]/g, '')}](${pngLink})`,
  };
}

function writeLinks() {
  const l = links();
  if (!l) return;
  $('#out-link').textContent = l.link;
  $('#out-html').textContent = l.html;
  $('#out-md').textContent = l.md;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 1800);
}

async function copy(textValue) {
  try { await navigator.clipboard.writeText(textValue); toast('Copied'); } catch { toast('Select the text and copy it'); }
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const fileName = () => (current?.title || 'chart').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chart';

$('#dl-svg').addEventListener('click', () => {
  if (current) download(new Blob([render(current)], { type: 'image/svg+xml' }), `${fileName()}.svg`);
});

$('#dl-png').addEventListener('click', () => {
  if (!current) return;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([render(current)], { type: 'image/svg+xml' }));
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = current.width * 2;
    canvas.height = current.height * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    ctx.drawImage(img, 0, 0);
    URL.revokeObjectURL(url);
    canvas.toBlob((b) => b && download(b, `${fileName()}.png`), 'image/png');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Your browser couldn\'t make a PNG. Download the SVG instead.'); };
  img.src = url;
});

for (const b of document.querySelectorAll('[data-example]')) b.addEventListener('click', () => fill(EXAMPLES[b.dataset.example]));
for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', () => { const l = links(); if (l) copy(l[b.dataset.copy]); });

let timer;
form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, 120); });
form.addEventListener('change', update);
form.addEventListener('submit', (e) => e.preventDefault());

baseInput.addEventListener('input', () => {
  try { localStorage.setItem('plotpoint-base', baseInput.value.trim()); } catch { /* private mode */ }
  writeLinks();
});

// When this page is served by a Plotpoint server, links point back to it.
async function detectServer() {
  let saved = '';
  try { saved = localStorage.getItem('plotpoint-base') || ''; } catch { /* private mode */ }
  baseInput.value = saved || 'https://your-plotpoint.example.com';
  const note = $('#base-note');
  note.textContent = 'Put your own server\'s address here once Plotpoint is running. Charts in emails need the PNG format, which these snippets use.';
  try {
    const r = await fetch('health', { headers: { Accept: 'application/json' } });
    const j = r.ok ? await r.json() : null;
    if (j?.name === 'plotpoint') {
      const here = location.origin + location.pathname.replace(/\/[^/]*$/, '');
      if (!saved) baseInput.value = here;
      note.textContent = j.signing ? 'This server uses signed links, so each link needs a signature before it works (see the README).' : 'These links work on this server right now.';
      writeLinks();
    }
  } catch { /* GitHub Pages has no server, which is fine */ }
}

fill(EXAMPLES.line);
detectServer();
