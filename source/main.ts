import { invoke } from '@tauri-apps/api/core';
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi';
import { currentMonitor, cursorPosition } from '@tauri-apps/api/window';
import { createProviderGroup, currentWidget } from 'zebar';
import { updateIsland, type IslandArea, type IslandState } from './island.ts';
import { buildTopbarView, formatClock } from './view.ts';

const SCREEN_GAP = 6;
const widget = currentWidget();

const providers = createProviderGroup({
  cpu: { type: 'cpu', refreshInterval: 2000 },
  memory: { type: 'memory', refreshInterval: 5000 },
  network: { type: 'network', refreshInterval: 2000 },
  battery: { type: 'battery', refreshInterval: 10000 },
});

function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: ${id}`);
  return element;
}

const island = getElement('island');
const network = getElement('network');
const battery = getElement('battery');

function showText(id: string, text: string): void {
  const element = getElement(id);
  if (element.textContent !== text) element.textContent = text;
}

function describe(element: HTMLElement, description: string): void {
  element.title = description;
  element.ariaLabel = description;
}

function showReadings(): void {
  const view = buildTopbarView(providers.outputMap, providers.errorMap.battery);
  showText('cpu', view.cpu);
  showText('memory', view.memory);

  const { connection, download, upload } = view.network;
  network.dataset.connection = connection;
  showText('download', download.replace('B/s', ''));
  showText('upload', upload.replace('B/s', ''));
  describe(network, connection === 'offline' ? '离线' : `下载 ${download}，上传 ${upload}`);

  battery.hidden = view.battery === null;
  if (view.battery) {
    const { charge, level, status } = view.battery;
    battery.dataset.status = status;
    getElement('battery-level').style.width = `${level}%`;
    showText('battery-charge', charge);
    describe(battery, `电量 ${charge}%${status === 'charging' ? '，正在充电' : ''}`);
  }
}

function showClock(): void {
  showText('clock', formatClock(new Date()));
}

let area: IslandArea | null = null;
let islandState: IslandState = { raised: false, changingSince: null };

async function placeIsland(): Promise<void> {
  const monitor = await currentMonitor();
  if (!monitor) return;
  const { width, height } = island.getBoundingClientRect();
  const size = new PhysicalSize(Math.ceil(width * monitor.scaleFactor), Math.ceil(height * monitor.scaleFactor));
  const left = Math.round(monitor.position.x + (monitor.size.width - size.width) / 2);
  const top = monitor.position.y + Math.round(SCREEN_GAP * monitor.scaleFactor);
  const placed = { left, right: left + size.width, bottom: top + size.height, screenTop: monitor.position.y };
  if (JSON.stringify(placed) === JSON.stringify(area)) return;
  await widget.tauriWindow.setSize(size);
  await widget.tauriWindow.setPosition(new PhysicalPosition(left, top));
  area = placed;
}

// Windows keeps the island at the bottom until that setting is cleared, so the order matters. Each change also makes
// the island show up in the taskbar and Alt+Tab again, which the last call undoes.
async function setIslandRaised(raised: boolean): Promise<void> {
  if (raised) {
    await widget.tauriWindow.setAlwaysOnBottom(false);
    await widget.tauriWindow.setAlwaysOnTop(true);
  } else {
    await widget.tauriWindow.setAlwaysOnTop(false);
    await widget.tauriWindow.setAlwaysOnBottom(true);
  }
  await invoke('set_skip_taskbar', { skip: true });
}

async function followCursor(): Promise<void> {
  if (!area) return;
  const next = updateIsland(islandState, await cursorPosition(), area, Date.now());
  const hasMoved = next.raised !== islandState.raised;
  islandState = next;
  if (!hasMoved) return;
  await setIslandRaised(next.raised);
  island.toggleAttribute('data-raised', next.raised);
}

function repeat(task: () => Promise<void>, pause: number): void {
  task()
    .catch(error => console.error('[my-topbar]', error))
    .finally(() => setTimeout(repeat, pause, task, pause));
}

providers.onOutput(showReadings);
providers.onError(showReadings);
showReadings();
showClock();
setInterval(showClock, 1000);
repeat(placeIsland, 1000);
repeat(followCursor, 100);
