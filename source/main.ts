import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi';
import { cursorPosition, primaryMonitor } from '@tauri-apps/api/window';
import { createProviderGroup, currentWidget, shellSpawn } from 'zebar';
import { updateIsland, type IslandArea, type IslandState } from './island.ts';
import { SPRING_EASING } from './motion.ts';
import { buildTopbarView, formatClock } from './view.ts';

const SWING_ROOM = 8;
const HIDDEN_OFFSET = -44;
const widget = currentWidget();

const providers = createProviderGroup({
  cpu: { type: 'cpu', refreshInterval: 2000 },
  memory: { type: 'memory', refreshInterval: 5000 },
  network: { type: 'network', refreshInterval: 2000 },
  battery: { type: 'battery', refreshInterval: 3000 },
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
    describe(battery, `电量 ${charge}%${status === 'charging' ? '，已接通电源' : ''}`);
  }
}

function showClock(): void {
  showText('clock', formatClock(new Date()));
}

let area: IslandArea | null = null;
let hover: IslandState = { raised: false, changingSince: null };
let isDesktopInView = false;
let isShown = false;

async function moveWindow(target: IslandArea, isOnScreen: boolean): Promise<void> {
  const height = target.bottom - target.screenTop;
  const top = isOnScreen ? target.screenTop : target.screenTop - 2 * height;
  await widget.tauriWindow.setPosition(new PhysicalPosition(target.left, top));
}

async function placeIsland(): Promise<void> {
  const monitor = await primaryMonitor();
  if (!monitor) return;
  const { scaleFactor, position } = monitor;
  const width = Math.ceil(island.offsetWidth * scaleFactor);
  const height = Math.ceil((island.offsetTop + island.offsetHeight + SWING_ROOM) * scaleFactor);
  const left = Math.round(position.x + (monitor.size.width - width) / 2);
  const placed = { left, right: left + width, bottom: position.y + height, screenTop: position.y };
  if (JSON.stringify(placed) === JSON.stringify(area)) return;
  await widget.tauriWindow.setSize(new PhysicalSize(width, height));
  await moveWindow(placed, isShown);
  area = placed;
}

function slideIsland(show: boolean): Promise<Animation> {
  const from = getComputedStyle(island).transform;
  const to = show ? 'translateY(0)' : `translateY(${HIDDEN_OFFSET}px)`;
  const timing = show ? { duration: 680, easing: SPRING_EASING } : { duration: 260, easing: 'cubic-bezier(0.5, 0, 0.75, 0.3)' };
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : timing.duration;
  const slide = island.animate({ transform: [from, to] }, { ...timing, duration });
  island.style.transform = to;
  return slide.finished;
}

async function updateVisibility(): Promise<void> {
  if (!area) return;
  hover = isDesktopInView ? { raised: false, changingSince: null } : updateIsland(hover, await cursorPosition(), area, Date.now());
  const shouldShow = isDesktopInView || hover.raised;
  if (shouldShow === isShown) return;
  isShown = shouldShow;
  if (shouldShow) await moveWindow(area, true);
  slideIsland(shouldShow).then(() => {
    if (area && !shouldShow && !isShown) return moveWindow(area, false);
  }).catch(reportError);
}

async function watchDesktop(): Promise<void> {
  const watcher = await shellSpawn(widget.htmlPath.replace(/[^\\/]+$/, 'desktop-watch.exe'));
  watcher.onStdout(line => (isDesktopInView = line.trim() === 'desktop'));
  await new Promise<void>(resolve => watcher.onExit(() => resolve()));
  isDesktopInView = false;
  throw new Error('desktop-watch ended');
}

function reportError(error: unknown): void {
  console.error('[my-topbar]', error);
}

function repeat(task: () => Promise<void>, pause: number): void {
  task()
    .catch(reportError)
    .finally(() => setTimeout(repeat, pause, task, pause));
}

providers.onOutput(showReadings);
providers.onError(showReadings);
showReadings();
showClock();
setInterval(showClock, 1000);
repeat(placeIsland, 1000);
repeat(updateVisibility, 80);
repeat(watchDesktop, 5000);
