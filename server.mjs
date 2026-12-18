// Runs Plotpoint as a normal Node server. Also serves the playground at /.
//   PORT                     port to listen on (default 8080)
//   PLOTPOINT_SECRET         turns on signed links (see the README)
//   PLOTPOINT_CACHE_SECONDS  how long browsers and email apps may keep a chart (default 86400)
//   PLOTPOINT_ALLOW_ORIGIN   which websites may fetch charts with JavaScript (default *)

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHandler, optionsFromEnv, nodeAdapter } from './src/handler.js';
import { pngAvailable } from './src/png.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
// The playground lives in site/ and borrows the browser-safe parts of src/.
const BROWSER_SRC = new Set(['spec.js', 'render.js', 'scale.js']);

function staticFile(urlPath) {
  let rel = decodeURIComponent(urlPath.split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const parts = rel.split('/').filter(Boolean);
  if (parts.some((p) => p === '..' || p.startsWith('.'))) return null;
  if (parts[0] === 'src') return parts.length === 2 && BROWSER_SRC.has(parts[1]) ? path.join(here, 'src', parts[1]) : null;
  const file = path.join(here, 'site', ...parts);
  return file.startsWith(path.join(here, 'site') + path.sep) ? file : null;
}

export function createServer(options = optionsFromEnv()) {
  const api = nodeAdapter(createHandler(options));
  return http.createServer(async (req, res) => {
    try {
      const p = new URL(req.url, 'http://localhost').pathname;
      if (/^\/(api\/)?(chart(\.png|\.svg)?|health)\/?$/.test(p)) return await api(req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
      const file = staticFile(p);
      if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found. Charts are at /chart.'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Something went wrong.');
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  const host = process.env.HOST || '0.0.0.0';
  const options = optionsFromEnv();
  createServer(options).listen(port, host, async () => {
    console.log(`Plotpoint is running at http://localhost:${port}`);
    console.log(`  Try: http://localhost:${port}/chart?type=bar&labels=Mon,Tue,Wed&data=12,19,7`);
    console.log(`  Signed links: ${options.secret ? 'on' : 'off (set PLOTPOINT_SECRET to turn them on)'}`);
    console.log(`  PNG images: ${(await pngAvailable()) ? 'ready' : 'off (run "npm install" to add them)'}`);
  });
}
