import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskEmail, moveTo, orderAccounts, parseAccounts, priorityTiers, quotaLevel, readCheck, readFlag, aliasArguments, recovered, planTier, cardTools, readHiddenTools } from '../source/accounts.ts';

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

const account = (number: number, five: number | null, seven = 0, isActive = false) => ({
  number, email: '', alias: '', isActive,
  fiveHour: five === null ? null : { percent: five, resetsIn: '' },
  sevenDay: { percent: seven, resetsIn: '' },
});

test('a weekly limit that will not last to its reset says when it runs out', () => {
  const weekly = (willLastToReset: boolean) => ({ pct: 70, countdown: '3d', willLastToReset, projectedExhaustionAt: '2026-07-20T10:00:00Z' });
  const output = JSON.stringify({ accounts: [{ number: 1, usage: { sevenDay: weekly(false) } }, { number: 2, disabled: true, usage: { sevenDay: weekly(true) } }] });
  const [short, lasting] = parseAccounts(output)!;
  assert.equal(short!.sevenDay!.runsOutAt, '2026-07-20T10:00:00Z');
  assert.equal(lasting!.sevenDay!.runsOutAt, undefined);
  assert.equal(short!.isDisabled, undefined);
  assert.equal(lasting!.isDisabled, true);
});

test('an account recovers when its five hour limit drops from red', () => {
  const before = [account(1, 100), account(2, 79), account(3, 85), account(4, 90)];
  const after = [account(1, 0), account(2, 0), account(3, 82), account(4, null)];
  assert.deepEqual(recovered(before, after).map(found => found.number), [1]);
  assert.deepEqual(recovered([], after), []);
});

test('a typed name becomes a command only when it is safe', () => {
  assert.deepEqual(aliasArguments(2, '  work.me-1 '), ['alias', '2', 'work.me-1']);
  assert.deepEqual(aliasArguments(2, ''), ['alias', '2', '--unset']);
  for (const typed of ['--unset', '-x', 'two words', '123', 'a'.repeat(21), '公司']) assert.equal(aliasArguments(2, typed), null, typed);
});

test('the plan is read and sorted into a tier', () => {
  const [found] = parseAccounts(JSON.stringify({ accounts: [{ number: 1, plan: { label: 'Max 20x' } }] }))!;
  assert.equal(found!.plan, 'Max 20x');
  assert.deepEqual(['Free', 'Pro', 'Max 5x', 'Ultra', 'Team', 'Enterprise', 'default_x', ''].map(planTier), ['free', 'pro', 'max', 'ultra', 'team', 'team', '', '']);
});

test('saved button choices are read, and an older or odd value hides nothing', () => {
  assert.deepEqual(readHiddenTools('["pause","rm","remote"]'), ['remote', 'pause']);
  for (const saved of [null, '', 'x', '{"2":["remote"]}', 'null', '5']) assert.deepEqual(readHiddenTools(saved), [], String(saved));
});

test('a hidden button stays hidden, except the one that resumes a paused account', () => {
  assert.deepEqual(cardTools([], false), ['remote', 'pause']);
  assert.deepEqual(cardTools(['remote', 'pause'], false), []);
  assert.deepEqual(cardTools(['remote', 'pause'], true), ['pause']);
});
