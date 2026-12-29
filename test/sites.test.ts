import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decideSite, parseSites, readNotification, recordSite, removeSite, type Site } from '../source/sites.ts';

const line = (fields: object) => JSON.stringify({ launch: '', attribution: '', title: 'Hello', ...fields });
const known: Site[] = [
  { host: 'chat.example.com', permission: 'allowed', lastSeen: 20 },
  { host: 'news.example.com', permission: 'blocked', lastSeen: 10 },
];

test('the site comes from the address the browser gave, not from the text', () => {
  const launch = '0|1|Default|Chrome|0|https://chat.example.com/|p#https://chat.example.com/#1fake https://evil.example';
  assert.deepEqual(readNotification(line({ launch, attribution: 'evil.example', title: 'https://evil.example/' })), {
    host: 'chat.example.com',
    title: 'https://evil.example/',
  });
});

test('a port is part of the site, and the shown name is used without an address', () => {
  assert.equal(readNotification(line({ launch: '0|1|Default|Chrome|0|http://localhost:8766/|n#1' }))?.host, 'localhost:8766');
  assert.equal(readNotification(line({ attribution: 'mail.example.com' }))?.host, 'mail.example.com');
});

test('notifications without a site and broken lines are ignored', () => {
  for (const text of [line({}), line({ launch: '0|1|Default|Chrome|0|chrome-extension://abc/|x' }), line({ attribution: 'two words' }), line({ attribution: 'Extension' }), '{', 'null', '{}']) {
    assert.equal(readNotification(text), null, text);
  }
});

test('a site seen for the first time is new and gets no permission', () => {
  assert.deepEqual(recordSite(known, 'shop.example.com', 30), [{ host: 'shop.example.com', permission: 'new', lastSeen: 30 }, ...known]);
});

test('seeing a site again keeps its permission, lists it once and moves it up', () => {
  const sites = recordSite(recordSite(known, 'news.example.com', 40), 'news.example.com', 40);
  assert.deepEqual(sites, [{ host: 'news.example.com', permission: 'blocked', lastSeen: 40 }, known[0]]);
});

test('a decision changes one site only, and a removed site is new again', () => {
  assert.deepEqual(decideSite(known, 'news.example.com', 'allowed').map(site => site.permission), ['allowed', 'allowed']);
  assert.deepEqual(decideSite(known, 'unknown.example', 'allowed'), known);
  const sites = recordSite(removeSite(known, 'chat.example.com'), 'chat.example.com', 50);
  assert.equal(sites[0]?.permission, 'new');
});

test('saved sites are read back, damaged or older entries never gain permission', () => {
  assert.deepEqual(parseSites(JSON.stringify(known)), known);
  for (const saved of [null, '', '{', 'null', '{}', '5']) assert.deepEqual(parseSites(saved), [], String(saved));
  assert.deepEqual(parseSites('[null,{"host":5},{"host":"a.example"},{"host":"b.example","permission":"yes","lastSeen":"x"}]'), [
    { host: 'a.example', permission: 'new', lastSeen: 0 },
    { host: 'b.example', permission: 'new', lastSeen: 0 },
  ]);
});
