import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DROP_EASING, RESHAPE_EASING, springProgress } from '../source/motion.ts';

const samples = Array.from({ length: 1001 }, (_, step) => springProgress(step / 1000, 0.55));

test('the drop starts at rest and ends exactly in place', () => {
  assert.equal(samples[0], 0);
  assert.equal(samples.at(-1), 1);
});

test('the drop goes past its place once, clearly but not wildly', () => {
  const peak = Math.max(...samples);
  assert.ok(peak > 1.08 && peak < 1.2, `peak ${peak}`);
});

test('after coming back up it does not visibly swing again', () => {
  const afterPeak = samples.slice(samples.indexOf(Math.max(...samples)));
  assert.ok(Math.min(...afterPeak) > 0.97);
  const afterReturn = afterPeak.slice(afterPeak.indexOf(Math.min(...afterPeak)));
  assert.ok(Math.max(...afterReturn) < 1.005);
});

test('no step is large enough to look like a jump', () => {
  const largest = Math.max(...samples.slice(1).map((value, index) => Math.abs(value - samples[index]!)));
  assert.ok(largest < 0.01, `largest step ${largest}`);
});

test('the easing is a CSS linear() list from 0 to 1', () => {
  for (const easing of [DROP_EASING, RESHAPE_EASING]) assert.match(easing, /^linear\(0, .*, 1\)$/);
});
