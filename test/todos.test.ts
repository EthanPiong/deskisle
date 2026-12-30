import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addTodo, readTodos, removeTodo, toggleTodo } from '../source/todos.ts';

test('tasks are added trimmed, ticked and removed', () => {
  let todos = addTodo([], '  ship it  ', 'a');
  todos = addTodo(todos, '   ', 'b');
  todos = addTodo(todos, 'x'.repeat(300), 'c');
  assert.deepEqual(todos.map(todo => [todo.id, todo.title.length, todo.isDone]), [['a', 7, false], ['c', 200, false]]);
  todos = toggleTodo(todos, 'a');
  assert.equal(todos[0]!.isDone, true);
  assert.deepEqual(removeTodo(todos, 'a').map(todo => todo.id), ['c']);
});

test('the list is limited and saved tasks are read back safely', () => {
  const full = Array.from({ length: 30 }, (_, index) => ({ id: String(index), title: 't', isDone: false }));
  assert.equal(addTodo(full, 'one more', 'z').length, 30);
  assert.deepEqual(readTodos(JSON.stringify(full.slice(0, 2))), full.slice(0, 2));
  for (const saved of [null, 'x', '{}', '[null,{"id":1}]']) assert.deepEqual(readTodos(saved), [], String(saved));
});
