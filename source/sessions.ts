const KINDS = ['done', 'approval', 'question', 'limit'] as const;

export interface SessionEvent {
  kind: (typeof KINDS)[number];
  folder: string;
  // Where the session runs, when it could be found. The tab title stays encoded and is only handed back.
  target?: { window: number; tab: string };
}

export function readSession(line: string): SessionEvent | null {
  try {
    const { session, folder, window, tab } = JSON.parse(line) ?? {};
    const kind = KINDS.find(known => known === session);
    if (!kind || typeof folder !== 'string') return null;
    // Both end up in a command, so only a whole number and base64 pass.
    const isFound = Number.isSafeInteger(window) && window > 0 && typeof tab === 'string' && /^[A-Za-z0-9+/]{0,1400}={0,2}$/.test(tab);
    return { kind, folder, ...(isFound && { target: { window, tab } }) };
  } catch {
    return null;
  }
}
