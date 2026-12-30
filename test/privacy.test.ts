import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readUsage, startedUsing } from '../source/privacy.ts';

test('programs using the microphone or camera are read and unsound entries dropped', () => {
  const line = JSON.stringify({ using: [{ device: 'microphone', program: 'Zoom' }, { device: 'camera', program: '' }, { device: 'speaker', program: 'x' }, { device: 'camera', program: 5 }] });
  assert.deepEqual(readUsage(line), { microphone: ['Zoom'], camera: [] });
  assert.deepEqual(readUsage('{"using":[]}'), { microphone: [], camera: [] });
  assert.equal(readUsage('{"ports":[]}'), null);
  assert.equal(readUsage('app'), null);
});

test('only a use that just started is announced', () => {
  const none = { microphone: [], camera: [] };
  const call = { microphone: ['Teams'], camera: ['Teams'] };
  assert.deepEqual(startedUsing(none, call), call);
  assert.deepEqual(startedUsing(call, call), none);
  assert.deepEqual(startedUsing(call, { microphone: ['Teams', 'chrome'], camera: [] }), { microphone: ['chrome'], camera: [] });
});
