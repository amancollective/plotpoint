import test from 'node:test';
import assert from 'node:assert/strict';
import { ticks, extent, format } from '../src/scale.js';

test('picks round tick values', () => {
  assert.deepEqual(ticks(0, 87).values, [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(ticks(-12, 47).values, [-20, 0, 20, 40, 60]);
  assert.deepEqual(ticks(0.1, 0.37).values, [0.1, 0.2, 0.3, 0.4]);
});

test('copes with one value and no range', () => {
  assert.equal(ticks(5, 5).min, 0);
  assert.equal(ticks(0, 0).max, 1);
  assert.equal(ticks(-3, -3).max, 0);
});

test('finds the range, skipping gaps', () => {
  assert.deepEqual(extent([3, null, NaN, 9]), [3, 9]);
  assert.deepEqual(extent([3, 9], { zero: true }), [0, 9]);
  assert.deepEqual(extent([]), [0, 1]);
});

test('formats numbers for labels', () => {
  assert.equal(format(0), '0');
  assert.equal(format(12.5), '12.5');
  assert.equal(format(1234), '1.2k');
  assert.equal(format(1500000), '1.5M');
  assert.equal(format(-2.5), '-2.5');
  assert.equal(format(1234, { compact: false }), '1,234');
  assert.equal(format(42, { prefix: '$', suffix: '%' }), '$42%');
  assert.equal(format(3.14159, { decimals: 2 }), '3.14');
  assert.equal(format(-1200, { prefix: '$' }), '-$1.2k');
});
