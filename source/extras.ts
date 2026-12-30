// The panels reached from the More button.
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { shellExec } from 'zebar';
import { addMonitor, isDown, parseAddress, readMonitors, recordStatus, MOST_MONITORS, type Monitor } from './monitors.ts';
import { addFiles, encodePath, fileName, readFiles, readShelf } from './shelf.ts';
import { text } from './text.ts';

export type ExtraPanel = 'more' | 'monitors' | 'files';

export interface Island {
  helper: () => string;
  open: (panel: ExtraPanel) => void;
  close: () => void;
  report: (error: unknown) => void;
  alert: (message: string) => void;
}

const getElement = (id: string): HTMLElement => document.getElementById(id)!;

function createElement(tag: string, content: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = content;
  return element;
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

// The More button counts the sites that are down.
function showCounts(): void {
  const down = monitors.filter(isDown).length;
  getElement('more-count').textContent = down > 0 ? String(down) : '';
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
  setUpPage(island, 'more', text.more);
  getElement('open-more').title = getElement('open-more').ariaLabel = text.more;
  setUpPage(island, 'monitors', text.monitors);
  getElement('monitors-label').textContent = text.monitors;
  getElement('monitor-add').textContent = text.add;
  setUpMonitors(island, repeat);
  setUpPage(island, 'files', text.files);
  getElement('files-label').textContent = text.files;
  setUpShelf(island).catch(island.report);
}
