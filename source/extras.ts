// The panels reached from the clock and the More button.
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { shellExec } from 'zebar';
import { readGitHub, type GitHubAnswer } from './github.ts';
import { monthGrid, readCalendar, upcoming } from './ical.ts';
import { addMonitor, isDown, parseAddress, readMonitors, recordStatus, MOST_MONITORS, type Monitor } from './monitors.ts';
import { addFiles, encodePath, fileName, readFiles, readShelf } from './shelf.ts';
import { text } from './text.ts';
import { addTodo, readTodos, removeTodo, toggleTodo, type Todo } from './todos.ts';

export type ExtraPanel = 'calendar' | 'more' | 'monitors' | 'todos' | 'github' | 'files';

export interface Island {
  helper: () => string;
  open: (panel: ExtraPanel) => void;
  close: () => void;
  report: (error: unknown) => void;
  alert: (message: string) => void;
}

const CALENDAR_PAUSE = 10 * 60_000;
const DAYS_AHEAD = 14;
const LARGEST_AGENDA = 5;

const getElement = (id: string): HTMLElement => document.getElementById(id)!;

function createElement(tag: string, content: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = content;
  return element;
}

let calendar: ReturnType<typeof readCalendar> = null;
let calendarNote = '';

async function readFeed(island: Island): Promise<void> {
  const result = await shellExec(island.helper(), ['--calendar']);
  const found = result.code === 0 ? readCalendar(result.stdout) : null;
  // A feed that cannot be read for a while keeps what was read before.
  if (found) calendar = found;
  calendarNote = found ? '' : result.stdout.startsWith('{') ? text.calendarMissing : text.calendarFailed;
  showCalendar();
}

function showCalendar(): void {
  const today = new Date();
  getElement('date').textContent = today.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
  getElement('calendar-heading').textContent = today.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const cells = text.weekdays.map(name => createElement('small', name));
  for (const day of monthGrid(today.getFullYear(), today.getMonth() + 1)) {
    const cell = createElement('span', day === 0 ? '' : String(day));
    if (day === today.getDate()) cell.ariaCurrent = 'date';
    cells.push(cell);
  }
  getElement('month').replaceChildren(...cells);

  const events = calendar ? upcoming(calendar, today.getTime(), DAYS_AHEAD).slice(0, LARGEST_AGENDA) : [];
  const rows = events.map(({ title, start, isAllDay }) => {
    const when = new Date(start).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', ...(!isAllDay && { hour: '2-digit', minute: '2-digit' }) });
    const row = document.createElement('li');
    row.append(createElement('small', when), createElement('span', title || text.untitled));
    return row;
  });
  getElement('agenda').replaceChildren(...rows);
  getElement('calendar-note').textContent = calendarNote || (calendar && events.length === 0 ? text.noMeetings : '');
}

const MONITORS_KEY = 'monitors';
const CHECK_PAUSE = 60_000;
let monitors = readMonitors(localStorage.getItem(MONITORS_KEY));

// A list row: what it is, a short state, and a button that takes it away.
function createEntry(name: string, state: string, remove: () => void): HTMLLIElement {
  const row = document.createElement('li');
  const label = createElement('span', name);
  label.title = name;
  const button = createElement('button', '×');
  button.className = 'forget';
  button.title = button.ariaLabel = text.remove(name);
  button.addEventListener('click', remove);
  row.append(label, createElement('small', state), button);
  return row;
}

let unreadOnGitHub = 0;

// The More button counts what needs a look: sites that are down and unread GitHub notifications.
function showCounts(): void {
  const down = monitors.filter(isDown).length;
  const total = down + unreadOnGitHub;
  getElement('more-count').textContent = total > 0 ? String(total) : '';
  getElement('open-more').toggleAttribute('data-problem', down > 0);
  getElement('monitors-state').textContent = down > 0 ? text.sitesDown(down) : text.sitesWatched(monitors.length);
}

function setMonitors(next: Monitor[]): void {
  monitors = next;
  localStorage.setItem(MONITORS_KEY, JSON.stringify(monitors));
  const rows = monitors.map(monitor => {
    const { address, status } = monitor;
    const state = isDown(monitor) ? text.down(status ?? 0) : status === null ? text.checking : monitor.failures > 0 ? text.retrying : text.up;
    const row = createEntry(address.replace(/^https?:\/\//, ''), state, () => setMonitors(monitors.filter(other => other.address !== address)));
    if (isDown(monitor)) row.dataset.problem = 'true';
    return row;
  });
  // Rebuilt only on a change, so a click or the keyboard focus is not lost to a routine check.
  const list = getElement('monitor-list');
  const shown = rows.map(row => row.textContent).join('\n');
  if (list.dataset.shown !== shown) list.replaceChildren(...rows);
  list.dataset.shown = shown;
  showCounts();
}

async function check(island: Island, address: string): Promise<void> {
  const result = await shellExec(island.helper(), ['--check', address]);
  const current = monitors.find(monitor => monitor.address === address);
  if (!current || result.code !== 0) return;
  const { monitor, change } = recordStatus(current, Number(result.stdout) || 0);
  setMonitors(monitors.map(other => (other.address === address ? monitor : other)));
  if (change) island.alert(text.siteChanged[change](address.replace(/^https?:\/\//, '')));
}

function setUpMonitors(island: Island, repeat: (task: () => Promise<void>, pause: number) => void): void {
  const field = getElement('monitor-field') as HTMLInputElement;
  field.placeholder = field.ariaLabel = text.addressHint;
  field.addEventListener('input', () => field.setCustomValidity(''));
  getElement('monitor-form').addEventListener('submit', event => {
    event.preventDefault();
    const address = parseAddress(field.value);
    field.setCustomValidity(address ? '' : text.addressRefused);
    getElement('monitor-note').textContent = address ? (monitors.length >= MOST_MONITORS ? text.listFull : '') : text.addressRefused;
    if (!address) return;
    const next = addMonitor(monitors, address);
    // With a full list the typed address stays in the field.
    if (next === monitors && monitors.length >= MOST_MONITORS) return;
    field.value = '';
    setMonitors(next);
    check(island, address).catch(island.report);
  });
  setMonitors(monitors);
  repeat(async () => {
    await Promise.all(monitors.map(monitor => check(island, monitor.address)));
  }, CHECK_PAUSE);
}

const TODOS_KEY = 'todos';
const NOTE_KEY = 'note';
let todos = readTodos(localStorage.getItem(TODOS_KEY));

function setTodos(next: Todo[]): void {
  todos = next;
  localStorage.setItem(TODOS_KEY, JSON.stringify(todos));
  const rows = todos.map(({ id, title, isDone }) => {
    const row = document.createElement('li');
    const tick = createElement('button', title);
    tick.className = 'tick';
    tick.title = title;
    tick.ariaPressed = String(isDone);
    tick.addEventListener('click', () => setTodos(toggleTodo(todos, id)));
    const forget = createElement('button', '×');
    forget.className = 'forget';
    forget.title = forget.ariaLabel = text.remove(title);
    forget.addEventListener('click', () => setTodos(removeTodo(todos, id)));
    row.append(tick, forget);
    return row;
  });
  getElement('todo-list').replaceChildren(...rows);
  getElement('todos-state').textContent = text.tasksLeft(todos.filter(todo => !todo.isDone).length);
}

function setUpTodos(): void {
  const field = getElement('todo-field') as HTMLInputElement;
  field.placeholder = field.ariaLabel = text.newTask;
  field.addEventListener('input', () => field.setCustomValidity(''));
  getElement('todo-form').addEventListener('submit', event => {
    event.preventDefault();
    const next = addTodo(todos, field.value, crypto.randomUUID());
    if (next === todos) {
      field.setCustomValidity(field.value.trim() ? text.listFull : '');
      return void field.reportValidity();
    }
    field.value = '';
    setTodos(next);
  });
  const note = getElement('note') as HTMLTextAreaElement;
  note.placeholder = note.ariaLabel = text.note;
  note.value = localStorage.getItem(NOTE_KEY) ?? '';
  note.addEventListener('input', () => localStorage.setItem(NOTE_KEY, note.value));
  setTodos(todos);
}

const GITHUB_PAUSE = 2 * 60_000;
const LARGEST_GITHUB_LIST = 6;

let lastItems: GitHubAnswer['items'] = [];

function showGitHub(island: Island, { state, items: answered }: GitHubAnswer): void {
  // One failed request keeps what was read before.
  const items = state === 'failed' ? lastItems : answered;
  lastItems = items;
  unreadOnGitHub = items.length;
  const rows = items.slice(0, LARGEST_GITHUB_LIST).map(({ title, repository, address }) => {
    const row = document.createElement('li');
    const button = createElement('button', '');
    button.title = title;
    button.append(createElement('span', title), createElement('small', repository));
    button.addEventListener('click', () => {
      shellExec(island.helper(), ['--open', address]).catch(island.report);
      island.close();
    });
    row.append(button);
    return row;
  });
  getElement('github-list').replaceChildren(...rows);
  getElement('github-note').textContent = text.github[state](items.length);
  getElement('github-state').textContent = state === 'ok' ? text.unreadCount(items.length) : state === 'missing' ? text.notSetUp : text.failed;
  showCounts();
}

async function readNotificationsFromGitHub(island: Island): Promise<void> {
  const result = await shellExec(island.helper(), ['--github']);
  showGitHub(island, readGitHub(result.stdout));
}

const FILES_KEY = 'files';
const DRAG_DISTANCE = 6;
let shelf = readShelf(localStorage.getItem(FILES_KEY));

function setShelf(island: Island, next: string[]): void {
  shelf = next;
  localStorage.setItem(FILES_KEY, JSON.stringify(shelf));
  const rows = shelf.map(path => {
    const row = document.createElement('li');
    const file = createElement('button', fileName(path));
    file.className = 'file';
    file.title = text.fileHint(path);
    const run = (action: string) => shellExec(island.helper(), [action, encodePath(path)]).then(result => {
      if (result.code !== 0) getElement('files-note').textContent = text.fileGone;
    }, island.report);
    let start: { x: number; y: number } | null = null;
    // Starting a drag ends the press on the island, which must not also count as a click.
    let isDraggedOut = false;
    file.addEventListener('pointerdown', event => {
      start = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;
      isDraggedOut = false;
    });
    file.addEventListener('pointermove', event => {
      if (!start || !(event.buttons & 1) || Math.hypot(event.clientX - start.x, event.clientY - start.y) < DRAG_DISTANCE) return;
      start = null;
      isDraggedOut = true;
      run('--drag');
    });
    file.addEventListener('click', () => {
      if (isDraggedOut) return;
      run('--copy');
      getElement('files-note').textContent = text.fileCopied;
    });
    const forget = createElement('button', '×');
    forget.className = 'forget';
    forget.title = forget.ariaLabel = text.remove(fileName(path));
    forget.addEventListener('click', () => setShelf(island, shelf.filter(other => other !== path)));
    row.append(file, forget);
    return row;
  });
  getElement('file-list').replaceChildren(...rows);
  getElement('files-note').textContent = shelf.length === 0 ? text.shelfEmpty : text.shelfHint;
  getElement('files-state').textContent = text.filesHeld(shelf.length);
}

async function setUpShelf(island: Island): Promise<void> {
  getElement('files-paste').textContent = text.addCopied;
  getElement('files-paste').addEventListener('click', () => {
    shellExec(island.helper(), ['--pasted']).then(result => {
      const found = readFiles(result.stdout);
      if (found.length > 0) setShelf(island, addFiles(shelf, found));
      else getElement('files-note').textContent = text.nothingCopied;
    }, island.report);
  });
  setShelf(island, shelf);
  await getCurrentWebview().onDragDropEvent(({ payload }) => {
    if (payload.type !== 'drop' || payload.paths.length === 0) return;
    setShelf(island, addFiles(shelf, payload.paths));
    island.open('files');
  });
}

// Panels that are opened from the More button and go back to it.
function setUpPage(island: Island, name: ExtraPanel, heading: string, opener = `open-${name}`): void {
  getElement(opener).addEventListener('click', () => island.open(name));
  getElement(`${name}-back`).addEventListener('click', () => (name === 'more' ? island.close() : island.open('more')));
  getElement(`${name}-back`).title = getElement(`${name}-back`).ariaLabel = text.back;
  getElement(`${name}-heading`).textContent = heading;
}

export function setUpExtras(island: Island, repeat: (task: () => Promise<void>, pause: number) => void): void {
  getElement('open-calendar').addEventListener('click', () => {
    showCalendar();
    island.open('calendar');
  });
  getElement('calendar-back').addEventListener('click', island.close);
  getElement('calendar-back').title = getElement('calendar-back').ariaLabel = text.back;
  showCalendar();
  setInterval(showCalendar, 60_000);
  repeat(() => readFeed(island), CALENDAR_PAUSE);

  setUpPage(island, 'more', text.more);
  getElement('open-more').title = getElement('open-more').ariaLabel = text.more;
  setUpPage(island, 'monitors', text.monitors);
  getElement('monitors-label').textContent = text.monitors;
  getElement('monitor-add').textContent = text.add;
  setUpMonitors(island, repeat);
  setUpPage(island, 'todos', text.todos);
  getElement('todos-label').textContent = text.todos;
  getElement('todo-add').textContent = text.add;
  setUpTodos();
  setUpPage(island, 'files', text.files);
  getElement('files-label').textContent = text.files;
  setUpShelf(island).catch(island.report);
  setUpPage(island, 'github', text.githubName);
  getElement('github-label').textContent = text.githubName;
  repeat(() => readNotificationsFromGitHub(island), GITHUB_PAUSE);
}
