import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NetworkInterface, NetworkTraffic } from 'zebar';
import { buildTopbarView, formatClock, formatPercent, formatSpeed, type SystemReadings } from '../source/view.ts';

const wifi = { type: 'wifi' } as NetworkInterface;

function traffic(received: number, transmitted: number): NetworkTraffic {
  return { received: { bytes: received }, transmitted: { bytes: transmitted } } as NetworkTraffic;
}

const readings: SystemReadings = {
  cpu: { usage: 12.4 },
  memory: { usage: 61.5 },
  network: { defaultInterface: wifi, traffic: traffic(1_250_000, 34_000) },
  battery: { chargePercent: 80, isCharging: false },
};

const nothingYet: SystemReadings = { cpu: null, memory: null, network: null, battery: null };

test('clock shows date, weekday and padded 24-hour time', () => {
  assert.equal(formatClock(new Date(2026, 11, 29, 9, 5)), '12月29日 周二 09:05');
  assert.equal(formatClock(new Date(2027, 0, 3, 0, 0)), '1月3日 周日 00:00');
});

test('percent is rounded and kept within 0 to 100', () => {
  assert.equal(formatPercent(12.4), '12%');
  assert.equal(formatPercent(0), '0%');
  assert.equal(formatPercent(100.6), '100%');
  assert.equal(formatPercent(-1), '0%');
});

test('percent without a usable number is a placeholder', () => {
  for (const missing of [null, undefined, NaN, Infinity]) assert.equal(formatPercent(missing), '--');
});

test('speed picks a unit and never shows 1000 of a smaller one', () => {
  assert.equal(formatSpeed(0), '0 KB/s');
  assert.equal(formatSpeed(34_000), '34 KB/s');
  assert.equal(formatSpeed(999_400), '999 KB/s');
  assert.equal(formatSpeed(999_600), '1.0 MB/s');
  assert.equal(formatSpeed(1_250_000), '1.3 MB/s');
  assert.equal(formatSpeed(999_960_000), '1.0 GB/s');
});

test('speed without a usable number is a placeholder', () => {
  for (const missing of [null, undefined, NaN, -5]) assert.equal(formatSpeed(missing), '--');
});

test('all readings are shown', () => {
  assert.deepEqual(buildTopbarView(readings, null), {
    cpu: '12%', memory: '62%', network: '↓ 1.3 MB/s  ↑ 34 KB/s', battery: '80%',
  });
});

test('charging is marked', () => {
  assert.equal(buildTopbarView({ ...readings, battery: { chargePercent: 80, isCharging: true } }, null).battery, '⚡ 80%');
});

test('before the first readings everything is a placeholder', () => {
  assert.deepEqual(buildTopbarView(nothingYet, null), { cpu: '--', memory: '--', network: '--', battery: '--' });
});

test('one failed reading leaves the others alone', () => {
  assert.deepEqual(buildTopbarView({ ...readings, cpu: null }, null), {
    cpu: '--', memory: '62%', network: '↓ 1.3 MB/s  ↑ 34 KB/s', battery: '80%',
  });
});

test('without a default network interface the network is offline', () => {
  const offline = { defaultInterface: null, traffic: traffic(0, 0) };
  assert.equal(buildTopbarView({ ...readings, network: offline }, null).network, '离线');
});

test('connected but without traffic numbers shows placeholders', () => {
  assert.equal(buildTopbarView({ ...readings, network: { defaultInterface: wifi, traffic: null } }, null).network, '↓ --  ↑ --');
});

test('battery is hidden only when the computer has none', () => {
  assert.equal(buildTopbarView({ ...readings, battery: null }, 'No battery found.').battery, null);
  assert.equal(buildTopbarView({ ...readings, battery: null }, 'Access denied').battery, '--');
});
