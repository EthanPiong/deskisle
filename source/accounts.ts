export interface Quota {
  percent: number;
  resetsIn: string;
}

export interface Account {
  number: number;
  email: string;
  alias: string;
  isActive: boolean;
  fiveHour: Quota | null;
  sevenDay: Quota | null;
}

function readQuota(quota: { pct?: unknown; countdown?: unknown } | undefined): Quota | null {
  if (typeof quota?.pct !== 'number') return null;
  return { percent: Math.round(quota.pct), resetsIn: String(quota.countdown ?? '') };
}

export function parseAccounts(output: string): Account[] | null {
  try {
    const { accounts } = JSON.parse(output);
    if (!Array.isArray(accounts)) return null;
    // The number ends up in a command, so only small whole numbers pass.
    return accounts
      .filter(entry => Number.isInteger(entry?.number) && entry.number > 0 && entry.number < 100)
      .map(entry => ({
        number: entry.number,
        email: String(entry.email ?? ''),
        alias: String(entry.alias ?? ''),
        isActive: entry.active === true,
        fiveHour: readQuota(entry.usage?.fiveHour),
        sevenDay: readQuota(entry.usage?.sevenDay),
      }));
  } catch {
    return null;
  }
}
export function maskEmail(email: string): string {
  return `${(email.split('@')[0] ?? '').slice(0, 5)}•••••`;
}

export function quotaLevel(percent: number): 'ok' | 'warning' | 'critical' {
  if (percent >= 80) return 'critical';
  return percent >= 50 ? 'warning' : 'ok';
}
