import { cursorPosition } from '@tauri-apps/api/window';
import { createProviderGroup, currentWidget, shellExec, shellSpawn } from 'zebar';
import { findAlert, formatSong, groupContainers, newProblems, parseContainers, type Container, type ContainerGroup } from './activities.ts';
import {
  adjustMinutes,
  formatRemaining,
  parseCountdown,
  pauseCountdown,
  remainingTime,
  resumeCountdown,
  startCountdown,
  type Countdown,
} from './countdown.ts';
import { filterPorts, groupPorts, readPorts, type Port, type PortEntry } from './ports.ts';
import {
  maskEmail,
  aliasArguments,
  moveTo,
  orderAccounts,
  parseAccounts,
  priorityTiers,
  quotaLevel,
  readCheck,
  readFlag,
  recovered,
  planTier,
  cardTools,
  readHiddenTools,
  TOOLS,
  type Account,
  type Quota,
} from './accounts.ts';
import { applyEvent, countWaiting, keepAlive, markSeen, readAlive, readSession, readStored, sortSessions, type Session, type SessionEvent } from './sessions.ts';
import { readCopied } from './shelf.ts';
import { canAllow, readRequests, type ApprovalRequest } from './approvals.ts';
import { readUsage, startedUsing, type Usage } from './privacy.ts';
import { collect, setUpExtras, type ExtraPanel } from './extras.ts';
import { LOW_PERCENT, newLowBatteries, readBatteries, type DeviceBattery } from './batteries.ts';
import { updateIsland, type IslandState } from './island.ts';
import {
  decideSite,
  parseSites,
  readNotification,
  recordSite,
  removeSite,
  type Permission,
  type Site,
  type SiteNotification,
} from './sites.ts';
import { getIslandArea, reshape, slideIn, slideOut, syncWindow } from './stage.ts';
import { setUpPins, showMore, showSettings } from './menu.ts';
import { RESHAPE_EASING } from './motion.ts';
import { text } from './text.ts';
import { buildTopbarView, formatClock, type SystemReadings } from './view.ts';

declare const DOCKER_PROGRAM: string;
declare const CSWAP_PROGRAM: string;

type Panel = 'music' | 'countdown' | 'containers' | 'ports' | 'accounts' | 'account-settings' | 'account-name' | 'inbox' | 'sites' | 'sessions' | 'permit' | 'settings' | ExtraPanel;
type Notice = 'alert' | 'song' | 'message' | 'ask' | 'session' | 'collected' | 'watching' | 'permit';
type Face = 'summary' | Panel | Notice;

const COUNTDOWN_MINUTES = [5, 15, 25, 45];
// A mouse notch is about 100 and a touchpad sends many small steps.
const SCROLL_PER_MINUTE = 50;
const COUNTDOWN_KEY = 'countdown';
const LARGEST_CONTAINER_LIST = 6;
const SITES_KEY = 'sites';
const AUTO_SWITCH_KEY = 'autoSwitch';
const ACCOUNT_ORDER_KEY = 'accountOrder';
const SESSION_ALERTS_KEY = 'sessionAlerts';
const SESSIONS_KEY = 'sessions';
const LARGEST_SESSION_LIST = 8;
const HIDDEN_TOOLS_KEY = 'hiddenAccountTools';
const DRAG_DISTANCE = 6;
const KEEP_GOING_SETTING = 'claude.disableAccountDialog';
const LARGEST_INBOX = 5;
const LARGEST_DEVICE_LIST = 3;
const CONFIRM_TIME = 4000;
const THRESHOLD_SETTING = 'autoswitch.threshold';
const THRESHOLDS = [80, 90, 95];
const NOTICE_TIME: Record<Notice, number> = { alert: 4000, song: 3000, message: 4000, ask: 8000, session: 10_000, collected: 4000, watching: 10_000, permit: 30_000 };
const NOTICE_RANK: Record<Notice, number> = { song: 0, message: 1, collected: 1, ask: 2, session: 2, alert: 3, watching: 4, permit: 5 };

const providers = createProviderGroup({
  cpu: { type: 'cpu', refreshInterval: 2000 },
  memory: { type: 'memory', refreshInterval: 5000 },
  network: { type: 'network', refreshInterval: 2000 },
  battery: { type: 'battery', refreshInterval: 3000 },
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

function showNotice(kind: Notice): boolean {
  if (notice && NOTICE_RANK[notice.kind] > NOTICE_RANK[kind]) return false;
  notice = { kind, until: Date.now() + NOTICE_TIME[kind] };
  return true;
}

function showAlert(kind: 'offline' | 'battery-low' | 'time-is-up' | 'account' | 'container' | 'device' | 'monitor', message: string): void {
  getElement('alert').dataset.kind = kind;
  showText('alert-message', message);
  showNotice('alert');
}

function reportError(error: unknown): void {
  console.error('[deskisle]', error);
}

async function showFace(next: Face, isAnimated: boolean): Promise<void> {
  island.dataset.from = face;
  face = next;
  for (const element of island.querySelectorAll<HTMLElement>('.face')) element.toggleAttribute('data-active', element.id === next);
  const element = getElement(next);
  const { offsetWidth, offsetHeight } = element;
  // The camera and microphone notice starts as its icon alone and then opens out.
  const isIntro = next === 'watching' && Date.now() < introUntil;
  if (next === 'watching') {
    element.style.setProperty('--face-width', `${offsetWidth}px`);
    element.toggleAttribute('data-intro', isIntro);
  }
  await reshape(island, { width: isIntro ? offsetHeight : offsetWidth, height: offsetHeight }, isAnimated);
}

async function updateVisibility(): Promise<void> {
  const now = Date.now();
  if (isDesktopInView) hover = { raised: false, changingSince: null };
  // A notice with buttons stays while the mouse is on it.
  const isAnswerable = notice?.kind === 'ask' || notice?.kind === 'session' || notice?.kind === 'watching' || notice?.kind === 'permit';
  if (!isDesktopInView || panel || isAnswerable) {
    const cursor = await cursorPosition();
    const area = getIslandArea();
    const isPointedAt = cursor.x >= area.left && cursor.x <= area.right && cursor.y >= area.screenTop && cursor.y <= area.bottom;
    if (notice && isAnswerable && isPointedAt) notice.until = Math.max(notice.until, now + NOTICE_TIME.song);
    if (!isDesktopInView) hover = updateIsland(hover, cursor, area, now);
    if (panel && !notice) panelHover = updateIsland(panelHover, cursor, area, now);
    // Typing keeps the list open even when the mouse has moved away.
    const isSearching = (panel === 'ports' || panel === 'account-name' || panel === 'monitors') && document.hasFocus() && document.activeElement instanceof HTMLInputElement;
    if (!panelHover.raised && !isSearching) panel = null;
  }
  if (notice && now > notice.until) notice = null;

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
let previousSong: string | null = null;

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
  const { cpu, memory, network, battery } = providers.outputMap;
  const readings: SystemReadings = { cpu, memory, network, battery };
  showSystem(readings);
  const alert = findAlert(previousReadings, readings);
  if (alert === 'offline') showAlert(alert, text.networkLost);
  if (alert === 'battery-low') showAlert(alert, text.batteryLow(buildTopbarView(readings, null).battery?.charge ?? ''));
  previousReadings = readings;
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

let containers: Container[] = [];
let selectedProject: string | null = null;

function selectProject(project: string | null): void {
  selectedProject = project;
  showContainerList();
}

function createContainerRow({ name, state, problem }: Container): HTMLLIElement {
  const row = document.createElement('li');
  row.dataset.state = state;
  row.append(createElement('span', name), createElement('small', problem ? text.containerProblems[problem] : (text.containerStates[state] ?? text.containerStopped)));
  if (problem) row.dataset.problem = problem;
  return row;
}

function createProjectRow({ project, running, problems, containers: members }: ContainerGroup): HTMLLIElement {
  const row = document.createElement('li');
  row.className = 'project';
  const button = createElement('button', '');
  button.type = 'button';
  button.append(createElement('span', project || text.ungrouped), createElement('small', problems > 0 ? text.projectProblems(problems) : text.projectRunning(running, members.length)));
  if (problems > 0) row.dataset.problem = 'true';
  button.addEventListener('click', () => selectProject(project));
  row.append(button);
  return row;
}

function showContainerList(): void {
  const groups = groupContainers(containers);
  const selected = groups.find(group => group.project === selectedProject);
  if (!selected) selectedProject = null;
  showText('containers-heading', selected ? selected.project || text.ungrouped : text.docker);
  const entries = selected ? selected.containers : groups;
  const rows = selected
    ? selected.containers.slice(0, LARGEST_CONTAINER_LIST).map(createContainerRow)
    : groups.slice(0, LARGEST_CONTAINER_LIST).map(createProjectRow);
  getElement('container-list').replaceChildren(...rows);
  const hiddenCount = entries.length - rows.length;
  showText('container-more', hiddenCount > 0 ? text.moreContainers(hiddenCount) : '');
}

let ports: Port[] = [];
let isSystemShown = false;

function createPortRow({ port, name, isOnNetwork }: PortEntry): HTMLLIElement {
  const row = document.createElement('li');
  const program = createElement('span', name);
  program.title = name;
  row.append(createElement('b', String(port)), program);
  if (isOnNetwork) {
    const tag = createElement('small', text.onNetwork);
    tag.title = text.onNetworkHint;
    row.append(tag);
  }
  return row;
}

function getSearch(): HTMLInputElement {
  return getElement('port-search') as HTMLInputElement;
}

function showPorts(): void {
  const { own, system } = groupPorts(ports, containers);
  getElement('open-ports').hidden = own.length === 0;
  if (own.length === 0 && panel === 'ports') panel = null;
  showText('port-count', String(own.length));
  describe('open-ports', text.openPorts(own.length));
  const query = getSearch().value.trim();
  const listed = query ? filterPorts([...own, ...system], query) : isSystemShown ? [...own, ...system] : own;
  getElement('port-list').replaceChildren(...listed.map(createPortRow));
  showText('port-none', listed.length === 0 ? text.noMatches : '');
  const toggle = getElement('system-ports');
  toggle.hidden = system.length === 0 || query !== '';
  toggle.ariaExpanded = String(isSystemShown);
  showText('system-ports', text.systemPorts(system.length));
}

let seenProblems = new Map<string, number>();

function announceProblems(): void {
  const { found, seen } = newProblems(seenProblems, containers, Date.now());
  seenProblems = seen;
  const [first] = found;
  if (!first?.problem) return;
  const where = first.project ? `${first.project} / ${first.name}` : first.name;
  showAlert('container', text.containerAlert(where, text.containerProblems[first.problem], found.length - 1));
}

function showContainers(next: Container[]): void {
  const isChanged = JSON.stringify(next) !== JSON.stringify(containers);
  containers = next;
  const running = containers.filter(container => container.state === 'running').length;
  const troubled = containers.filter(container => container.problem).length;
  // With something broken the button stays, even when nothing runs.
  const isIdle = running === 0 && troubled === 0;
  getElement('open-containers').hidden = isIdle;
  getElement('open-containers').toggleAttribute('data-problem', troubled > 0);
  if (isIdle && panel === 'containers') panel = null;
  showText('container-count', String(running));
  describe('open-containers', troubled > 0 ? text.projectProblems(troubled) : text.containers(running));
  announceProblems();
  if (isChanged) {
    showContainerList();
    showPorts();
  }
}

async function readContainers(): Promise<void> {
  const result = await shellExec(DOCKER_PROGRAM, ['ps', '--all', '--format', '{{.Names}}\t{{.State}}\t{{.Label "com.docker.compose.project"}}\t{{.Ports}}\t{{.Status}}']);
  showContainers(result.code === 0 ? parseContainers(result.stdout) : []);
}

let sites: Site[] = parseSites(localStorage.getItem(SITES_KEY));
let inbox: SiteNotification[] = [];
let unread = 0;
let isQuiet = false;

function createElement<Tag extends keyof HTMLElementTagNameMap>(tag: Tag, content: string): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  element.textContent = content;
  return element;
}

function setSites(next: Site[]): void {
  sites = next;
  localStorage.setItem(SITES_KEY, JSON.stringify(sites));
  const rows = sites.map(({ host, permission }) => {
    const row = document.createElement('li');
    const name = createElement('span', host);
    name.title = host;
    const toggle = createElement('button', '');
    const isAllowed = permission === 'allowed';
    toggle.className = 'switch';
    toggle.role = 'switch';
    toggle.ariaChecked = String(isAllowed);
    toggle.ariaLabel = text.allowSite(host);
    toggle.addEventListener('click', () => decide(host, isAllowed ? 'blocked' : 'allowed'));
    const forget = createElement('button', '×');
    forget.className = 'forget';
    forget.title = text.forgetSite(host);
    forget.ariaLabel = text.forgetSite(host);
    forget.addEventListener('click', () => {
      setSites(removeSite(sites, host));
      dropMessages(host);
    });
    row.append(name, toggle, forget);
    return row;
  });
  getElement('site-list').replaceChildren(...rows);
  showText('sites-heading', sites.length > 0 ? text.sitePermissions : text.noSites);
}

function decide(host: string, permission: Permission): void {
  setSites(decideSite(sites, host, permission));
  if (permission === 'blocked') dropMessages(host);
}

function dropMessages(host: string): void {
  const kept = inbox.filter(message => message.host !== host);
  setInbox(kept, Math.min(unread, kept.length));
}

function setInbox(messages: SiteNotification[], unreadCount: number): void {
  inbox = messages;
  unread = unreadCount;
  getElement('open-inbox').hidden = unread === 0;
  showText('unread-count', unread > 99 ? '99+' : String(unread));
  describe('open-inbox', text.unread(unread));
  if (inbox.length === 0 && panel === 'inbox') panel = null;
  const rows = inbox.map(({ host, title }) => {
    const row = document.createElement('li');
    row.append(createElement('span', title), createElement('small', host));
    return row;
  });
  getElement('inbox-list').replaceChildren(...rows);
}

function openInbox(): void {
  notice = null;
  openPanel('inbox');
  setInbox(inbox, 0);
}

function receive(notification: SiteNotification): void {
  const { host, title } = notification;
  setSites(recordSite(sites, host, Date.now()));
  const permission = sites[0]?.permission;
  const mayInterrupt = !isQuiet && !panel;
  if (permission === 'new' && mayInterrupt && notice?.kind !== 'ask' && showNotice('ask')) {
    showText('ask-host', host);
    decide(host, 'asked');
  }
  if (permission !== 'allowed') return;
  setInbox([notification, ...inbox].slice(0, LARGEST_INBOX), unread + 1);
  if (mayInterrupt && showNotice('message')) {
    showText('message-host', host);
    showText('message-title', title);
  }
}

function answerAsk(permission: Permission): void {
  decide(getElement('ask-host').textContent, permission);
  notice = null;
}

let areSessionAlertsOn = localStorage.getItem(SESSION_ALERTS_KEY) !== 'off';

function toggleSessionAlerts(): void {
  areSessionAlertsOn = !areSessionAlertsOn;
  localStorage.setItem(SESSION_ALERTS_KEY, areSessionAlertsOn ? 'on' : 'off');
  getElement('session-alerts').ariaChecked = String(areSessionAlertsOn);
}

let sessions = readStored(localStorage.getItem(SESSIONS_KEY));
let noticeSession: string | null = null;
let sessionTarget: { window: number; tab: string; pid: number } | null = null;

function setSessions(next: Session[]): void {
  sessions = next;
  // The tab title often sums up the conversation, so it is not written to disk.
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.map(session => ({ ...session, tab: '' }))));
  showSessions();
}

function ageOf(at: number): string {
  const minutes = Math.floor((Date.now() - at) / 60_000);
  if (minutes < 1) return text.now;
  return minutes < 60 ? text.minutesAgo(minutes) : text.hoursAgo(Math.floor(minutes / 60));
}

function createSessionRow({ id, folder, state, at, seen, window, tab, pid }: Session): HTMLLIElement {
  const button = createElement('button', '');
  button.type = 'button';
  const label = createElement('em', text.sessionStates[state]);
  button.append(createElement('span', folder), createElement('small', ageOf(at)), label);
  button.addEventListener('click', () => {
    setSessions(markSeen(sessions, id));
    panel = null;
    if (window) openWindow({ window, tab, pid }).catch(reportError);
  });
  const row = document.createElement('li');
  row.dataset.state = state;
  row.toggleAttribute('data-seen', seen);
  row.append(button);
  return row;
}

function showSessions(): void {
  const waiting = countWaiting(sessions);
  showClaudeButton();
  for (const tab of document.querySelectorAll<HTMLElement>('[data-tab="sessions"]')) {
    const badge = createElement('em', String(waiting));
    badge.hidden = waiting === 0;
    tab.ariaLabel = waiting > 0 ? text.sessionsWaiting(waiting) : text.sessionsTab;
    tab.replaceChildren(text.sessionsTab, badge);
  }
  showText('session-none', sessions.length === 0 ? text.noSessions : '');
  getElement('session-list').replaceChildren(...sortSessions(sessions).slice(0, LARGEST_SESSION_LIST).map(createSessionRow));
}

// Sessions waiting for you take the number; otherwise it says how many accounts there are.
function showClaudeButton(): void {
  const waiting = countWaiting(sessions);
  const button = getElement('open-accounts');
  button.hidden = !CSWAP_PROGRAM && sessions.length === 0;
  button.toggleAttribute('data-waiting', waiting > 0);
  showText('account-count', waiting > 0 ? String(waiting) : accounts.length > 0 ? String(accounts.length) : '');
  describe('open-accounts', waiting > 0 ? text.sessionsWaiting(waiting) : text.accountCount(accounts.length));
}

function openClaude(tab: 'accounts' | 'sessions'): void {
  if (tab === 'sessions' || !CSWAP_PROGRAM) {
    showSessions();
    return openPanel('sessions');
  }
  openPanel('accounts');
  if (!isSwitching) refreshAccounts().catch(reportError);
}

function announce(event: SessionEvent): void {
  setSessions(applyEvent(sessions, event, Date.now()));
  const { kind, folder, target, id, pid = 0 } = event;
  if (kind === 'working' || kind === 'ended' || !areSessionAlertsOn || !showNotice('session')) return;
  noticeSession = id ?? null;
  sessionTarget = target ? { ...target, pid } : null;
  showText('session-message', text.session[kind](folder));
  getElement('session-open').hidden = !sessionTarget;
}

async function openWindow({ window, tab, pid }: { window: number; tab: string; pid: number }): Promise<void> {
  // An empty title still needs its place in the command.
  await shellExec(getHelper(), ['--focus', String(window), tab || 'IA==', String(pid)]);
}

async function openSession(): Promise<void> {
  if (!sessionTarget) return;
  notice = null;
  if (noticeSession) setSessions(markSeen(sessions, noticeSession));
  await openWindow(sessionTarget);
}

let warnedDevices = new Set<string>();

function showDevices(devices: DeviceBattery[]): void {
  const chips = devices.slice(0, LARGEST_DEVICE_LIST).map(({ name, percent, kind }) => {
    const chip = createElement('span', '');
    chip.className = 'device';
    chip.role = 'img';
    chip.title = text.deviceCharge(name, percent);
    chip.ariaLabel = chip.title;
    chip.toggleAttribute('data-low', percent < LOW_PERCENT);
    chip.append((getElement(`${kind}-icon`) as HTMLTemplateElement).content.cloneNode(true));
    chip.style.setProperty('--charge', `${percent}%`);
    return chip;
  });
  getElement('devices').replaceChildren(...chips);
  const { found, warned } = newLowBatteries(warnedDevices, devices);
  warnedDevices = warned;
  if (found.length > 0) showAlert('device', found.map(low => text.deviceLow(low.name, low.percent)).join(' · '));
}

const APPROVALS_KEY = 'approvals';
// Long enough that a click already on its way to something else cannot approve a command.
const ARMING_TIME = 800;
let areApprovalsOn = localStorage.getItem(APPROVALS_KEY) === 'on';
let requests: ApprovalRequest[] = [];
let armedAt = 0;

async function syncApprovals(): Promise<void> {
  getElement('approve-here').ariaChecked = String(areApprovalsOn);
  await shellExec(getHelper(), ['--approvals', areApprovalsOn ? 'on' : 'off']);
}

function showRequest(): void {
  const [request] = requests;
  if (!request) return;
  showText('permit-title', text.permit(request.folder));
  showText('permit-tool', request.tool);
  showText('permit-cwd', request.cwd);
  showText('permit-detail', request.detail);
  showText('permit-more', text.permitWaiting(requests.length));
  const isAllowable = canAllow(request);
  getElement('permit-allow').hidden = !isAllowable;
  showText('permit-hint', isAllowable ? '' : text.permitHidden);
}

function setRequests(next: ApprovalRequest[]): void {
  const isNewFront = next[0] !== undefined && next[0].id !== requests[0]?.id;
  requests = areApprovalsOn ? next : [];
  getElement('open-accounts').toggleAttribute('data-asking', requests.length > 0);
  if (requests.length === 0) {
    if (notice?.kind === 'permit') notice = null;
    if (panel === 'permit') panel = null;
    return;
  }
  showRequest();
  if (!isNewFront) return;
  armedAt = Date.now() + ARMING_TIME;
  showNotice('permit');
}

async function decideRequest(decision: 'allow' | 'deny'): Promise<void> {
  const [request] = requests;
  if (!request || Date.now() < armedAt || (decision === 'allow' && !canAllow(request))) return;
  setRequests(requests.slice(1));
  await shellExec(getHelper(), ['--decide', request.id, decision]);
}

let lastUsage: Usage = { microphone: [], camera: [] };
let announced: Usage = lastUsage;
const INTRO_TIME = 1100;
let introUntil = 0;

// A microphone or camera that comes on is announced in full colour, as it is easy to miss otherwise.
function announceUsage(usage: Usage): void {
  const started = startedUsing(lastUsage, usage);
  lastUsage = usage;
  const isNew = started.microphone.length > 0 || started.camera.length > 0;
  if (isNew) announced = usage;
  const devices = (['camera', 'microphone'] as const).filter(device => announced[device].length > 0);
  if (devices.length === 0) return;
  // One that goes off again at once must not be missed, so the notice stays and says it is over.
  const isOver = devices.every(device => usage[device].length === 0);
  getElement('watching').dataset.device = devices[0];
  getElement('watching').toggleAttribute('data-over', isOver);
  showText('watching-title', text.watching(devices, isOver));
  showText('watching-programs', [...new Set(devices.flatMap(device => announced[device]))].join(', '));
  // A second device joining a notice that is already open does not fold it up again.
  const isOpening = isNew && notice?.kind !== 'watching';
  if (isNew && showNotice('watching') && isOpening) introUntil = Date.now() + INTRO_TIME;
}

function showUsage(usage: Usage): void {
  announceUsage(usage);
  for (const [device, programs] of Object.entries(usage) as [keyof Usage, string[]][]) {
    const mark = getElement(`${device}-use`);
    mark.hidden = programs.length === 0;
    if (programs.length > 0) describe(mark.id, text.inUse[device](programs.join(', ')));
  }
  getElement('privacy').hidden = usage.microphone.length === 0 && usage.camera.length === 0;
}

function readWatcher(output: string): void {
  if (output === 'desktop' || output === 'app') isDesktopInView = output === 'desktop';
  else if (output === 'quiet' || output === 'loud') isQuiet = output === 'quiet';
  else {
    const listening = readPorts(output);
    if (listening) {
      ports = listening;
      showPorts();
      return;
    }
    const copied = readCopied(output);
    if (copied) return collect(copied.files, copied.folders);
    const devices = readBatteries(output);
    if (devices) return showDevices(devices);
    const waiting = readRequests(output);
    if (waiting) return setRequests(waiting);
    const usage = readUsage(output);
    if (usage) return showUsage(usage);
    const alive = readAlive(output);
    if (alive) {
      const kept = keepAlive(sessions, alive);
      // Programs come and go all the time; rebuilding the rows each time could swallow a click.
      if (kept.length < sessions.length) setSessions(kept);
      return;
    }
    const session = readSession(output);
    if (session) return announce(session);
    const notification = readNotification(output);
    if (notification) receive(notification);
  }
}

let accounts: Account[] = [];
let isSwitching = false;

let isAutoSwitch = localStorage.getItem(AUTO_SWITCH_KEY) === 'on';
let lastCheck = '';

function readOrder(): unknown {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNT_ORDER_KEY) ?? '[]');
  } catch (error) {
    reportError(error);
    return [];
  }
}

async function savePriorities(): Promise<void> {
  for (const [number, tier] of priorityTiers(accounts.map(account => account.number))) {
    const result = await shellExec(CSWAP_PROGRAM, ['priority', String(number), String(tier)]);
    if (result.code !== 0) throw new Error(`cswap priority: exit ${result.code}`);
  }
}

let isDragging = false;

async function placeAccount(number: number, index: number): Promise<void> {
  const current = accounts.map(account => account.number);
  const order = moveTo(current, number, index);
  if (order.join() === current.join()) return;
  localStorage.setItem(ACCOUNT_ORDER_KEY, JSON.stringify(order));
  accounts = orderAccounts(accounts, order);
  showAccounts();
  await savePriorities();
}

// Pointer events, because the window takes over the browser's own drag and drop.
function makeDraggable(row: HTMLLIElement, card: HTMLButtonElement, number: number): void {
  let startY = 0;
  let isMoved = false;
  let target = 0;
  // Where everything stood when the drag began, as the rows move while it goes on.
  let rest = { from: 0, others: [] as HTMLElement[], middles: [] as number[], step: 0, up: 0, down: 0 };
  const measure = () => {
    const list = getElement('account-list');
    const rows = [...list.children] as HTMLElement[];
    const others = rows.filter(other => other !== row);
    const box = row.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    rest = {
      from: rows.indexOf(row),
      others,
      middles: others.map(other => other.getBoundingClientRect().top + other.getBoundingClientRect().height / 2),
      step: box.height + parseFloat(getComputedStyle(list).rowGap),
      up: bounds.top - box.top,
      down: bounds.bottom - box.bottom,
    };
  };
  const settle = () => {
    for (const other of [row, ...rest.others]) other.style.transform = '';
    row.removeAttribute('data-dragged');
    isDragging = false;
  };
  card.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    startY = event.clientY;
    isMoved = false;
    card.setPointerCapture(event.pointerId);
    measure();
  });
  card.addEventListener('pointermove', event => {
    if (!card.hasPointerCapture(event.pointerId)) return;
    if (!isMoved && Math.abs(event.clientY - startY) < DRAG_DISTANCE) return;
    isMoved = isDragging = true;
    row.dataset.dragged = '';
    const offset = Math.min(Math.max(event.clientY - startY, rest.up), rest.down);
    row.style.transform = `translateY(${offset}px)`;
    target = rest.middles.filter(middle => event.clientY > middle).length;
    rest.others.forEach((other, index) => {
      // A card between the old and the new place steps aside.
      const shift = index < rest.from && index >= target ? rest.step : index >= rest.from && index < target ? -rest.step : 0;
      other.style.transform = `translateY(${shift}px)`;
    });
  });
  card.addEventListener('pointerup', () => {
    if (!isMoved) return;
    settle();
    placeAccount(number, target).catch(reportError);
  });
  card.addEventListener('pointercancel', settle);
  card.addEventListener('click', event => {
    if (isMoved) event.stopImmediatePropagation();
    isMoved = false;
  });
  card.addEventListener('keydown', event => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const index = accounts.findIndex(account => account.number === number);
    placeAccount(number, index + (event.key === 'ArrowUp' ? -1 : 1)).catch(reportError);
  });
}

async function checkAutoSwitch(): Promise<void> {
  if (!isAutoSwitch || isSwitching) return;
  isSwitching = true;
  try {
    const result = await shellExec(CSWAP_PROGRAM, ['auto', '--once', '--strategy', 'priority-consume-first', '--json']);
    const check = readCheck(result.code);
    const isNews = check !== lastCheck;
    lastCheck = check;
    if (check === 'switched') {
      await readAccounts();
      const active = accounts.find(account => account.isActive);
      if (active) showAlert('account', text.switchedTo(nameOf(active)));
    }
    if (check === 'blocked' && isNews) showAlert('account', text.allAccountsFull);
    if (check === 'failed' && isNews) showAlert('account', text.autoFailed);
  } finally {
    isSwitching = false;
    showAccounts();
  }
}

async function toggleAutoSwitch(): Promise<void> {
  isAutoSwitch = !isAutoSwitch;
  lastCheck = '';
  localStorage.setItem(AUTO_SWITCH_KEY, isAutoSwitch ? 'on' : 'off');
  showAccounts();
  if (!isAutoSwitch) return;
  if (accounts.length === 0) await readAccounts();
  await savePriorities();
  await checkAutoSwitch();
}

async function readKeepGoing(): Promise<void> {
  const result = await shellExec(CSWAP_PROGRAM, ['config', 'get', KEEP_GOING_SETTING]);
  getElement('keep-going').ariaChecked = String(result.code === 0 && readFlag(result.stdout));
}

async function toggleKeepGoing(): Promise<void> {
  const next = getElement('keep-going').ariaChecked !== 'true';
  const result = await shellExec(CSWAP_PROGRAM, ['config', 'set', KEEP_GOING_SETTING, String(next)]);
  if (result.code !== 0) showAlert('account', text.keepGoingFailed);
  await readKeepGoing();
}

async function readThreshold(): Promise<void> {
  const result = await shellExec(CSWAP_PROGRAM, ['config', 'get', THRESHOLD_SETTING]);
  const percent = result.code === 0 ? Number.parseFloat(result.stdout) : null;
  for (const button of getElement('threshold-choices').children) button.ariaPressed = String(Number(button.getAttribute('value')) === percent);
}

async function setThreshold(percent: number): Promise<void> {
  const result = await shellExec(CSWAP_PROGRAM, ['config', 'set', THRESHOLD_SETTING, String(percent)]);
  if (result.code !== 0) showAlert('account', text.accountChangeFailed);
  await readThreshold();
}

let editedAccount: number | null = null;
let hiddenTools = readHiddenTools(localStorage.getItem(HIDDEN_TOOLS_KEY));

function getNameField(): HTMLInputElement {
  return getElement('name-field') as HTMLInputElement;
}

async function editName({ number, email, alias }: Account): Promise<void> {
  editedAccount = number;
  showText('name-email', `${maskEmail(email)} #${number}`);
  getNameField().value = alias;
  getNameField().setCustomValidity('');
  openPanel('account-name');
}

async function saveName(): Promise<void> {
  if (editedAccount === null) return;
  const command = aliasArguments(editedAccount, getNameField().value);
  getNameField().setCustomValidity(command ? '' : text.nameRefused);
  if (!command) return;
  const result = await shellExec(CSWAP_PROGRAM, command);
  // Taking away a name that was never set is not a failure worth a notice.
  if (result.code !== 0 && command[2] !== '--unset') showAlert('account', text.accountChangeFailed);
  await readAccounts();
  openPanel('accounts');
}

function createQuota(label: string, { percent, resetsIn }: Quota): HTMLDivElement {
  const row = createElement('div', '');
  row.className = 'quota';
  row.dataset.level = quotaLevel(percent);
  const bar = createElement('div', '');
  bar.className = 'bar';
  bar.role = 'progressbar';
  bar.ariaValueNow = String(percent);
  bar.ariaLabel = text.quotaUsed(label, percent);
  const fill = createElement('i', '');
  fill.style.width = `${Math.min(Math.max(percent, 0), 100)}%`;
  bar.append(fill);
  const reset = createElement('span', '');
  reset.className = 'reset';
  if (resetsIn) {
    reset.title = text.resetsIn(resetsIn);
    reset.append((getElement('reset-icon') as HTMLTemplateElement).content.cloneNode(true), resetsIn);
  }
  row.append(createElement('small', label), bar, createElement('b', `${percent}%`), reset);
  return row;
}

function nameOf({ alias, email }: Account): string {
  return alias || maskEmail(email);
}

function createRunsOut(runsOutAt: string): HTMLElement {
  const when = new Date(runsOutAt).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  const line = createElement('small', text.runsOut(when));
  line.className = 'runs-out';
  return line;
}

async function toggleRotation(number: number, isDisabled: boolean): Promise<void> {
  const result = await shellExec(CSWAP_PROGRAM, [isDisabled ? 'enable' : 'disable', String(number)]);
  if (result.code !== 0) showAlert('account', text.accountChangeFailed);
  await readAccounts();
}

function createTool(templateId: string, label: string, action: () => Promise<void>): HTMLButtonElement {
  const button = createElement('button', '');
  button.type = 'button';
  button.className = 'back tool';
  button.title = label;
  button.ariaLabel = label;
  button.append((getElement(templateId) as HTMLTemplateElement).content.cloneNode(true));
  button.addEventListener('click', () => action().catch(reportError));
  return button;
}

function getHelper(): string {
  return currentWidget().htmlPath.replace(/[^\\/]+$/, 'desktop-watch.exe');
}

// Whoever is signed in to the account can then drive this PC from a phone, so one stray click must not start it.
function createRemoteTool(number: number): HTMLButtonElement {
  let armedUntil = 0;
  const button = createTool('remote-icon', text.remoteControl(number), async () => {
    if (Date.now() > armedUntil) {
      armedUntil = Date.now() + CONFIRM_TIME;
      button.toggleAttribute('data-armed', true);
      showText('account-status', text.confirmRemote(number));
      setTimeout(() => {
        button.removeAttribute('data-armed');
        showText('account-status', '');
      }, CONFIRM_TIME);
      return;
    }
    armedUntil = 0;
    const result = await shellExec(getHelper(), ['--remote', String(number)]);
    showText('account-status', result.code === 0 ? '' : text.remoteFailed);
  });
  return button;
}

function createAccountRow(account: Account): HTMLLIElement {
  const { number, email, alias, isActive, isDisabled = false, plan = '', fiveHour, sevenDay } = account;
  const button = createElement('button', '');
  button.type = 'button';
  button.className = 'card';
  button.disabled = isSwitching;
  button.ariaCurrent = String(isActive);
  button.toggleAttribute('data-paused', isDisabled);
  const head = createElement('div', '');
  head.className = 'account';
  if (plan) {
    const badge = createElement('strong', plan);
    badge.className = 'plan';
    badge.dataset.tier = planTier(plan);
    head.append(badge);
  }
  if (alias) {
    const chip = createElement('span', alias);
    chip.className = 'name';
    chip.title = alias;
    head.append(chip);
  }
  const identity = createElement('div', '');
  identity.className = 'identity';
  identity.append(createElement('span', maskEmail(email)), createElement('small', isDisabled ? `#${number} · ${text.paused}` : `#${number}`));
  const row = document.createElement('li');
  makeDraggable(row, button, number);
  button.title = text.dragHint;
  if (isActive) {
    const badge = createElement('em', text.activeAccount);
    identity.append(badge);
  } else button.addEventListener('click', () => switchAccount(number).catch(reportError));
  const quotas = [
    fiveHour && createQuota(text.fiveHours, fiveHour),
    sevenDay && createQuota(text.sevenDays, sevenDay),
  ].filter(quota => quota !== null);
  if (sevenDay?.runsOutAt) quotas.push(createRunsOut(sevenDay.runsOutAt) as HTMLDivElement);
  button.append(head, identity, ...(quotas.length > 0 ? quotas : [createElement('small', text.noUsage)]));
  const tools = createElement('div', '');
  tools.className = 'tools';
  const shown = cardTools(hiddenTools, isDisabled);
  tools.append(createTool('edit-icon', text.editAccount(number), () => editName(account)));
  if (shown.includes('remote')) tools.append(createRemoteTool(number));
  if (shown.includes('pause')) {
    const label = isDisabled ? text.resumeRotation(number) : text.pauseRotation(number);
    tools.append(createTool(isDisabled ? 'play-icon' : 'pause-icon', label, () => toggleRotation(number, isDisabled)));
  }
  row.append(button, tools);
  return row;
}

function showAccounts(): void {
  // Rebuilding the rows would drop the one being dragged.
  if (isDragging) return;
  showClaudeButton();
  getElement('account-list').replaceChildren(...accounts.map(createAccountRow));
  getElement('auto-switch').ariaChecked = String(isAutoSwitch);
}

async function readAccounts(): Promise<void> {
  const result = await shellExec(CSWAP_PROGRAM, ['list', '--json']);
  const found = parseAccounts(result.stdout);
  if (!found) throw new Error(`cswap list: exit ${result.code}`);
  for (const back of recovered(accounts, found)) showAlert('account', text.recovered(nameOf(back)));
  accounts = orderAccounts(found, readOrder());
  showAccounts();
}

async function refreshAccounts(): Promise<void> {
  // A line that comes and goes would change the target height while the panel is still opening.
  showText('account-status', accounts.length > 0 ? '' : text.loadingAccounts);
  try {
    await readAccounts();
    showText('account-status', '');
  } catch (error) {
    showText('account-status', text.accountsFailed);
    throw error;
  }
}

async function switchAccount(number: number): Promise<void> {
  if (isSwitching) return;
  isSwitching = true;
  showAccounts();
  showText('account-status', text.switchingAccount);
  try {
    await shellExec(CSWAP_PROGRAM, ['switch', String(number), '--json']);
    // The list, not the exit code, says which account is now in use.
    await readAccounts();
    showText('account-status', accounts.find(account => account.number === number)?.isActive ? '' : text.switchFailed);
  } catch (error) {
    showText('account-status', text.switchFailed);
    throw error;
  } finally {
    isSwitching = false;
    showAccounts();
  }
}

async function watchDesktop(): Promise<void> {
  const watcher = await shellSpawn(getHelper());
  watcher.onStdout(line => readWatcher(line.trim()));
  watcher.onStderr(line => reportError(line.trim()));
  await new Promise<void>(resolve => watcher.onExit(() => resolve()));
  isDesktopInView = false;
  throw new Error('desktop-watch ended');
}

async function watchAccounts(): Promise<void> {
  await checkAutoSwitch();
  if (!isSwitching) await readAccounts();
}

function repeat(task: () => Promise<void>, pause: number): void {
  task()
    .catch(reportError)
    .finally(() => setTimeout(repeat, pause, task, pause));
}

function onClick(id: string, action: () => void): void {
  getElement(id).addEventListener('click', action);
}

function createCustomChoice(createChoice: (minutes: () => number) => HTMLButtonElement): HTMLButtonElement {
  let customMinutes = 60;
  let scrolled = 0;
  const button = createChoice(() => customMinutes);
  button.className = 'custom';
  const change = (deltaY: number) => {
    customMinutes = adjustMinutes(customMinutes, deltaY);
    button.textContent = String(customMinutes);
    button.title = text.customButton(customMinutes);
    button.ariaLabel = button.title;
  };
  button.addEventListener('wheel', event => {
    event.preventDefault();
    scrolled += event.deltaY;
    if (Math.abs(scrolled) < SCROLL_PER_MINUTE) return;
    change(scrolled);
    scrolled = 0;
  });
  button.addEventListener('keydown', event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    change(event.key === 'ArrowUp' ? -1 : 1);
  });
  change(0);
  return button;
}

let isFromMore = false;

function closePanel(): void {
  panel = isFromMore ? 'more' : null;
  isFromMore = false;
}

function setUpControls(): void {
  onClick('open-music', () => openPanel('music'));
  onClick('open-countdown', () => openPanel('countdown'));
  onClick('open-containers', () => {
    selectProject(null);
    openPanel('containers');
  });
  for (const id of ['music', 'countdown', 'inbox', 'sites', 'ports', 'accounts', 'sessions', 'settings']) onClick(`${id}-back`, closePanel);
  setUpPins();
  // A panel opened from More goes back to it. A button on the bar itself does not.
  getElement('summary').addEventListener('click', () => (isFromMore = false), true);
  onClick('open-more', () => showMore(feature => {
    getElement(`open-${feature}`).click();
    isFromMore = true;
  }));
  onClick('open-sites', () => openPanel('sites'));
  describe('open-sites', text.sitePermissions);
  describe('settings-back', text.back);
  showText('settings-heading', text.settings);
  onClick('open-ports', () => {
    isSystemShown = false;
    getSearch().value = '';
    showPorts();
    openPanel('ports');
  });
  onClick('system-ports', () => {
    isSystemShown = !isSystemShown;
    showPorts();
  });
  getSearch().addEventListener('input', showPorts);
  getSearch().addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing) return;
    event.preventDefault();
    if (getSearch().value === '') panel = null;
    getSearch().value = '';
    showPorts();
  });
  onClick('open-accounts', () => (requests.length > 0 ? openPanel('permit') : openClaude(countWaiting(sessions) > 0 ? 'sessions' : 'accounts')));
  onClick('open-account-settings', () => {
    openPanel('account-settings');
    readThreshold().catch(reportError);
    readKeepGoing().catch(reportError);
  });
  onClick('account-settings-back', () => openPanel('accounts'));
  onClick('account-name-back', () => openPanel('accounts'));
  for (const tool of TOOLS) {
    onClick(`show-${tool}`, () => {
      hiddenTools = hiddenTools.includes(tool) ? hiddenTools.filter(other => other !== tool) : [...hiddenTools, tool];
      localStorage.setItem(HIDDEN_TOOLS_KEY, JSON.stringify(hiddenTools));
      getElement(`show-${tool}`).ariaChecked = String(!hiddenTools.includes(tool));
      showAccounts();
    });
  }
  onClick('name-save', () => saveName().catch(reportError));
  getNameField().addEventListener('input', () => getNameField().setCustomValidity(''));
  getNameField().addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) saveName().catch(reportError);
  });
  for (const tab of document.querySelectorAll<HTMLElement>('[data-tab]')) {
    const name = tab.dataset.tab === 'sessions' ? 'sessions' : 'accounts';
    tab.ariaSelected = String(tab.closest('.face')?.id === name);
    if (name === 'accounts') tab.textContent = text.accountsTab;
    tab.addEventListener('click', () => openClaude(name));
  }
  onClick('permit-allow', () => decideRequest('allow').catch(reportError));
  onClick('permit-deny', () => decideRequest('deny').catch(reportError));
  onClick('permit-back', () => {
    panel = null;
    notice = null;
  });
  onClick('approve-here', () => {
    areApprovalsOn = !areApprovalsOn;
    localStorage.setItem(APPROVALS_KEY, areApprovalsOn ? 'on' : 'off');
    if (!areApprovalsOn) setRequests([]);
    syncApprovals().catch(reportError);
  });
  showText('approve-label', text.approveHere);
  showText('approve-hint', text.approveHereHint);
  describe('approve-here', text.approveHere);
  describe('permit-back', text.back);
  showText('permit-allow', text.allow);
  showText('permit-deny', text.deny);
  onClick('session-open', () => openSession().catch(reportError));
  onClick('session-message', () => (notice = null));
  onClick('watching-close', () => (notice = null));
  getElement('watching').style.setProperty('--opening', RESHAPE_EASING);
  describe('watching-close', text.close);
  onClick('session-alerts', toggleSessionAlerts);
  onClick('keep-going', () => toggleKeepGoing().catch(reportError));
  onClick('auto-switch', () => toggleAutoSwitch().catch(reportError));
  onClick('containers-back', () => {
    if (selectedProject === null) closePanel();
    else selectProject(null);
  });
  onClick('alert', () => (notice = null));
  onClick('open-inbox', openInbox);
  onClick('message', openInbox);
  onClick('ask-allow', () => answerAsk('allowed'));
  onClick('ask-block', () => answerAsk('blocked'));
  document.addEventListener('contextmenu', event => {
    event.preventDefault();
    notice = null;
    isFromMore = false;
    showSettings();
    openPanel('settings');
  });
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
  const createChoice = (minutes: () => number) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => {
      setCountdown(startCountdown(minutes(), Date.now()));
      panel = null;
    });
    return button;
  };
  const choices = COUNTDOWN_MINUTES.map(minutes => {
    const button = createChoice(() => minutes);
    button.textContent = String(minutes);
    button.ariaLabel = text.minutesButton(minutes);
    return button;
  });
  getElement('countdown-choices').replaceChildren(...choices, createCustomChoice(createChoice));
  for (const id of ['music', 'countdown', 'inbox', 'sites', 'containers', 'ports', 'accounts', 'sessions']) describe(`${id}-back`, text.back);
  showText('inbox-heading', text.notifications);
  showText('ports-heading', text.ports);
  showText('accounts-heading', text.claudeCode);
  describe('open-account-settings', text.accountSettings);
  describe('account-settings-back', text.back);
  showText('account-settings-heading', text.accountSettings);
  showText('threshold-label', text.threshold);
  describe('account-name-back', text.back);
  showText('account-name-heading', text.editAccountTitle);
  showText('name-save', text.save);
  for (const tool of TOOLS) {
    showText(`show-${tool}-label`, text.toolButtons[tool]);
    describe(`show-${tool}`, text.toolButtons[tool]);
    getElement(`show-${tool}`).ariaChecked = String(!hiddenTools.includes(tool));
  }
  describe('name-field', text.accountName);
  getElement('threshold-choices').replaceChildren(
    ...THRESHOLDS.map(percent => {
      const button = createElement('button', text.thresholdChoice(percent));
      button.type = 'button';
      button.value = String(percent);
      button.addEventListener('click', () => setThreshold(percent).catch(reportError));
      return button;
    }),
  );
  showText('session-open', text.open);
  showText('sessions-heading', text.claudeCode);
  showText('alerts-label', text.sessionAlerts);
  showText('alerts-hint', text.sessionAlertsHint);
  describe('session-alerts', text.sessionAlerts);
  getElement('session-alerts').ariaChecked = String(areSessionAlertsOn);
  showText('auto-label', text.autoSwitch);
  showText('auto-hint', text.autoSwitchHint);
  describe('auto-switch', text.autoSwitch);
  showText('keep-label', text.keepGoing);
  showText('keep-hint', text.keepGoingHint);
  describe('keep-going', text.keepGoing);
  getSearch().placeholder = text.searchPorts;
  getSearch().ariaLabel = text.searchPorts;
  showText('ask-text', text.wantsToNotify);
  showText('ask-allow', text.allow);
  showText('ask-block', text.block);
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
setSites(sites);
showSessions();
providers.onOutput(showReadings);
providers.onError(showReadings);
showReadings();
showTime();
setInterval(showTime, 250);
showFace('summary', false).catch(reportError);
repeat(syncWindow, 1000);
repeat(updateVisibility, 80);
repeat(watchDesktop, 5000);
setUpExtras({ helper: getHelper, open: openPanel, close: closePanel, report: reportError, alert: message => showAlert('monitor', message), collected: () => void showNotice('collected'), dismiss: () => (notice = null) }, repeat);
syncApprovals().catch(reportError);
if (DOCKER_PROGRAM) repeat(readContainers, 10_000);
// The reset notice needs fresh usage, so it is read once a minute; cswap caches what it fetched.
if (CSWAP_PROGRAM) {
  showAccounts();
  repeat(watchAccounts, 60_000);
}
