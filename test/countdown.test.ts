import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adjustMinutes, formatRemaining, parseCountdown, pauseCountdown, remainingTime, resumeCountdown, startCountdown } from '../source/countdown.ts';

const MINUTE = 60_000;

test('a started countdown runs down to zero and not below', () => {
  const countdown = startCountdown(25, 1_000);
  assert.equal(remainingTime(countdown, 1_000), 25 * MINUTE);
  assert.equal(remainingTime(countdown, 1_000 + 24 * MINUTE), MINUTE);
  assert.equal(remainingTime(countdown, 1_000 + 30 * MINUTE), 0);
});

test('a paused countdown stands still and goes on where it was', () => {
  const paused = pauseCountdown(startCountdown(5, 0), 2 * MINUTE);
  assert.equal(remainingTime(paused, 60 * MINUTE), 3 * MINUTE);
  assert.equal(remainingTime(resumeCountdown(paused, 60 * MINUTE), 61 * MINUTE), 2 * MINUTE);
});

test('pausing or resuming twice changes nothing', () => {
  const paused = pauseCountdown(startCountdown(5, 0), MINUTE);
  assert.deepEqual(pauseCountdown(paused, 3 * MINUTE), paused);
  const running = resumeCountdown(paused, 4 * MINUTE);
  assert.deepEqual(resumeCountdown(running, 5 * MINUTE), running);
});

test('remaining time shows minutes and seconds, the last second included', () => {
  assert.equal(formatRemaining(25 * MINUTE), '25:00');
  assert.equal(formatRemaining(60 * MINUTE), '60:00');
  assert.equal(formatRemaining(65_000), '01:05');
  assert.equal(formatRemaining(1), '00:01');
  assert.equal(formatRemaining(0), '00:00');
});

test('a saved countdown is read back', () => {
  const running = startCountdown(15, 5_000);
  assert.deepEqual(parseCountdown(JSON.stringify(running)), running);
  const paused = pauseCountdown(running, 6_000);
  assert.deepEqual(parseCountdown(JSON.stringify(paused)), paused);
});

test('missing or damaged saved countdowns are ignored', () => {
  for (const saved of [null, '', '{', 'null', '5', '{}', '{"endsAt":"x","remaining":1}', '{"endsAt":null}', '{"endsAt":null,"remaining":-1}']) {
    assert.equal(parseCountdown(saved), null, String(saved));
  }
});

test('scrolling up adds a minute, down takes one, within 1 to 180', () => {
  assert.equal(adjustMinutes(60, -100), 61);
  assert.equal(adjustMinutes(60, 100), 59);
  assert.equal(adjustMinutes(60, 0), 60);
  assert.equal(adjustMinutes(1, 100), 1);
  assert.equal(adjustMinutes(180, -100), 180);
});
