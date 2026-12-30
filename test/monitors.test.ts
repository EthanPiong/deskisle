import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addMonitor, parseAddress, readMonitors, recordStatus, type Monitor } from '../source/monitors.ts';

const monitor = (extra: Partial<Monitor> = {}): Monitor => ({ address: 'https://a.test', failures: 0, status: 200, ...extra });

test('typed addresses are completed, and unsafe ones refused', () => {
  assert.equal(parseAddress(' example.com/health '), 'https://example.com/health');
  assert.equal(parseAddress('http://localhost:3000/api?x=1&y=2'), 'http://localhost:3000/api?x=1&y=2');
  for (const bad of ['', 'ftp://a.test', 'file:///c:/x', 'https://user:pass@a.test', 'a b.com', 'https://a.test/"x', `https://a.test/${'x'.repeat(200)}`, '--help']) assert.equal(parseAddress(bad), null, bad);
});

test('the same address is added once and the list is limited', () => {
  assert.equal(addMonitor([monitor()], 'https://a.test').length, 1);
  const full = Array.from({ length: 10 }, (_, index) => monitor({ address: `https://${index}.test` }));
  assert.equal(addMonitor(full, 'https://more.test').length, 10);
});

test('down is told after two failures in a row and only once, and recovery once', () => {
  const first = recordStatus(monitor(), 500);
  assert.equal(first.change, null);
  const second = recordStatus(first.monitor, 0);
  assert.equal(second.change, 'down');
  assert.equal(recordStatus(second.monitor, 0).change, null);
  assert.equal(recordStatus(second.monitor, 301).change, 'up');
  assert.equal(recordStatus(first.monitor, 200).monitor.failures, 0);
});

test('saved monitors are read back safely', () => {
  assert.deepEqual(readMonitors(JSON.stringify([monitor()])), [monitor()]);
  for (const saved of [null, 'x', '{}', '[null,{"address":"--x"}]']) assert.deepEqual(readMonitors(saved), [], String(saved));
});
