// The panels reached from the More button.
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { shellExec } from 'zebar';
import { addMonitor, editMonitor, isDown, parseAddress, readMonitors, recordStatus, worstFirst, type Monitor } from './monitors.ts';
import { addFiles, describeFiles, encodePath, fileName, newFiles, readShelf, removeFiles } from './shelf.ts';
import { text } from './text.ts';

export type ExtraPanel = 'more' | 'monitors' | 'files' | 'file-settings';

export interface Island {
  helper: () => string;
  open: (panel: ExtraPanel) => void;
  close: () => void;
  report: (error: unknown) => void;
  alert: (message: string) => void;
  collected: () => void;
  dismiss: () => void;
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
// The row being edited is made once and kept, so a check in the meantime does not wipe what was typed.
let editing: { address: string; row: HTMLLIElement } | null = null;

// The button counts the sites that are down.
function showCounts(): void {
  const down = monitors.filter(isDown).length;
  const up = monitors.filter(monitor => monitor.status !== null && monitor.failures === 0).length;
  getElement('monitors-count').textContent = down > 0 ? String(down) : '';
  getElement('open-monitors').toggleAttribute('data-problem', down > 0);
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

const cloneIcon = (name: string): Node => (getElement(`${name}-icon`) as HTMLTemplateElement).content.cloneNode(true);

function createBadge(monitor: Monitor): { state: string; badge: HTMLElement } {
  const { status } = monitor;
  const state = isDown(monitor) ? 'down' : status === null ? 'checking' : monitor.failures > 0 ? 'retrying' : 'up';
  const badge = document.createElement('b');
  badge.className = 'badge';
  badge.role = 'img';
  badge.title = badge.ariaLabel = state === 'down' ? text.down(status ?? 0) : text.siteState[state];
  badge.append(cloneIcon(`site-${state}`));
  return { state, badge };
}

function createRow(island: Island, monitor: Monitor): HTMLLIElement {
  if (editing?.address === monitor.address) return editing.row;
  const { address } = monitor;
  const { state, badge } = createBadge(monitor);
  const row = document.createElement('li');
  row.dataset.state = state;
  const name = createElement('span', shortAddress(address));
  name.title = address;
  const edit = createAction(text.edit(shortAddress(address)), cloneIcon('edit'), () => startEditing(island, monitor));
  const forget = createAction(text.remove(shortAddress(address)), document.createTextNode('×'), () => setMonitors(island, monitors.filter(other => other.address !== address)));
  forget.className = 'forget';
  row.append(badge, name, edit, forget);
  return row;
}

function showMonitors(island: Island): void {
  const rows = worstFirst(monitors).map(monitor => createRow(island, monitor));
  // Rebuilt only on a change, so a click, the focus or the scroll position is not lost to a routine check.
  const list = getElement('monitor-list');
  const shown = rows.map(row => row.outerHTML).join('');
  if (list.dataset.shown !== shown) {
    const focused = document.activeElement;
    list.replaceChildren(...rows);
    if (focused instanceof HTMLElement && list.contains(focused)) focused.focus();
  }
  list.dataset.shown = shown;
  showCounts();
}

function setMonitors(island: Island, next: Monitor[]): void {
  monitors = next;
  localStorage.setItem(MONITORS_KEY, JSON.stringify(monitors));
  showMonitors(island);
}

// Why an address was not taken, shown under the list.
function refuse(address: string | null): void {
  const reason = !address ? text.addressRefused : monitors.some(monitor => monitor.address === address) ? text.alreadyWatched : text.listFull;
  getElement('monitor-note').textContent = reason;
}

function stopEditing(island: Island): void {
  editing = null;
  getElement('monitor-note').textContent = '';
  showMonitors(island);
}

function saveEdit(island: Island, from: string, typed: string): void {
  const address = parseAddress(typed);
  if (address === from) return stopEditing(island);
  const next = address ? editMonitor(monitors, from, address) : monitors;
  if (!address || next === monitors) return refuse(address);
  monitors = next;
  stopEditing(island);
  setMonitors(island, monitors);
  check(island, [address]).catch(island.report);
}

function startEditing(island: Island, monitor: Monitor): void {
  const { address } = monitor;
  const { state, badge } = createBadge(monitor);
  const row = document.createElement('li');
  row.dataset.state = state;
  row.dataset.edited = 'true';
  const field = document.createElement('input');
  field.value = address;
  field.maxLength = 200;
  field.spellcheck = false;
  field.ariaLabel = text.edit(shortAddress(address));
  field.addEventListener('keydown', event => {
    if (event.key === 'Enter') saveEdit(island, address, field.value);
    if (event.key === 'Escape') stopEditing(island);
  });
  row.append(badge, field, createAction(text.save, cloneIcon('save'), () => saveEdit(island, address, field.value)), createAction(text.cancel, document.createTextNode('×'), () => stopEditing(island)));
  editing = { address, row };
  getElement('monitor-note').textContent = '';
  showMonitors(island);
  field.focus();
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
  setMonitors(island, next);
  if (changes.length > 0) island.alert(changes.join(' · '));
}

function setUpMonitors(island: Island, repeat: (task: () => Promise<void>, pause: number) => void): void {
  const field = getElement('monitor-field') as HTMLInputElement;
  field.placeholder = field.ariaLabel = text.addressHint;
  field.addEventListener('input', () => field.setCustomValidity(''));
  getElement('monitor-form').addEventListener('submit', event => {
    event.preventDefault();
    const address = parseAddress(field.value);
    const next = address ? addMonitor(monitors, address) : monitors;
    // A refused address stays in the field, with the reason under it.
    if (!address || next === monitors) return refuse(address);
    field.value = '';
    getElement('monitor-note').textContent = '';
    setMonitors(island, next);
    check(island, [address]).catch(island.report);
  });
  setMonitors(island, monitors);
  repeat(() => check(island, monitors.map(monitor => monitor.address)), CHECK_PAUSE);
}

const FILES_KEY = 'files';
const COLLECT_KEY = 'shelf-collect';
const CLEAR_KEY = 'shelf-clear';
const DRAG_DISTANCE = 6;
const HOLD_TIME = 400;
let shelf = readShelf(localStorage.getItem(FILES_KEY));
let beforeCollecting = shelf;

const isOn = (key: string): boolean => localStorage.getItem(key) !== 'off';

// Files are dragged out by the helper. It reports whether they were dropped somewhere.
async function dragOut(island: Island, paths: string[]): Promise<void> {
  const { code } = await shellExec(island.helper(), ['--drag', ...paths.map(encodePath)]);
  if (code === 2) getElement('files-note').textContent = text.fileGone;
  if (code === 0 && isOn(CLEAR_KEY)) setShelf(island, removeFiles(shelf, paths));
}

// Pressing and moving, or holding still for a moment when asked, starts a drag. The press must then not also count as a click.
function onDragStart(element: HTMLElement, holdTime: number | null, start: () => void): void {
  let pressed: { x: number; y: number } | null = null;
  let timer = 0;
  let isDragged = false;
  const release = () => {
    pressed = null;
    clearTimeout(timer);
    delete element.dataset.holding;
  };
  const begin = () => {
    release();
    isDragged = true;
    start();
  };
  element.addEventListener('pointerdown', event => {
    isDragged = false;
    if (event.button !== 0) return;
    pressed = { x: event.clientX, y: event.clientY };
    if (holdTime !== null) timer = window.setTimeout(begin, holdTime);
  });
  element.addEventListener('pointermove', event => {
    if (pressed && event.buttons & 1 && Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) >= DRAG_DISTANCE) begin();
  });
  element.addEventListener('pointerup', release);
  element.addEventListener('pointerleave', release);
  element.addEventListener('click', event => {
    if (isDragged) event.stopImmediatePropagation();
  }, true);
}

function setShelf(island: Island, next: string[]): void {
  shelf = next;
  localStorage.setItem(FILES_KEY, JSON.stringify(shelf));
  const rows = shelf.map(path => {
    const row = document.createElement('li');
    const file = createElement('button', fileName(path));
    file.className = 'file';
    file.title = text.fileHint(path);
    onDragStart(file, null, () => dragOut(island, [path]).catch(island.report));
    file.addEventListener('click', () => {
      shellExec(island.helper(), ['--copy', encodePath(path)]).then(({ code }) => {
        getElement('files-note').textContent = code === 0 ? text.fileCopied : text.fileGone;
      }, island.report);
    });
    const forget = createElement('button', '×');
    forget.className = 'forget';
    forget.title = forget.ariaLabel = text.remove(fileName(path));
    forget.addEventListener('click', () => setShelf(island, shelf.filter(other => other !== path)));
    row.append(file, forget);
    return row;
  });
  getElement('file-list').replaceChildren(...rows);
  getElement('files-note').textContent = shelf.length === 0 ? '' : text.shelfHint;
  getElement('shelf-empty').hidden = shelf.length > 0;
  (getElement('files-empty') as HTMLButtonElement).disabled = shelf.length === 0;
  getElement('files-count').textContent = shelf.length > 0 ? String(shelf.length) : '';
}

// Called with what was just copied in Explorer.
export let collect: (copied: string[], folders: string[]) => void = () => {};

async function setUpShelf(island: Island): Promise<void> {
  collect = (copied, folders) => {
    const added = newFiles(shelf, copied);
    if (!isOn(COLLECT_KEY) || added.length === 0) return;
    beforeCollecting = shelf;
    setShelf(island, addFiles(shelf, added));
    const { name, others, group, badge } = describeFiles(added, folders);
    getElement('collected').dataset.group = group;
    getElement('collected-name').textContent = name;
    getElement('collected-others').textContent = others > 0 ? text.andMore(others) : '';
    getElement('collected-badge').textContent = badge;
    getElement('collected-kind').textContent = others > 0 && group === 'other' ? text.mixedFiles : text.fileKinds[group];
    getElement('collected-total').textContent = String(shelf.length);
    getElement('collected-unit').textContent = text.onShelf;
    island.collected();
  };
  getElement('collected-undo').textContent = text.undo;
  getElement('collected-undo').addEventListener('click', () => {
    setShelf(island, beforeCollecting);
    island.dismiss();
  });
  for (const [id, key, label] of [['shelf-collect', COLLECT_KEY, 'collect-label'], ['shelf-clear', CLEAR_KEY, 'clear-label']] as const) {
    const toggle = getElement(id);
    toggle.ariaChecked = String(isOn(key));
    getElement(label).textContent = toggle.ariaLabel = text.shelfOptions[key];
    toggle.addEventListener('click', () => {
      localStorage.setItem(key, isOn(key) ? 'off' : 'on');
      toggle.ariaChecked = String(isOn(key));
    });
  }
  const empty = getElement('files-empty');
  empty.title = empty.ariaLabel = text.clearAll;
  empty.addEventListener('click', () => setShelf(island, []));
  getElement('shelf-empty').textContent = text.shelfEmpty;
  const settings = getElement('shelf-settings');
  settings.title = settings.ariaLabel = text.shelfSettings;
  settings.addEventListener('click', () => island.open('file-settings'));
  const back = getElement('file-settings-back');
  back.title = back.ariaLabel = text.back;
  back.addEventListener('click', () => island.open('files'));
  getElement('file-settings-heading').textContent = text.shelfSettings;
  const button = getElement('open-files');
  onDragStart(button, HOLD_TIME, () => {
    if (shelf.length === 0) return;
    button.dataset.holding = 'true';
    getElement('files-count').textContent = text.filesCount(shelf.length);
    dragOut(island, shelf)
      .finally(() => {
        delete button.dataset.holding;
        getElement('files-count').textContent = shelf.length > 0 ? String(shelf.length) : '';
      })
      .catch(island.report);
  });
  setShelf(island, shelf);
  await getCurrentWebview().onDragDropEvent(({ payload }) => {
    if (payload.type !== 'drop' || payload.paths.length === 0) return;
    setShelf(island, addFiles(shelf, payload.paths));
    island.open('files');
  });
}

function setUpPage(island: Island, name: ExtraPanel, heading: string): void {
  getElement(`open-${name}`).addEventListener('click', () => island.open(name));
  getElement(`${name}-back`).addEventListener('click', island.close);
  getElement(`${name}-back`).title = getElement(`${name}-back`).ariaLabel = text.back;
  getElement(`${name}-heading`).textContent = heading;
}

export function setUpExtras(island: Island, repeat: (task: () => Promise<void>, pause: number) => void): void {
  setUpPage(island, 'more', text.more);
  getElement('open-more').title = getElement('open-more').ariaLabel = text.more;
  for (const id of ['open-monitors', 'open-files']) getElement(id).title = getElement(id).ariaLabel = id === 'open-files' ? text.files : text.monitors;
  setUpPage(island, 'monitors', text.monitors);
  getElement('monitor-add').textContent = text.add;
  setUpMonitors(island, repeat);
  setUpShelf(island).catch(island.report);
  setUpPage(island, 'files', text.files);
}
