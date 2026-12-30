export interface Todo {
  id: string;
  title: string;
  isDone: boolean;
}

export const MOST_TODOS = 30;

export function addTodo(todos: Todo[], typed: string, id: string): Todo[] {
  const title = typed.trim().slice(0, 200);
  return title && todos.length < MOST_TODOS ? [...todos, { id, title, isDone: false }] : todos;
}

export function toggleTodo(todos: Todo[], id: string): Todo[] {
  return todos.map(todo => (todo.id === id ? { ...todo, isDone: !todo.isDone } : todo));
}

export function removeTodo(todos: Todo[], id: string): Todo[] {
  return todos.filter(todo => todo.id !== id);
}

export function readTodos(saved: string | null): Todo[] {
  try {
    const list = JSON.parse(saved ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.filter(entry => typeof entry?.id === 'string' && typeof entry.title === 'string' && typeof entry.isDone === 'boolean').slice(0, MOST_TODOS);
  } catch {
    return [];
  }
}
