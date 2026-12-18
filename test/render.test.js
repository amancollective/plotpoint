import test from 'node:test';
import assert from 'node:assert/strict';
import { normalise, TYPES } from '../src/spec.js';
import { render, renderError, esc, textWidth, fit, wrap } from '../src/render.js';

const sample = (type, extra = {}) => normalise({ type, title: 'Sales', labels: ['Mon', 'Tue', 'Wed', 'Thu'], series: [{ name: 'A', data: [3, 7, null, 5] }, { name: 'B', data: [2, 4, 6, 1] }], ...extra });

// A light check that tags open and close in order.
function wellFormed(svg) {
  const stack = [];
  for (const m of svg.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    if (m[3]) continue;
    if (m[1]) { if (stack.pop() !== m[2]) return false; } else stack.push(m[2]);
  }
  return stack.length === 0;
}

for (const type of TYPES) {
  test(`draws a ${type} chart`, () => {
    const svg = render(sample(type));
    assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="\d+" height="\d+"/);
    assert.ok(wellFormed(svg), 'tags are balanced');
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  });
}

test('draws stacked, smooth, dark and transparent variations', () => {
  for (const extra of [{ stacked: true }, { smooth: true }, { theme: 'dark' }, { background: 'transparent' }, { values: true }, { min: 0, max: 10 }]) {
    for (const type of ['line', 'area', 'bar', 'hbar']) {
      const svg = render(sample(type, extra));
      assert.ok(wellFormed(svg));
      assert.doesNotMatch(svg, /NaN|undefined/);
    }
  }
});

test('handles one value, all gaps but one, and negative numbers', () => {
  for (const type of ['line', 'area', 'bar', 'hbar', 'sparkline']) {
    assert.doesNotMatch(render(normalise({ type, data: [4] })), /NaN/);
    assert.doesNotMatch(render(normalise({ type, data: [null, 4, null] })), /NaN/);
    assert.doesNotMatch(render(normalise({ type, data: [-4, 2, -8] })), /NaN/);
  }
  assert.match(render(normalise({ type: 'pie', data: [5] })), /<circle/);
  assert.match(render(normalise({ type: 'donut', data: [5, 0] })), /fill-rule="evenodd"/);
});

test('escapes every piece of text', () => {
  const svg = render(normalise({ type: 'bar', title: '<script>alert(1)</script>', labels: ['"><img>'], series: [{ name: '&lt;b&gt;', data: [1] }] }));
  assert.ok(!svg.includes('<script>'));
  assert.ok(!svg.includes('"><img>'));
  assert.ok(svg.includes('&amp;lt;b&amp;gt;'));
  assert.equal(esc(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;');
});

test('describes the data for screen readers', () => {
  const svg = render(sample('bar'));
  assert.match(svg, /aria-label="Sales"/);
  assert.match(svg, /<desc>A: Mon 3, Tue 7, Wed no value, Thu 5\. B: /);
});

test('uses colours from the request', () => {
  const svg = render(normalise({ type: 'bar', data: [1, 2], colors: ['123456'] }));
  assert.match(svg, /fill="#123456"/);
});

test('fits and wraps text', () => {
  assert.ok(textWidth('WWW', 10) > textWidth('iii', 10));
  assert.equal(fit('Short', 200, 12), 'Short');
  assert.match(fit('A very long label indeed', 50, 12), /…$/);
  assert.ok(wrap('one two three four five six seven', 60, 12).length > 1);
});

test('draws an error image', () => {
  const svg = renderError('Something is wrong <here>', { width: 400, height: 200 });
  assert.match(svg, /couldn(&#39;|')t draw this chart/);
  assert.match(svg, /&lt;here&gt;/);
  assert.match(svg, /width="400"/);
});
