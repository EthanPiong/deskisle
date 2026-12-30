import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addFiles, describeFiles, newFiles, readCopied, removeFiles, encodePath, fileName, readShelf } from '../source/shelf.ts';

test('only full Windows paths are held, once each, newest first and limited', () => {
  let shelf = addFiles([], ['C:\\a\\one.txt', 'relative.txt', '\\\\server\\share\\x', 'D:\\two']);
  assert.deepEqual(shelf, ['C:\\a\\one.txt', 'D:\\two']);
  shelf = addFiles(shelf, ['D:\\two', 'C:\\three']);
  assert.deepEqual(shelf, ['D:\\two', 'C:\\three', 'C:\\a\\one.txt']);
  assert.equal(addFiles(shelf, Array.from({ length: 40 }, (_, index) => `C:\\${index}`)).length, 30);
});

test('names, the form used in commands and saved lists', () => {
  assert.equal(fileName('C:\\a\\b c.txt'), 'b c.txt');
  assert.equal(fileName('C:\\folder\\'), 'folder');
  assert.equal(Buffer.from(encodePath('C:\\项目\\a.txt'), 'base64').toString('utf8'), 'C:\\项目\\a.txt');
  assert.deepEqual(readShelf('["C:\\\\a","--x",null]'), ['C:\\a']);
  for (const saved of [null, 'x', '{}']) assert.deepEqual(readShelf(saved), []);
});

test('copied files are read from the helper, and only new ones are counted', () => {
  assert.deepEqual(readCopied('{"copied":["C:\\\\a","x",5],"folders":["C:\\\\a"]}'), { files: ['C:\\a'], folders: ['C:\\a'] });
  for (const line of ['x', '{"files":["C:\\\\a"]}', 'desktop']) assert.equal(readCopied(line), null, line);
  assert.deepEqual(newFiles(['C:\\a'], ['C:\\b', 'C:\\a', 'C:\\b']), ['C:\\b']);
});

test('dropped files leave the shelf and the others stay', () => {
  assert.deepEqual(removeFiles(['C:\\a', 'C:\\b', 'C:\\c'], ['C:\\a', 'C:\\c']), ['C:\\b']);
});

test('a notice says what was added: name, kind and how many more', () => {
  assert.deepEqual(describeFiles(['C:\\x\\Report.PDF'], []), { name: 'Report.PDF', others: 0, group: 'document', badge: 'PDF' });
  assert.deepEqual(describeFiles(['C:\\x\\a.png', 'C:\\x\\b.jpg'], []), { name: 'a.png', others: 1, group: 'image', badge: 'PNG' });
  // Different kinds together are only files.
  assert.deepEqual(describeFiles(['C:\\x\\a.png', 'C:\\x\\b.zip'], []), { name: 'a.png', others: 1, group: 'other', badge: '' });
  assert.deepEqual(describeFiles(['C:\\x\\v1.2'], ['C:\\x\\v1.2']), { name: 'v1.2', others: 0, group: 'folder', badge: '' });
  for (const path of ['C:\\x\\LICENSE', 'C:\\x\\.env', 'C:\\x\\a.backupfile']) assert.equal(describeFiles([path], []).badge, '', path);
});
