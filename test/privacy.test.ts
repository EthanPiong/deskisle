import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readUsage } from '../source/privacy.ts';

test('programs using the microphone or camera are read and unsound entries dropped', () => {
  const line = JSON.stringify({ using: [{ device: 'microphone', program: 'Zoom' }, { device: 'camera', program: '' }, { device: 'speaker', program: 'x' }, { device: 'camera', program: 5 }] });
  assert.deepEqual(readUsage(line), { microphone: ['Zoom'], camera: [] });
  assert.deepEqual(readUsage('{"using":[]}'), { microphone: [], camera: [] });
  assert.equal(readUsage('{"ports":[]}'), null);
  assert.equal(readUsage('app'), null);
});
