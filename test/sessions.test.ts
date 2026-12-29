import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addHooks, removeHooks } from '../scripts/hooks.ts';
import { readSession } from '../source/sessions.ts';

const command = '"C:/pack/desktop-watch.exe" --hook';
const settings = { env: { A: '1' }, hooks: { PreToolUse: [{ matcher: 'AskUserQuestion', hooks: [{ type: 'http', url: 'x' }] }] } };

test('hooks are added once and the ones already there stay', () => {
  const once = addHooks(settings, command);
  assert.deepEqual(addHooks(once, command), once);
  assert.deepEqual(once.env, { A: '1' });
  assert.equal(once.hooks.PreToolUse!.length, 2);
  assert.deepEqual(Object.keys(once.hooks).sort(), ['Notification', 'PreToolUse', 'Stop', 'StopFailure']);
  assert.equal(settings.hooks.PreToolUse.length, 1);
});

test('removing takes only the island hooks out', () => {
  assert.deepEqual(removeHooks(addHooks(settings, command)), settings);
  assert.deepEqual(removeHooks({}), {});
});

test('a session line is read and anything else is ignored', () => {
  assert.deepEqual(readSession('{"session":"done","folder":"my-topbar"}'), { kind: 'done', folder: 'my-topbar' });
  for (const line of ['desktop', '{"session":"rm","folder":"a"}', '{"session":"done"}', '{"ports":[]}', 'null']) assert.equal(readSession(line), null, line);
});

test('a session that can be opened carries its window and tab', () => {
  const line = (window: unknown, tab: unknown) => readSession(JSON.stringify({ session: 'done', folder: 'a', window, tab }));
  assert.deepEqual(line(1234, 'YWI='), { kind: 'done', folder: 'a', target: { window: 1234, tab: 'YWI=' } });
  assert.deepEqual(line(1234, '')!.target, { window: 1234, tab: '' });
  for (const [window, tab] of [[0, ''], [-1, ''], [1.5, ''], ['12', ''], [12, 'a b'], [12, '--x'], [12, 'a'.repeat(1500)]]) assert.equal(line(window, tab)!.target, undefined);
});
