// The panels reached from the More button.
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { shellExec } from 'zebar';
import { addMonitor, editMonitor, isDown, parseAddress, readMonitors, recordStatus, worstFirst, type Monitor } from './monitors.ts';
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

const shortAddress = (address: string): string => address.replace(/^https?:\/\//, '');
// The address being changed in the field, if any.
let edited: string | null = null;

// The More button counts the sites that are down.
function showCounts(): void {
  const down = monitors.filter(isDown).length;
  const up = monitors.filter(monitor => monitor.status !== null && monitor.failures === 0).length;
  getElement('more-count').textContent = down > 0 ? String(down) : '';
  getElement('open-more').toggleAttribute('data-problem', down > 0);
  getElement('monitors-state').textContent = down > 0 ? text.sitesDown(down) : text.sitesWatched(monitors.length);
  getElement('monitor-summary').textContent = monitors.length > 0 ? text.siteSummary(down, up) : '';
}

function createAction(label: string, content: Node, run: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = button.ariaLabel = label;
  button.append(content);
  button.addEventListener('click', run);
  return button;
}

function createRow(monitor: Monitor): HTMLLIElement {
  const { address, status } = monitor;
  const state = isDown(monitor) ? 'down' : status === null ? 'checking' : monitor.failures > 0 ? 'retrying' : 'up';
  const row = document.createElement('li');
  row.dataset.state = state;
  row.toggleAttribute('data-edited', address === edited);
  const name = createElement('span', shortAddress(address));
  name.title = address;
  const badge = document.createElement('b');
  badge.className = 'badge';
  badge.role = 'img';
  badge.title = badge.ariaLabel = state === 'down' ? text.down(status ?? 0) : text.siteState[state];
  badge.append((getElement(`site-${state}-icon`) as HTMLTemplateElement).content.cloneNode(true));
  const icon = (getElement('edit-icon') as HTMLTemplateElement).content.cloneNode(true);
  const edit = createAction(text.edit(shortAddress(address)), icon, () => startEditing(address));
  const forget = createAction(text.remove(shortAddress(address)), document.createTextNode('×'), () => {
    if (edited === address) stopEditing();
    setMonitors(monitors.filter(other => other.address !== address));
  });
  forget.className = 'forget';
  row.append(badge, name, edit, forget);
  return row;
}

function showMonitors(): void {
  const rows = worstFirst(monitors).map(createRow);
  // Rebuilt only on a change, so a click, the focus or the scroll position is not lost to a routine check.
  const list = getElement('monitor-list');
  const shown = rows.map(row => row.outerHTML).join('');
  if (list.dataset.shown !== shown) list.replaceChildren(...rows);
  list.dataset.shown = shown;
  showCounts();
}

function setMonitors(next: Monitor[]): void {
  monitors = next;
  localStorage.setItem(MONITORS_KEY, JSON.stringify(monitors));
  showMonitors();
}

function startEditing(address: string): void {
  edited = address;
  const field = getElement('monitor-field') as HTMLInputElement;
  field.value = address;
  field.setCustomValidity('');
  getElement('monitor-add').textContent = text.save;
  getElement('monitor-note').textContent = text.editHint;
  field.focus();
  showMonitors();
}

function stopEditing(): void {
  edited = null;
  (getElement('monitor-field') as HTMLInputElement).value = '';
  getElement('monitor-add').textContent = text.add;
  getElement('monitor-note').textContent = '';
  showMonitors();
}

// One helper process asks every address at the same time.
async function check(island: Island, addresses: string[]): Promise<void> {
  if (addresses.length === 0) return;
  const result = await shellExec(island.helper(), ['--check', ...addresses]);
  if (result.code !== 0) return;
  const statuses = result.stdout.trim().split(' ').map(Number);
  const changes: string[] = [];
  const next = monitors.map(current => {
    const index = addresses.indexOf(current.address);
    if (index < 0) return current;
    const { monitor, change } = recordStatus(current, statuses[index] || 0);
    if (change) changes.push(text.siteChanged[change](shortAddress(current.address)));
    return monitor;
  });
  setMonitors(next);
  if (changes.length > 0) island.alert(changes.join(' · '));
}

function setUpMonitors(island: Island, repeat: (task: () => Promise<void>, pause: number) => void): void {
  const field = getElement('monitor-field') as HTMLInputElement;
  field.placeholder = field.ariaLabel = text.addressHint;
  field.addEventListener('input', () => field.setCustomValidity(''));
  field.addEventListener('keydown', event => {
    if (event.key === 'Escape') stopEditing();
  });
  getElement('monitor-form').addEventListener('submit', event => {
    event.preventDefault();
    const address = parseAddress(field.value);
    const next = !address ? monitors : edited ? editMonitor(monitors, edited, address) : addMonitor(monitors, address);
    // A refused address stays in the field, with the reason under it.
    if (!address || (next === monitors && address !== edited)) {
      const reason = !address ? text.addressRefused : monitors.some(monitor => monitor.address === address) ? text.alreadyWatched : text.listFull;
      getElement('monitor-note').textContent = reason;
      return;
    }
    const isChanged = next !== monitors;
    monitors = next;
    stopEditing();
    setMonitors(monitors);
    if (isChanged) check(island, [address]).catch(island.report);
  });
  setMonitors(monitors);
  repeat(() => check(island, monitors.map(monitor => monitor.address)), CHECK_PAUSE);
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
