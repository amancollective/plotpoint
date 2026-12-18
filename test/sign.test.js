import test from 'node:test';
import assert from 'node:assert/strict';
import { sign, verify, signUrl, canonical } from '../src/sign.js';

test('the order of settings does not matter', () => {
  assert.equal(canonical('b=2&a=1&sig=x'), 'a=1&b=2');
  assert.equal(sign('a=1&b=2', 's'), sign('b=2&a=1', 's'));
});

test('a signed link checks out, and a changed one does not', () => {
  const url = signUrl('https://charts.example.com/chart?type=bar&data=1,2,3', 'secret');
  const params = new URL(url).searchParams;
  assert.ok(verify(params, 'secret'));
  assert.ok(!verify(params, 'other-secret'));
  params.set('data', '1,2,4');
  assert.ok(!verify(params, 'secret'));
  assert.ok(!verify('type=bar', 'secret'));
});
