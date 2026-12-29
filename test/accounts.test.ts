import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskEmail, moveTo, orderAccounts, parseAccounts, priorityTiers, quotaLevel, readCheck, readFlag } from '../source/accounts.ts';

const usage = (pct: number, countdown: string) => ({ pct, countdown });

test('accounts are read with the active one marked', () => {
  const output = JSON.stringify({
    activeAccountNumber: 2,
    accounts: [
      { number: 1, email: 'first@example.com', active: false, usage: { fiveHour: usage(100, '57m'), sevenDay: usage(16.4, '2d 18h') } },
      { number: 2, email: 'second@example.com', alias: 'work', active: true, usage: { fiveHour: usage(22, '4h 27m') } },
    ],
  });
  assert.deepEqual(parseAccounts(output), [
    { number: 1, email: 'first@example.com', alias: '', isActive: false, fiveHour: { percent: 100, resetsIn: '57m' }, sevenDay: { percent: 16, resetsIn: '2d 18h' } },
    { number: 2, email: 'second@example.com', alias: 'work', isActive: true, fiveHour: { percent: 22, resetsIn: '4h 27m' }, sevenDay: null },
  ]);
});

test('missing usage is left empty and unusable entries are skipped', () => {
  const output = JSON.stringify({ accounts: [{ number: 3, email: 'a@b.c' }, { number: '4; rm' }, { number: 0 }, null] });
  assert.deepEqual(parseAccounts(output), [{ number: 3, email: 'a@b.c', alias: '', isActive: false, fiveHour: null, sevenDay: null }]);
});

test('output that is not an account list gives null', () => {
  for (const output of ['', 'Error: no accounts', 'null', '{}', '{"accounts":5}']) assert.equal(parseAccounts(output), null, output);
});

test('only the first five letters of an email show', () => {
  assert.equal(maskEmail('abcdefgh@example.com'), 'abcde•••••');
  assert.equal(maskEmail('abc@example.com'), 'abc•••••');
  assert.equal(maskEmail(''), '•••••');
});

test('a quota is green below 50, yellow from 50 and red from 80', () => {
  assert.deepEqual([0, 49, 50, 79, 80, 100, 120].map(quotaLevel), ['ok', 'ok', 'warning', 'warning', 'critical', 'critical', 'critical']);
});

test('accounts follow the saved order, new ones go last and removed ones drop out', () => {
  const accounts = [1, 2, 3].map(number => ({ number }));
  const numbers = (order: unknown) => orderAccounts(accounts, order).map(account => account.number);
  assert.deepEqual(numbers([3, 9, 1]), [3, 1, 2]);
  for (const saved of [null, 'x', {}, []]) assert.deepEqual(numbers(saved), [1, 2, 3]);
});

test('a dragged account lands where it is dropped', () => {
  assert.deepEqual(moveTo([1, 2, 3], 3, 0), [3, 1, 2]);
  assert.deepEqual(moveTo([1, 2, 3], 1, 2), [2, 3, 1]);
  assert.deepEqual(moveTo([1, 2, 3], 2, 9), [1, 3, 2]);
  assert.deepEqual(moveTo([1, 2, 3], 2, -1), [2, 1, 3]);
  assert.deepEqual(moveTo([1, 2, 3], 9, 0), [1, 2, 3]);
});

test('the first account gets the highest tier', () => {
  assert.deepEqual(priorityTiers([2, 1, 3]), [[2, 3], [1, 2], [3, 1]]);
});

test('the exit code says what a check did', () => {
  assert.deepEqual([0, 2, 3, 1, null].map(readCheck), ['switched', 'unchanged', 'blocked', 'failed', 'failed']);
});

test('only the word true turns a setting on', () => {
  assert.deepEqual(['true\r\n', 'false\n', '', 'error: true?'].map(readFlag), [true, false, false, false]);
});
