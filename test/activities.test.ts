import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NetworkInterface } from 'zebar';
import { findAlert, formatSong, groupContainers, parseContainers } from '../source/activities.ts';
import type { SystemReadings } from '../source/view.ts';

const online = { defaultInterface: { type: 'wifi' } as NetworkInterface, traffic: null };
const offline = { defaultInterface: null, traffic: null };
const nothing: SystemReadings = { cpu: null, memory: null, network: null, battery: null };
const battery = (chargePercent: number, state: 'charging' | 'discharging' = 'discharging') => ({ ...nothing, battery: { chargePercent, state } });

test('losing the network is reported once', () => {
  assert.equal(findAlert({ ...nothing, network: online }, { ...nothing, network: offline }), 'offline');
  assert.equal(findAlert({ ...nothing, network: offline }, { ...nothing, network: offline }), null);
  assert.equal(findAlert({ ...nothing, network: offline }, { ...nothing, network: online }), null);
});

test('reaching 20 percent is reported once', () => {
  assert.equal(findAlert(battery(21), battery(20)), 'battery-low');
  assert.equal(findAlert(battery(20), battery(19)), null);
});

test('unplugging a nearly empty battery is reported, plugging in is not', () => {
  assert.equal(findAlert(battery(12, 'charging'), battery(12)), 'battery-low');
  assert.equal(findAlert(battery(12), battery(12, 'charging')), null);
});

test('missing readings never cause an alert', () => {
  assert.equal(findAlert(nothing, { ...nothing, network: offline }), null);
  assert.equal(findAlert({ ...nothing, network: online }, nothing), null);
  assert.equal(findAlert(nothing, battery(5)), null);
  assert.equal(findAlert(battery(30), nothing), null);
});

test('containers are listed with the running ones first', () => {
  assert.deepEqual(parseContainers('api\texited\tshop\r\npostgres\trunning\tshop\t0.0.0.0:5433->5432/tcp, [::]:5433->5432/tcp, 0.0.0.0:8000-8002->8000-8002/tcp, 9000/tcp\nredis\trunning\t\n'), [
    { name: 'postgres', state: 'running', project: 'shop', ports: [5433, 8000, 8001, 8002] },
    { name: 'redis', state: 'running', project: '', ports: [] },
    { name: 'api', state: 'exited', project: 'shop', ports: [] },
  ]);
});

test('containers are grouped by project, projects with something running first', () => {
  const groups = groupContainers(parseContainers('old\texited\tarchive\napi\texited\tshop\ndb\trunning\tshop\nloose\trunning'));
  assert.deepEqual(
    groups.map(({ project, running, containers }) => [project, running, containers.map(container => container.name)]),
    [['shop', 1, ['db', 'api']], ['', 1, ['loose']], ['archive', 0, ['old']]],
  );
  assert.deepEqual(groupContainers([]), []);
});

test('no containers and unexpected lines give an empty list', () => {
  assert.deepEqual(parseContainers(''), []);
  assert.deepEqual(parseContainers('\n  \nsomething else\n'), []);
});

test('a song shows its title and, when known, the artist', () => {
  assert.equal(formatSong({ title: '夜曲', artist: '周杰伦' }), '夜曲 - 周杰伦');
  assert.equal(formatSong({ title: 'Lecture', artist: '' }), 'Lecture');
  assert.equal(formatSong({ title: null, artist: 'Someone' }), 'Someone');
  assert.equal(formatSong({ title: null, artist: null }), null);
  assert.equal(formatSong(null), null);
});
