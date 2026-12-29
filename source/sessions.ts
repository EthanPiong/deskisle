const KINDS = ['done', 'approval', 'question', 'limit'] as const;

export interface SessionEvent {
  kind: (typeof KINDS)[number];
  folder: string;
}

export function readSession(line: string): SessionEvent | null {
  try {
    const { session, folder } = JSON.parse(line) ?? {};
    const kind = KINDS.find(known => known === session);
    return kind && typeof folder === 'string' ? { kind, folder } : null;
  } catch {
    return null;
  }
}
