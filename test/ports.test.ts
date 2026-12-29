import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterPorts, groupPorts, readPorts, type Port } from '../source/ports.ts';

const port = (number: number, program: string, isOnNetwork = false): Port => ({ port: number, program, isOnNetwork });

test('a port line from the helper is read, anything else is not', () => {
  assert.deepEqual(readPorts('{"ports":[{"port":3000,"program":"node","lan":true}]}'), [port(3000, 'node', true)]);
  assert.deepEqual(readPorts('{"ports":[{"port":0},{"port":70000,"program":"x"},null,{"port":80}]}'), [port(80, '')]);
  for (const line of ['desktop', '{"launch":"x"}', '{', 'null', '{"ports":5}']) assert.equal(readPorts(line), null, line);
});

test('Windows ports are kept apart and both lists are in port order', () => {
  const groups = groupPorts([port(5432, 'postgres'), port(445, 'System'), port(3000, 'node'), port(135, 'svchost')], []);
  assert.deepEqual(groups.own.map(entry => entry.port), [3000, 5432]);
  assert.deepEqual(groups.system.map(entry => entry.port), [135, 445]);
});

test('a port Docker publishes shows the container name', () => {
  const containers = [{ name: 'shop-db', ports: [5433] }];
  const groups = groupPorts([port(5433, 'com.docker.backend', true), port(5432, 'postgres'), port(9, 'com.docker.backend')], containers);
  assert.deepEqual(groups.own.map(entry => entry.name), ['com.docker.backend', 'postgres', 'shop-db']);
});

test('a port listed twice appears once and counts as open if either is', () => {
  assert.deepEqual(groupPorts([port(80, 'node'), port(80, 'node', true)], []).own, [{ port: 80, name: 'node', isOnNetwork: true }]);
});

test('a search matches part of the name in any case, or part of the number', () => {
  const entries = groupPorts([port(3000, 'node'), port(5432, 'postgres'), port(5433, 'Cursor')], []).own;
  const found = (query: string) => filterPorts(entries, query).map(entry => entry.port);
  assert.deepEqual(found('POST'), [5432]);
  assert.deepEqual(found(' 543 '), [5432, 5433]);
  assert.deepEqual(found(''), [3000, 5432, 5433]);
  assert.deepEqual(found('nothing'), []);
  assert.deepEqual(found("po's't"), [5432]);
});
