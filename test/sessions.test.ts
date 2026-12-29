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
