// The HTTP side of Plotpoint, independent of any server framework.
// Takes a plain request object and returns a plain response object, so the
// same code runs in Node's http server, on Vercel and in the tests.

import crypto from 'node:crypto';
import { fromQuery, normalise, keyOf, SpecError } from './spec.js';
import { render, renderError } from './render.js';
import { toPng } from './png.js';
import { verify } from './sign.js';

const VERSION = '1.0.0';
const MAX_BODY = 256 * 1024;

class Lru {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(k) { const v = this.map.get(k); if (v !== undefined) { this.map.delete(k); this.map.set(k, v); } return v; }
  set(k, v) { this.map.set(k, v); if (this.map.size > this.max) this.map.delete(this.map.keys().next().value); }
}

const etagOf = (buf) => `"${crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 22)}"`;

/**
 * @param {{ secret?: string, cacheSeconds?: number, cacheSize?: number, allowOrigin?: string }} options
 * @returns {(req: { method: string, url: string, headers?: Record<string, string>, body?: string|Buffer }) => Promise<{ status: number, headers: Record<string, string>, body: string|Buffer }>}
 */
export function createHandler({ secret = '', cacheSeconds = 86400, cacheSize = 300, allowOrigin = '*' } = {}) {
  const cache = new Lru(cacheSize);
  const cors = allowOrigin ? { 'Access-Control-Allow-Origin': allowOrigin } : {};

  const json = (status, data, extra = {}) => ({
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors, ...extra },
    body: JSON.stringify(data),
  });

  async function image(spec, req, errorMode) {
    const key = `${spec.format}:${keyOf(spec)}`;
    let entry = cache.get(key);
    if (!entry) {
      const svg = render(spec);
      const body = spec.format === 'png' ? await toPng(svg, spec.scale) : Buffer.from(svg);
      entry = { body, etag: etagOf(body) };
      cache.set(key, entry);
    }
    const headers = {
      'Content-Type': spec.format === 'png' ? 'image/png' : 'image/svg+xml; charset=utf-8',
      'Cache-Control': `public, max-age=${cacheSeconds}`,
      ETag: entry.etag,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      ...cors,
    };
    const inm = req.headers?.['if-none-match'];
    if (inm && inm.split(',').map((s) => s.trim()).includes(entry.etag)) return { status: 304, headers, body: '' };
    return { status: 200, headers, body: req.method === 'HEAD' ? '' : entry.body };
  }

  // A GET error comes back as an image, so a broken chart in an email or page shows why.
  async function errorImage(status, message, q) {
    const svg = renderError(message, { width: q.get('width') ?? q.get('w'), height: q.get('height') ?? q.get('h'), theme: q.get('theme') === 'dark' ? 'dark' : 'light' });
    let body = svg, type = 'image/svg+xml; charset=utf-8';
    if ((q.get('format') ?? q.get('f')) === 'png') {
      try { body = await toPng(svg, 1); type = 'image/png'; } catch { /* fall back to SVG */ }
    }
    return {
      status,
      headers: { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Plotpoint-Error': message.replace(/[^\x20-\x7e]/g, '?').slice(0, 300), 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", ...cors },
      body,
    };
  }

  return async function handle(req) {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname.replace(/\/+$/, '').replace(/^\/api/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();

    if (method === 'OPTIONS') return { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' }, body: '' };
    if (route === '/health') return json(200, { ok: true, name: 'plotpoint', version: VERSION, signing: Boolean(secret) });

    const forced = route === '/chart.png' ? 'png' : route === '/chart.svg' ? 'svg' : null;
    if (!['/chart', '/chart.png', '/chart.svg'].includes(route)) return json(404, { error: 'Nothing here. Charts are at /chart, and /health says whether the server is up.' });

    if (method === 'GET' || method === 'HEAD') {
      const q = url.searchParams;
      if (forced) q.set('format', forced);
      if (secret && !verify(q, secret)) return errorImage(403, 'This link needs a valid signature. Sign it with your PLOTPOINT_SECRET (see the README), or ask whoever runs this server.', q);
      try {
        return await image(normalise(fromQuery(q)), { ...req, method });
      } catch (e) {
        if (e instanceof SpecError || e.status) return errorImage(e.status || 400, e.message, q);
        console.error(e);
        return errorImage(500, 'Something went wrong drawing this chart.', q);
      }
    }

    if (method === 'POST') {
      if (secret) {
        const auth = req.headers?.authorization || '';
        const given = Buffer.from(auth.replace(/^Bearer\s+/i, ''));
        const want = Buffer.from(String(secret));
        if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return json(401, { error: 'Send your PLOTPOINT_SECRET in an "Authorization: Bearer ..." header.' });
      }
      const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body ?? '');
      if (raw.length > MAX_BODY) return json(413, { error: 'That request is too big. Send under 256 KB.' });
      let data;
      try { data = JSON.parse(raw || '{}'); } catch { return json(400, { error: 'The body isn\'t valid JSON. Check for a missing comma or quote.' }); }
      try {
        if (forced && data && typeof data === 'object') data.format = forced;
        return await image(normalise(data), { ...req, method });
      } catch (e) {
        if (e instanceof SpecError || e.status) return json(e.status || 400, { error: e.message });
        console.error(e);
        return json(500, { error: 'Something went wrong drawing this chart.' });
      }
    }
    return json(405, { error: 'Use GET or POST.' }, { Allow: 'GET, HEAD, POST, OPTIONS' });
  };
}

/** Reads the settings from environment variables. */
export function optionsFromEnv(env = process.env) {
  const seconds = Number(env.PLOTPOINT_CACHE_SECONDS);
  return {
    secret: env.PLOTPOINT_SECRET || '',
    cacheSeconds: Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 86400,
    allowOrigin: env.PLOTPOINT_ALLOW_ORIGIN ?? '*',
  };
}

/** Connects the handler to Node's http request and response objects. */
export function nodeAdapter(handle) {
  return async (req, res) => {
    let body = '';
    if (req.method === 'POST') {
      if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) body = req.body;
      else if (req.body && typeof req.body === 'object') body = JSON.stringify(req.body);
      else {
        const chunks = [];
        let size = 0;
        for await (const c of req) { size += c.length; if (size > MAX_BODY + 1) break; chunks.push(c); }
        body = Buffer.concat(chunks);
      }
    }
    const out = await handle({ method: req.method, url: req.url, headers: req.headers, body });
    res.writeHead(out.status, out.headers);
    res.end(out.body);
  };
}
