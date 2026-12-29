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
  battery: { chargePercent: 80, state: 'discharging' },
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
    cpu: '12%',
    memory: '62%',
    network: { connection: 'wifi', download: '1.3 MB/s', upload: '34 KB/s' },
    battery: { charge: '80', level: 80, status: 'normal' },
  });
});

test('a connection other than Wi-Fi is wired', () => {
  const wired = { defaultInterface: { type: 'ethernet' } as NetworkInterface, traffic: traffic(0, 0) };
  assert.equal(buildTopbarView({ ...readings, network: wired }, null).network.connection, 'wired');
});

test('a plugged in battery is marked, also when it is low, full or held below full', () => {
  for (const [chargePercent, state] of [[10, 'charging'], [100, 'full'], [80, 'unknown']] as const) {
    assert.equal(buildTopbarView({ ...readings, battery: { chargePercent, state } }, null).battery?.status, 'charging');
  }
});

test('an unplugged full battery is not marked as charging', () => {
  const unplugged = { chargePercent: 100, state: 'discharging' } as const;
  assert.equal(buildTopbarView({ ...readings, battery: unplugged }, null).battery?.status, 'normal');
});

test('battery is low from 20 percent down', () => {
  const statusAt = (chargePercent: number) =>
    buildTopbarView({ ...readings, battery: { chargePercent, state: 'discharging' } }, null).battery?.status;
  assert.equal(statusAt(20), 'low');
  assert.equal(statusAt(21), 'normal');
});

test('before the first readings everything is a placeholder', () => {
  assert.deepEqual(buildTopbarView(nothingYet, null), {
    cpu: '--',
    memory: '--',
    network: { connection: 'wifi', download: '--', upload: '--' },
    battery: { charge: '--', level: 0, status: 'normal' },
  });
});

test('one failed reading leaves the others alone', () => {
  assert.deepEqual(buildTopbarView({ ...readings, cpu: null }, null), { ...buildTopbarView(readings, null), cpu: '--' });
});

test('without a default network interface the network is offline', () => {
  const offline = { defaultInterface: null, traffic: traffic(0, 0) };
  assert.equal(buildTopbarView({ ...readings, network: offline }, null).network.connection, 'offline');
});

test('connected but without traffic numbers shows placeholders', () => {
  const withoutTraffic = { defaultInterface: wifi, traffic: null };
  assert.deepEqual(buildTopbarView({ ...readings, network: withoutTraffic }, null).network, {
    connection: 'wifi', download: '--', upload: '--',
  });
});

test('battery is hidden only when the computer has none', () => {
  assert.equal(buildTopbarView({ ...readings, battery: null }, 'No battery found.').battery, null);
  assert.equal(buildTopbarView({ ...readings, battery: null }, 'Access denied').battery?.charge, '--');
});
