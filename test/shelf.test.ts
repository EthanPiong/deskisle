import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addFiles, encodePath, fileName, readFiles, readShelf } from '../source/shelf.ts';

test('only full Windows paths are held, once each, newest first and limited', () => {
  let shelf = addFiles([], ['C:\\a\\one.txt', 'relative.txt', '\\\\server\\share\\x', 'D:\\two']);
  assert.deepEqual(shelf, ['C:\\a\\one.txt', 'D:\\two']);
  shelf = addFiles(shelf, ['D:\\two', 'C:\\three']);
  assert.deepEqual(shelf, ['D:\\two', 'C:\\three', 'C:\\a\\one.txt']);
  assert.equal(addFiles(shelf, Array.from({ length: 20 }, (_, index) => `C:\\${index}`)).length, 8);
});

test('names, the form used in commands and saved lists', () => {
  assert.equal(fileName('C:\\a\\b c.txt'), 'b c.txt');
  assert.equal(fileName('C:\\folder\\'), 'folder');
  assert.equal(Buffer.from(encodePath('C:\\项目\\a.txt'), 'base64').toString('utf8'), 'C:\\项目\\a.txt');
  assert.deepEqual(readFiles('{"files":["C:\\\\a",5]}'), ['C:\\a']);
  assert.deepEqual(readFiles('x'), []);
  assert.deepEqual(readShelf('["C:\\\\a","--x",null]'), ['C:\\a']);
  for (const saved of [null, 'x', '{}']) assert.deepEqual(readShelf(saved), []);
});
