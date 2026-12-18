// Vercel runs this file for /chart and /health (see vercel.json).
import { createHandler, optionsFromEnv, nodeAdapter } from '../src/handler.js';

const handle = nodeAdapter(createHandler(optionsFromEnv()));

export default async function chart(req, res) {
  // Vercel rewrites keep the original address in req.url, but be safe either way.
  if (!/\/(chart|health)/.test(req.url)) req.url = '/chart' + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '');
  return handle(req, res);
}
