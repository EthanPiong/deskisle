import { cursorPosition } from '@tauri-apps/api/window';
import { createProviderGroup, currentWidget, shellExec, shellSpawn } from 'zebar';
import { findAlert, formatSong, hasVolumeChanged, parseContainers, type Container, type Volume } from './activities.ts';
import {
  formatRemaining,
  parseCountdown,
  pauseCountdown,
  remainingTime,
  resumeCountdown,
  startCountdown,
  type Countdown,
} from './countdown.ts';
import { updateIsland, type IslandState } from './island.ts';
import { getIslandArea, reshape, slideIn, slideOut, syncWindow } from './stage.ts';
import { text } from './text.ts';
import { buildTopbarView, formatClock, type SystemReadings } from './view.ts';

declare const DOCKER_PROGRAM: string;

type Panel = 'music' | 'countdown' | 'containers';
type Notice = 'volume' | 'alert' | 'song';
type Face = 'summary' | Panel | Notice;

const COUNTDOWN_MINUTES = [5, 15, 25, 45, 60];
const COUNTDOWN_KEY = 'countdown';
const LARGEST_CONTAINER_LIST = 6;
const NOTICE_TIME: Record<Notice, number> = { volume: 2000, alert: 4000, song: 3000 };

const providers = createProviderGroup({
  cpu: { type: 'cpu', refreshInterval: 2000 },
  memory: { type: 'memory', refreshInterval: 5000 },
  network: { type: 'network', refreshInterval: 2000 },
  battery: { type: 'battery', refreshInterval: 3000 },
  audio: { type: 'audio' },
  media: { type: 'media' },
});

function getElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element: ${id}`);
  return element;
}

const island = getElement('island');

function showText(id: string, value: string): void {
  const element = getElement(id);
  if (element.textContent !== value) element.textContent = value;
}

function describe(id: string, description: string): void {
  const element = getElement(id);
  element.title = description;
  element.ariaLabel = description;
}

let panel: Panel | null = null;
let notice: { kind: Notice; until: number } | null = null;
let face: Face = 'summary';
let hover: IslandState = { raised: false, changingSince: null };
let panelHover: IslandState = { raised: true, changingSince: null };
let isDesktopInView = false;
let isShown = false;

function openPanel(next: Panel): void {
  panel = next;
  panelHover = { raised: true, changingSince: null };
}

function showNotice(kind: Notice): void {
  if (notice?.kind === 'alert' && kind !== 'alert') return;
  notice = { kind, until: Date.now() + NOTICE_TIME[kind] };
}

function showAlert(kind: 'offline' | 'battery-low' | 'time-is-up', message: string): void {
  getElement('alert').dataset.kind = kind;
  showText('alert-message', message);
  showNotice('alert');
}

function reportError(error: unknown): void {
  console.error('[my-topbar]', error);
}

async function showFace(next: Face, isAnimated: boolean): Promise<void> {
  face = next;
  for (const element of island.querySelectorAll<HTMLElement>('.face')) element.toggleAttribute('data-active', element.id === next);
  const { offsetWidth, offsetHeight } = getElement(next);
  await reshape(island, { width: offsetWidth, height: offsetHeight }, isAnimated);
}

async function updateVisibility(): Promise<void> {
  const now = Date.now();
  if (notice && now > notice.until) notice = null;
  if (isDesktopInView) hover = { raised: false, changingSince: null };
  if (!isDesktopInView || panel) {
    const cursor = await cursorPosition();
    if (!isDesktopInView) hover = updateIsland(hover, cursor, getIslandArea(), now);
    if (panel && !notice) panelHover = updateIsland(panelHover, cursor, getIslandArea(), now);
    if (!panelHover.raised) panel = null;
  }

  const shouldShow = isDesktopInView || hover.raised || panel !== null || notice !== null;
  const wasShown = isShown;
  isShown = shouldShow;
  island.toggleAttribute('data-shown', shouldShow);
  if (shouldShow) {
    const next = notice?.kind ?? panel ?? 'summary';
    if (!wasShown) await showFace(next, false);
    else showFace(next, true).catch(reportError);
    if (!wasShown) slideIn(island).catch(reportError);
  } else if (wasShown) {
    slideOut(island)
      .then(isHidden => (isHidden && !isShown ? showFace('summary', false) : undefined))
      .catch(reportError);
  }
}

function showSystem(readings: SystemReadings): void {
  const view = buildTopbarView(readings, providers.errorMap.battery);
  showText('cpu', view.cpu);
  showText('memory', view.memory);

  const { connection, download, upload } = view.network;
  getElement('network').dataset.connection = connection;
  showText('download', download.replace('B/s', ''));
  showText('upload', upload.replace('B/s', ''));
  describe('network', connection === 'offline' ? text.offline : text.traffic(download, upload));

  const battery = getElement('battery');
  battery.hidden = view.battery === null;
  if (view.battery) {
    const { charge, level, status } = view.battery;
    battery.dataset.status = status;
    getElement('battery-level').style.width = `${level}%`;
    showText('battery-charge', charge);
    describe('battery', text.charge(charge, status === 'charging'));
  }
}

let previousReadings: SystemReadings = { cpu: null, memory: null, network: null, battery: null };
let previousVolume: Volume | null = null;
let previousSong: string | null = null;

function showVolume(volume: Volume | null): void {
  if (volume && hasVolumeChanged(previousVolume, volume)) {
    const level = volume.isMuted ? 0 : Math.round(volume.volume);
    getElement('volume').dataset.sound = level === 0 ? 'off' : 'on';
    getElement('volume-level').style.width = `${level}%`;
    showText('volume-number', String(level));
    showNotice('volume');
  }
  previousVolume = volume;
}

function showMusic(): void {
  const session = providers.outputMap.media?.currentSession ?? null;
  const song = formatSong(session);
  const button = getElement('open-music');
  button.hidden = song === null;
  button.toggleAttribute('data-playing', session?.isPlaying ?? false);
  getElement('music').toggleAttribute('data-playing', session?.isPlaying ?? false);
  if (song === null && panel === 'music') panel = null;
  if (session && song) {
    button.title = song;
    button.ariaLabel = song;
    showText('song-name', song);
    showText('music-title', session.title || song);
    showText('music-artist', session.artist ?? '');
    if (session.isPlaying && previousSong !== null && song !== previousSong && isShown && !panel) showNotice('song');
  }
  previousSong = song ?? '';
}

function showReadings(): void {
  const { cpu, memory, network, battery, audio } = providers.outputMap;
  const readings: SystemReadings = { cpu, memory, network, battery };
  showSystem(readings);
  const alert = findAlert(previousReadings, readings);
  if (alert === 'offline') showAlert(alert, text.networkLost);
  if (alert === 'battery-low') showAlert(alert, text.batteryLow(buildTopbarView(readings, null).battery?.charge ?? ''));
  previousReadings = readings;
  showVolume(audio?.defaultPlaybackDevice ?? null);
  showMusic();
}

let countdown: Countdown | null = parseCountdown(localStorage.getItem(COUNTDOWN_KEY));

function setCountdown(next: Countdown | null): void {
  countdown = next;
  if (next) localStorage.setItem(COUNTDOWN_KEY, JSON.stringify(next));
  else localStorage.removeItem(COUNTDOWN_KEY);
  showCountdown();
}

function showCountdown(): void {
  const now = Date.now();
  if (countdown && remainingTime(countdown, now) === 0) {
    if (panel === 'countdown') panel = null;
    showAlert('time-is-up', text.timeIsUp);
    return setCountdown(null);
  }
  const remaining = countdown ? formatRemaining(remainingTime(countdown, now)) : '';
  const isPaused = countdown?.endsAt === null;
  const state = !countdown ? 'none' : isPaused ? 'paused' : 'running';
  getElement('open-countdown').dataset.countdown = state;
  getElement('countdown').dataset.countdown = state;
  showText('countdown-short', remaining);
  showText('countdown-long', remaining);
  describe('countdown-toggle', isPaused ? text.resume : text.pause);
}

function showContainers(containers: Container[]): void {
  const running = containers.filter(container => container.state === 'running').length;
  getElement('open-containers').hidden = running === 0;
  if (running === 0 && panel === 'containers') panel = null;
  showText('container-count', String(running));
  describe('open-containers', text.containers(running));
  const rows = containers.slice(0, LARGEST_CONTAINER_LIST).map(({ name, state }) => {
    const row = document.createElement('li');
    row.dataset.state = state;
    const [nameElement, stateElement] = [document.createElement('span'), document.createElement('small')];
    nameElement.textContent = name;
    stateElement.textContent = text.containerStates[state] ?? text.containerStopped;
    row.append(nameElement, stateElement);
    return row;
  });
  getElement('container-list').replaceChildren(...rows);
  const hiddenCount = containers.length - rows.length;
  showText('container-more', hiddenCount > 0 ? text.moreContainers(hiddenCount) : '');
}

async function readContainers(): Promise<void> {
  const result = await shellExec(DOCKER_PROGRAM, ['ps', '--all', '--format', '{{.Names}}\t{{.State}}']);
  showContainers(result.code === 0 ? parseContainers(result.stdout) : []);
}

async function watchDesktop(): Promise<void> {
  const watcher = await shellSpawn(currentWidget().htmlPath.replace(/[^\\/]+$/, 'desktop-watch.exe'));
  watcher.onStdout(line => (isDesktopInView = line.trim() === 'desktop'));
  await new Promise<void>(resolve => watcher.onExit(() => resolve()));
  isDesktopInView = false;
  throw new Error('desktop-watch ended');
}

function repeat(task: () => Promise<void>, pause: number): void {
  task()
    .catch(reportError)
    .finally(() => setTimeout(repeat, pause, task, pause));
}

function onClick(id: string, action: () => void): void {
  getElement(id).addEventListener('click', action);
}

function setUpControls(): void {
  onClick('open-music', () => openPanel('music'));
  onClick('open-countdown', () => openPanel('countdown'));
  onClick('open-containers', () => openPanel('containers'));
  onClick('alert', () => (notice = null));
  onClick('music-previous', () => providers.outputMap.media?.previous());
  onClick('music-toggle', () => providers.outputMap.media?.togglePlayPause());
  onClick('music-next', () => providers.outputMap.media?.next());
  onClick('countdown-cancel', () => {
    setCountdown(null);
    panel = null;
  });
  onClick('countdown-toggle', () => {
    if (!countdown) return;
    const change = countdown.endsAt === null ? resumeCountdown : pauseCountdown;
    setCountdown(change(countdown, Date.now()));
  });
  const choices = COUNTDOWN_MINUTES.map(minutes => {
    const button = document.createElement('button');
    button.textContent = String(minutes);
    button.ariaLabel = text.minutesButton(minutes);
    button.addEventListener('click', () => {
      setCountdown(startCountdown(minutes, Date.now()));
      panel = null;
    });
    return button;
  });
  getElement('countdown-choices').replaceChildren(...choices);
  showText('countdown-unit', text.minutes);
  describe('system', text.systemLoad);
  describe('open-countdown', text.setCountdown);
  describe('countdown-cancel', text.cancel);
  describe('music-previous', text.previousSong);
  describe('music-toggle', text.playOrPause);
  describe('music-next', text.nextSong);
}

function showTime(): void {
  showText('clock', formatClock(new Date()));
  showCountdown();
}

setUpControls();
providers.onOutput(showReadings);
providers.onError(showReadings);
showReadings();
showTime();
setInterval(showTime, 250);
showFace('summary', false).catch(reportError);
repeat(syncWindow, 1000);
repeat(updateVisibility, 80);
repeat(watchDesktop, 5000);
if (DOCKER_PROGRAM) repeat(readContainers, 10_000);
