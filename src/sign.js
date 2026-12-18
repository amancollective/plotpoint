// Signed links. When PLOTPOINT_SECRET is set, every chart link needs a "sig"
// that only someone with the secret can make, so nobody else can use your
// server to draw their charts.

import crypto from 'node:crypto';

/** The text that gets signed: every parameter except sig, sorted, so order doesn't matter. */
export function canonical(params) {
  const q = new URLSearchParams(params);
  q.delete('sig');
  const pairs = [...q.entries()].sort(([a, av], [b, bv]) => (a < b ? -1 : a > b ? 1 : av < bv ? -1 : av > bv ? 1 : 0));
  return new URLSearchParams(pairs).toString();
}

export function sign(params, secret) {
  return crypto.createHmac('sha256', String(secret)).update(canonical(params)).digest('hex').slice(0, 32);
}

export function verify(params, secret) {
  const q = new URLSearchParams(params);
  const given = q.get('sig') || '';
  const want = sign(q, secret);
  if (given.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(want));
}

/** Adds a sig to a full chart link. */
export function signUrl(url, secret) {
  const u = new URL(url);
  u.searchParams.delete('sig');
  u.searchParams.set('sig', sign(u.searchParams, secret));
  return u.toString();
}
