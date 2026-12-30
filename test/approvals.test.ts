import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canAllow, readRequests } from '../source/approvals.ts';
import { addHooks, removeHooks } from '../scripts/hooks.ts';

const id = 'a'.repeat(32);
const request = { id, folder: 'shop', cwd: 'C:/x/shop', tool: 'Bash', detail: 'npm test', truncated: false };

test('pending requests are read and unsound ones dropped', () => {
  const line = JSON.stringify({ requests: [request, { ...request, id: '../x' }, { ...request, tool: 5 }, null] });
  assert.deepEqual(readRequests(line), [request]);
  assert.deepEqual(readRequests('{"requests":[]}'), []);
  assert.equal(readRequests('{"ports":[]}'), null);
  assert.equal(readRequests('desktop'), null);
});

test('allow is offered only when the whole request can be seen', () => {
  assert.equal(canAllow(request), true);
  assert.equal(canAllow({ ...request, detail: 'a\n\tb' }), true);
  assert.equal(canAllow({ ...request, detail: 'x'.repeat(600) }), true);
  for (const detail of ['x'.repeat(601), 'a\n'.repeat(13), 'rm \u202e gpj.exe', 'a\u0000b', 'a\rb', '']) assert.equal(canAllow({ ...request, detail }), false, JSON.stringify(detail.slice(0, 20)));
  assert.equal(canAllow({ ...request, truncated: true }), false);
  // The tool name and folder are shown too, so they must be just as readable.
  for (const field of ['tool', 'cwd']) assert.equal(canAllow({ ...request, [field]: 'a\u202eb' }), false, field);
  assert.equal(canAllow({ ...request, tool: 'x'.repeat(201) }), false);
});

test('the permission hook waits for an answer and leaves with the others', () => {
  const added = addHooks({}, '"C:/pack/desktop-watch.exe"');
  assert.deepEqual(added.hooks.PermissionRequest, [{ hooks: [{ type: 'command', command: '"C:/pack/desktop-watch.exe" --permit', timeout: 600 }] }]);
  assert.equal(added.hooks.Stop![0]!.hooks[0]!.command, '"C:/pack/desktop-watch.exe" --hook');
  assert.deepEqual(removeHooks(added), { hooks: {} });
});
