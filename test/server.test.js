import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server.mjs';

test('serves charts, the playground and nothing else', async (t) => {
  const server = createServer({ secret: '', cacheSeconds: 60, allowOrigin: '*' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;

  const chart = await fetch(`${base}/chart?type=bar&data=1,2,3`);
  assert.equal(chart.status, 200);
  assert.match(await chart.text(), /^<svg/);

  const post = await fetch(`${base}/chart`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'donut', data: [1, 2] }) });
  assert.equal(post.status, 200);

  const page = await fetch(`${base}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Charts as images/);
  assert.equal((await fetch(`${base}/src/render.js`)).status, 200);
  assert.equal((await fetch(`${base}/src/sign.js`)).status, 404);
  assert.equal((await fetch(`${base}/%2e%2e/package.json`)).status, 404);
  assert.equal((await fetch(`${base}/.env`)).status, 404);
  assert.equal((await fetch(`${base}/health`)).status, 200);
});
