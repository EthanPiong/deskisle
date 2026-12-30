// In the order the list shows them: what waits for an answer first.
const STATES = ['approval', 'question', 'limit', 'done', 'working'] as const;
const KINDS = [...STATES, 'ended'] as const;

export type State = (typeof STATES)[number];

export interface SessionEvent {
  kind: (typeof KINDS)[number];
  folder: string;
  id?: string;
  pid?: number;
  // Where the session runs, when it could be found. The tab title stays encoded and is only handed back.
  target?: { window: number; tab: string };
}

export interface Session {
  id: string;
  folder: string;
  state: State;
  at: number;
  seen: boolean;
  pid: number;
  window: number;
  tab: string;
}

const isWhole = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

export function readSession(line: string): SessionEvent | null {
  try {
    const { session, folder, window, tab, id, pid } = JSON.parse(line) ?? {};
    const kind = KINDS.find(known => known === session);
    if (!kind || typeof folder !== 'string') return null;
    // These end up in a command, so only whole numbers, base64 and a plain id pass.
    const isFound = isWhole(window) && typeof tab === 'string' && /^[A-Za-z0-9+/]{0,1400}={0,2}$/.test(tab);
    return {
      kind,
      folder,
      ...(typeof id === 'string' && /^[\w-]{1,64}$/.test(id) && { id }),
      ...(isWhole(pid) && { pid }),
      ...(isFound && { target: { window, tab } }),
    };
  } catch {
    return null;
  }
}

export function applyEvent(sessions: Session[], { kind, folder, id, pid = 0, target }: SessionEvent, now: number): Session[] {
  if (!id) return sessions;
  const others = sessions.filter(session => session.id !== id);
  if (kind === 'ended') return others;
  const earlier = sessions.find(session => session.id === id);
  const { window, tab } = target ?? earlier ?? { window: 0, tab: '' };
  return [...others, { id, folder, state: kind, at: now, seen: false, pid: pid || (earlier?.pid ?? 0), window, tab }];
}

export function markSeen(sessions: Session[], id: string): Session[] {
  return sessions.map(session => (session.id === id ? { ...session, seen: true } : session));
}

export function sortSessions(sessions: Session[]): Session[] {
  return [...sessions].sort((first, second) => STATES.indexOf(first.state) - STATES.indexOf(second.state) || second.at - first.at);
}

export function countWaiting(sessions: Session[]): number {
  return sessions.filter(session => session.state !== 'working' && !session.seen).length;
}

export function readAlive(line: string): number[] | null {
  try {
    const { alive } = JSON.parse(line) ?? {};
    return Array.isArray(alive) ? alive.filter(isWhole) : null;
  } catch {
    return null;
  }
}

export function keepAlive(sessions: Session[], alive: number[]): Session[] {
  return sessions.filter(session => !session.pid || alive.includes(session.pid));
}

export function readStored(saved: string | null): Session[] {
  try {
    const list = JSON.parse(saved ?? '[]');
    if (!Array.isArray(list)) return [];
    return list.filter(entry => typeof entry?.id === 'string' && typeof entry.folder === 'string' && STATES.includes(entry.state));
  } catch {
    return [];
  }
}
