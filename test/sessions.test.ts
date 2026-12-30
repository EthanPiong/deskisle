import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addHooks, removeHooks } from '../scripts/hooks.ts';
import { applyEvent, countWaiting, keepAlive, markSeen, readAlive, readSession, readStored, sortSessions, type SessionEvent } from '../source/sessions.ts';

const command = '"C:/pack/desktop-watch.exe"';
const settings = { env: { A: '1' }, hooks: { PreToolUse: [{ matcher: 'AskUserQuestion', hooks: [{ type: 'http', url: 'x' }] }] } };

test('hooks are added once and the ones already there stay', () => {
  const once = addHooks(settings, command);
  assert.deepEqual(addHooks(once, command), once);
  assert.deepEqual(once.env, { A: '1' });
  assert.equal(once.hooks.PreToolUse!.length, 2);
  assert.deepEqual(Object.keys(once.hooks).sort(), ['Notification', 'PermissionRequest', 'PostToolUse', 'PostToolUseFailure', 'PreToolUse', 'SessionEnd', 'Stop', 'StopFailure', 'UserPromptSubmit']);
  assert.equal(settings.hooks.PreToolUse.length, 1);
});

test('removing takes only the island hooks out', () => {
  assert.deepEqual(removeHooks(addHooks(settings, command)), settings);
  assert.deepEqual(removeHooks({}), {});
});

test('a session line is read and anything else is ignored', () => {
  assert.deepEqual(readSession('{"session":"done","folder":"deskisle"}'), { kind: 'done', folder: 'deskisle' });
  for (const line of ['desktop', '{"session":"rm","folder":"a"}', '{"session":"done"}', '{"ports":[]}', 'null']) assert.equal(readSession(line), null, line);
});

test('a session that can be opened carries its window and tab', () => {
  const line = (window: unknown, tab: unknown) => readSession(JSON.stringify({ session: 'done', folder: 'a', window, tab }));
  assert.deepEqual(line(1234, 'YWI='), { kind: 'done', folder: 'a', target: { window: 1234, tab: 'YWI=' } });
  assert.deepEqual(line(1234, '')!.target, { window: 1234, tab: '' });
  for (const [window, tab] of [[0, ''], [-1, ''], [1.5, ''], ['12', ''], [12, 'a b'], [12, '--x'], [12, 'a'.repeat(1500)]]) assert.equal(line(window, tab)!.target, undefined);
});

const event = (kind: SessionEvent['kind'], id = 'a', pid = 10): SessionEvent => ({ kind, folder: 'shop', id, pid });

test('a session line carries its id and process when they are sound', () => {
  const line = (id: unknown, pid: unknown) => readSession(JSON.stringify({ session: 'working', folder: 'a', id, pid }))!;
  assert.deepEqual(line('ab-12', 77), { kind: 'working', folder: 'a', id: 'ab-12', pid: 77 });
  for (const [id, pid] of [['a b', -1], [5, 1.5], ['x'.repeat(65), '7']]) assert.deepEqual(line(id, pid), { kind: 'working', folder: 'a' });
});

test('each session keeps its latest state, and ending removes it', () => {
  let list = applyEvent([], event('done'), 100);
  list = applyEvent(list, event('done', 'b', 11), 200);
  list = applyEvent(markSeen(list, 'a'), event('working'), 300);
  assert.deepEqual(list.map(session => [session.id, session.state, session.seen]), [['b', 'done', false], ['a', 'working', false]]);
  assert.deepEqual(applyEvent(list, event('ended'), 400).map(session => session.id), ['b']);
});

test('sessions needing you come first and only unseen ones are counted', () => {
  let list = applyEvent([], event('working', 'w'), 500);
  list = applyEvent(list, event('done', 'd'), 100);
  list = applyEvent(list, event('approval', 'p'), 50);
  list = applyEvent(list, event('limit', 'l'), 60);
  assert.deepEqual(sortSessions(list).map(session => session.id), ['p', 'l', 'd', 'w']);
  assert.equal(countWaiting(list), 3);
  assert.equal(countWaiting(markSeen(list, 'd')), 2);
});

test('sessions whose process has gone are dropped, and saved ones are read back safely', () => {
  const list = applyEvent(applyEvent([], event('done', 'a', 10), 1), event('done', 'b', 11), 2);
  assert.deepEqual(keepAlive(list, [11]).map(session => session.id), ['b']);
  assert.deepEqual(readAlive('{"alive":[1,2]}'), [1, 2]);
  assert.equal(readAlive('{"ports":[]}'), null);
  assert.deepEqual(readStored(JSON.stringify(list)), list);
  for (const saved of [null, 'x', '{}', '[null,{"id":5}]']) assert.deepEqual(readStored(saved), [], String(saved));
});
