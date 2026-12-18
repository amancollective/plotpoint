import test from 'node:test';
import assert from 'node:assert/strict';
import { fromQuery, normalise, toQuery, SpecError, LIMITS } from '../src/spec.js';

const q = (s) => normalise(fromQuery(new URLSearchParams(s)));

test('reads a chart from a link', () => {
  const s = q('type=bar&labels=Q1,Q2,Q3&data=1,2,3|4,,6&names=A|B&colors=f00,00ff00&title=Hi');
  assert.equal(s.type, 'bar');
  assert.deepEqual(s.labels, ['Q1', 'Q2', 'Q3']);
  assert.deepEqual(s.series.map((x) => x.name), ['A', 'B']);
  assert.deepEqual(s.series[1].data, [4, null, 6]);
  assert.deepEqual(s.palette, ['#FF0000', '#00FF00']);
  assert.equal(s.width, 600);
});

test('accepts short names', () => {
  const s = q('t=line&l=a,b&d=1,2&w=300&h=200');
  assert.equal(s.type, 'line');
  assert.equal(s.width, 300);
  assert.equal(s.height, 200);
});

test('lets labels hold commas when split with |', () => {
  assert.deepEqual(q('labels=Paris, France|Rome, Italy&data=1,2').labels, ['Paris, France', 'Rome, Italy']);
});

test('reads a chart from JSON', () => {
  const s = normalise({ type: 'pie', labels: ['A', 'B'], data: [3, 4] });
  assert.equal(s.series.length, 1);
  assert.equal(s.legend, true);
  const t = normalise({ series: [{ name: 'X', data: [1, 2], color: '#2F6BFF' }] });
  assert.equal(t.series[0].color, '#2F6BFF');
  assert.deepEqual(normalise({ series: [1, 2, 3] }).series[0].data, [1, 2, 3]);
});

test('sparklines are small and plain by default', () => {
  const s = q('type=sparkline&data=1,2,3&title=ignored');
  assert.equal(s.width, 160);
  assert.equal(s.height, 40);
  assert.equal(s.title, '');
});

test('explains mistakes in plain words', () => {
  const bad = (raw, re) => assert.throws(() => normalise(raw), (e) => e instanceof SpecError && re.test(e.message));
  bad({ type: 'pi', data: [1] }, /isn't a chart type/);
  bad({ type: 'bar' }, /Add some numbers/);
  bad({ data: [1, 'x'] }, /value 2: "x" isn't a number/);
  bad({ type: 'pie', data: [-1, 2] }, /0 or more/);
  bad({ type: 'donut', data: [0, 0] }, /above 0/);
  bad({ data: [1], width: 5 }, /between 60 and 2000/);
  bad({ data: [1], width: 'wide' }, /whole number/);
  bad({ data: [1], theme: 'pink' }, /light or dark/);
  bad({ data: [1], format: 'gif' }, /svg or png/);
  bad({ data: [1], colors: ['nope'] }, /isn't a colour/);
  bad({ data: [1], min: 5, max: 2 }, /smaller than "max"/);
  bad({ data: [1], title: 'x'.repeat(200) }, /too long/);
  bad([1, 2], /JSON object/);
});

test('keeps requests within limits', () => {
  assert.throws(() => normalise({ data: new Array(LIMITS.points + 1).fill(1) }), /The most is/);
  assert.throws(() => normalise({ series: new Array(LIMITS.series + 1).fill({ data: [1] }) }), /up to 12 series/);
});

test('turns a chart back into the same link', () => {
  const s = q('type=area&title=Revenue&labels=Q1,Q2&data=1,2|3,&names=Pro|Team&stacked=1&prefix=$&width=800&theme=dark&colors=2F6BFF,FF4D6D');
  assert.deepEqual(q(toQuery(s)), s);
  const plain = q('data=1,2,3');
  assert.equal(toQuery(plain), 'type=line&data=1%2C2%2C3');
});
