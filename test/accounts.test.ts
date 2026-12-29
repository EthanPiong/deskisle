import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseAccounts } from '../source/accounts.ts';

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
