import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newLowBatteries, readBatteries, type DeviceBattery } from '../source/batteries.ts';

const device = (name: string, percent: number, kind: DeviceBattery['kind'] = 'mouse') => ({ name, percent, kind });

test('a battery line is read and anything else is ignored', () => {
  const line = JSON.stringify({ batteries: [device('M721', 40), device('Buds', 101), { name: 5, percent: 1 }, { name: 'x', percent: 0, kind: 'toaster' }] });
  assert.deepEqual(readBatteries(line), [device('M721', 40), device('x', 0, 'other')]);
  for (const other of ['desktop', '{"ports":[]}', '{"batteries":1}', 'null']) assert.equal(readBatteries(other), null, other);
});

test('a low device is told once, and again only after it was charged', () => {
  const first = newLowBatteries(new Set(), [device('M721', 20), device('Buds', 21)]);
  assert.deepEqual(first.found.map(found => found.name), ['M721']);
  const gone = newLowBatteries(first.warned, []);
  assert.deepEqual(newLowBatteries(gone.warned, [device('M721', 15)]).found, []);
  const charged = newLowBatteries(first.warned, [device('M721', 80)]);
  assert.equal(newLowBatteries(charged.warned, [device('M721', 10)]).found.length, 1);
});
