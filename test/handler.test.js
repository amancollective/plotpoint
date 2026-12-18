import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, optionsFromEnv } from '../src/handler.js';
import { signUrl } from '../src/sign.js';
import { pngAvailable } from '../src/png.js';

const get = (h, url, headers = {}) => h({ method: 'GET', url, headers });

test('draws an SVG chart from a link', async () => {
  const h = createHandler();
  const r = await get(h, '/chart?type=bar&labels=Mon,Tue&data=1,2');
  assert.equal(r.status, 200);
  assert.match(r.headers['Content-Type'], /^image\/svg\+xml/);
  assert.match(String(r.body), /^<svg/);
  assert.match(r.headers['Cache-Control'], /max-age=86400/);
  assert.equal(r.headers['Access-Control-Allow-Origin'], '*');
});

test('answers 304 when the chart has not changed', async () => {
  const h = createHandler();
  const first = await get(h, '/chart?data=1,2,3');
  const again = await get(h, '/chart?data=1,2,3', { 'if-none-match': first.headers.ETag });
  assert.equal(again.status, 304);
  assert.equal(again.body, '');
});

test('shows mistakes as an image, so broken charts explain themselves', async () => {
  const r = await get(createHandler(), '/chart?type=pi&data=1');
  assert.equal(r.status, 400);
  assert.match(r.headers['Content-Type'], /^image\/svg\+xml/);
  assert.match(String(r.body), /couldn(&#39;|')t draw this chart/);
  assert.match(r.headers['X-Plotpoint-Error'], /isn't a chart type/);
});

test('takes JSON with POST', async () => {
  const h = createHandler();
  const ok = await h({ method: 'POST', url: '/chart', body: JSON.stringify({ type: 'pie', labels: ['A', 'B'], data: [1, 3] }) });
  assert.equal(ok.status, 200);
  const bad = await h({ method: 'POST', url: '/chart', body: '{"type": "bar",}' });
  assert.equal(bad.status, 400);
  assert.match(JSON.parse(bad.body).error, /isn't valid JSON/);
  const tooBig = await h({ method: 'POST', url: '/chart', body: 'x'.repeat(300 * 1024) });
  assert.equal(tooBig.status, 413);
});

test('needs a signature when a secret is set', async () => {
  const h = createHandler({ secret: 'shh' });
  assert.equal((await get(h, '/chart?data=1,2')).status, 403);
  const signed = new URL(signUrl('http://localhost/chart?data=1,2', 'shh'));
  assert.equal((await get(h, signed.pathname + signed.search)).status, 200);
  assert.equal((await h({ method: 'POST', url: '/chart', body: '{"data":[1]}' })).status, 401);
  assert.equal((await h({ method: 'POST', url: '/chart', headers: { authorization: 'Bearer shh' }, body: '{"data":[1]}' })).status, 200);
  assert.equal((await h({ method: 'POST', url: '/chart', headers: { authorization: 'Bearer nope' }, body: '{"data":[1]}' })).status, 401);
});

test('says whether it is up, and points to the right place otherwise', async () => {
  const h = createHandler({ secret: 'x' });
  const health = await get(h, '/health');
  assert.deepEqual(JSON.parse(health.body).signing, true);
  assert.equal((await get(h, '/api/health')).status, 200);
  assert.equal((await get(h, '/nope')).status, 404);
  assert.equal((await h({ method: 'DELETE', url: '/chart' })).status, 405);
  assert.equal((await h({ method: 'OPTIONS', url: '/chart' })).status, 204);
});

test('reads settings from the environment', () => {
  assert.deepEqual(optionsFromEnv({ PLOTPOINT_SECRET: 'a', PLOTPOINT_CACHE_SECONDS: '60' }), { secret: 'a', cacheSeconds: 60, allowOrigin: '*' });
  assert.equal(optionsFromEnv({ PLOTPOINT_CACHE_SECONDS: 'soon' }).cacheSeconds, 86400);
});

test('draws PNG images when resvg is installed', async (t) => {
  const h = createHandler();
  const r = await get(h, '/chart.png?type=line&data=1,3,2&title=PNG');
  if (!(await pngAvailable())) {
    assert.equal(r.status, 501);
    t.skip('@resvg/resvg-js is not installed');
    return;
  }
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'image/png');
  assert.deepEqual([...r.body.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  // 600 x 320 at the default scale of 2.
  assert.equal(r.body.readUInt32BE(16), 1200);
  assert.equal(r.body.readUInt32BE(20), 640);
});
