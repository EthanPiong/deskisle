import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readGitHub, webAddress } from '../source/github.ts';

test('API addresses become pages on github.com', () => {
  const page = (url: string | null) => webAddress('octo/repo', url);
  assert.equal(page('https://api.github.com/repos/octo/repo/pulls/7'), 'https://github.com/octo/repo/pull/7');
  assert.equal(page('https://api.github.com/repos/octo/repo/issues/8'), 'https://github.com/octo/repo/issues/8');
  assert.equal(page('https://api.github.com/repos/octo/repo/commits/abc123'), 'https://github.com/octo/repo/commit/abc123');
  assert.equal(page('https://api.github.com/repos/octo/repo/releases/1'), 'https://github.com/octo/repo');
  assert.equal(page(null), 'https://github.com/octo/repo');
  assert.equal(page('https://evil.test/repos/a/b/pulls/1'), 'https://github.com/octo/repo');
  assert.equal(webAddress('not a repo', null), 'https://github.com/notifications');
});

test('the answer of the helper is read, whatever state it is in', () => {
  const items = [{ title: 'Fix it', repository: 'octo/repo', url: 'https://api.github.com/repos/octo/repo/pulls/7' }, { title: 5 }];
  assert.deepEqual(readGitHub(JSON.stringify({ state: 'ok', items })), { state: 'ok', items: [{ title: 'Fix it', repository: 'octo/repo', address: 'https://github.com/octo/repo/pull/7' }] });
  for (const state of ['missing', 'refused']) assert.deepEqual(readGitHub(JSON.stringify({ state })), { state, items: [] });
  for (const output of ['', 'x', '{"state":"odd"}']) assert.deepEqual(readGitHub(output), { state: 'failed', items: [] });
});
