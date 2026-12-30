import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readPins, togglePin } from '../source/pins.ts';

test('a tool is pinned or unpinned, and the bar holds only five', () => {
  assert.deepEqual(togglePin(['ports'], 'ports'), []);
  assert.deepEqual(togglePin(['ports'], 'files'), ['ports', 'files']);
  const full = readPins(JSON.stringify(['countdown', 'ports', 'accounts', 'containers', 'files']));
  assert.equal(togglePin(full, 'sites'), full);
  assert.equal(togglePin(full, 'files').length, 4);
});

test('saved pins are read back safely, and the old four are the default', () => {
  const standard = ['countdown', 'ports', 'accounts', 'containers'];
  for (const saved of [null, 'x', '{}']) assert.deepEqual(readPins(saved), standard, String(saved));
  assert.deepEqual(readPins('[]'), []);
  assert.deepEqual(readPins('["files","files","nope",3]'), ['files']);
});
