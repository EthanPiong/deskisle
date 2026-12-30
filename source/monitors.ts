export interface Monitor {
  address: string;
  failures: number;
  // The last answer: an HTTP status, 0 for no answer, null before the first check.
  status: number | null;
}

export const MOST_MONITORS = 10;
// One failed check is often just the network.
const FAILURES_BEFORE_DOWN = 2;
// The address goes into a command, so only characters that need no quoting pass, and no user name or password.
const ADDRESS = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?([/?#][A-Za-z0-9.\-:/_?=&%~+#]*)?$/;

export function parseAddress(typed: string): string | null {
  const trimmed = typed.trim();
  const address = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return address.length <= 200 && ADDRESS.test(address) && /^https?:\/\/[A-Za-z0-9]/.test(address) ? address : null;
}

export function addMonitor(monitors: Monitor[], address: string): Monitor[] {
  if (monitors.length >= MOST_MONITORS || monitors.some(monitor => monitor.address === address)) return monitors;
  return [...monitors, { address, failures: 0, status: null }];
}

export const isDown = (monitor: Monitor): boolean => monitor.failures >= FAILURES_BEFORE_DOWN;

export function editMonitor(monitors: Monitor[], from: string, to: string): Monitor[] {
  if (monitors.some(monitor => monitor.address === to)) return monitors;
  return monitors.map(monitor => (monitor.address === from ? { address: to, failures: 0, status: null } : monitor));
}

// Down, then failing once, then the rest in the order they were added.
export function worstFirst(monitors: Monitor[]): Monitor[] {
  return [...monitors].sort((first, second) => Math.min(second.failures, FAILURES_BEFORE_DOWN) - Math.min(first.failures, FAILURES_BEFORE_DOWN));
}

export function recordStatus(monitor: Monitor, status: number): { monitor: Monitor; change: 'down' | 'up' | null } {
  const isUp = status > 0 && status < 400;
  const next = { ...monitor, status, failures: isUp ? 0 : monitor.failures + 1 };
  const change = isDown(next) === isDown(monitor) ? null : isDown(next) ? 'down' : 'up';
  return { monitor: next, change };
}

export function readMonitors(saved: string | null): Monitor[] {
  try {
    const list = JSON.parse(saved ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.filter(entry => typeof entry?.address === 'string' && parseAddress(entry.address) === entry.address && Number.isInteger(entry.failures)).slice(0, MOST_MONITORS);
  } catch {
    return [];
  }
}
