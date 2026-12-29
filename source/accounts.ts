export interface Quota {
  percent: number;
  resetsIn: string;
  runsOutAt?: string;
}

export interface Account {
  number: number;
  email: string;
  alias: string;
  isActive: boolean;
  isDisabled?: boolean;
  plan?: string;
  fiveHour: Quota | null;
  sevenDay: Quota | null;
}

function readQuota(quota: Record<string, unknown> | undefined): Quota | null {
  if (typeof quota?.pct !== 'number') return null;
  const runsOutAt = quota.willLastToReset === false ? String(quota.projectedExhaustionAt ?? '') : '';
  return { percent: Math.round(quota.pct), resetsIn: String(quota.countdown ?? ''), ...(runsOutAt && { runsOutAt }) };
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
        ...(entry.disabled === true && { isDisabled: true }),
        ...(typeof entry.plan?.label === 'string' && { plan: entry.plan.label }),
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

export function orderAccounts<Entry extends { number: number }>(accounts: Entry[], order: unknown): Entry[] {
  const saved: unknown[] = Array.isArray(order) ? order : [];
  const rank = ({ number }: Entry) => (saved.includes(number) ? saved.indexOf(number) : saved.length);
  return [...accounts].sort((first, second) => rank(first) - rank(second));
}

export function moveTo(order: number[], number: number, index: number): number[] {
  if (!order.includes(number)) return order;
  const others = order.filter(other => other !== number);
  return others.toSpliced(Math.max(index, 0), 0, number);
}

export function priorityTiers(order: number[]): [number: number, tier: number][] {
  return order.map((number, index) => [number, order.length - index]);
}

export function readCheck(code: number | null): 'switched' | 'unchanged' | 'blocked' | 'failed' {
  if (code === 0) return 'switched';
  if (code === 2) return 'unchanged';
  return code === 3 ? 'blocked' : 'failed';
}

export function readFlag(output: string): boolean {
  return output.trim() === 'true';
}

export function recovered(before: Account[], after: Account[]): Account[] {
  return after.filter(account => {
    const earlier = before.find(other => other.number === account.number)?.fiveHour;
    return earlier && account.fiveHour && quotaLevel(earlier.percent) === 'critical' && quotaLevel(account.fiveHour.percent) !== 'critical';
  });
}

// The name goes into a command, so it must start with a letter and can never look like an option.
export function aliasArguments(number: number, typed: string): string[] | null {
  const name = typed.trim();
  if (name === '') return ['alias', String(number), '--unset'];
  return /^[A-Za-z_][A-Za-z0-9._-]{0,19}$/.test(name) ? ['alias', String(number), name] : null;
}

export function planTier(plan: string): 'free' | 'pro' | 'max' | 'ultra' | 'team' | '' {
  const [first = ''] = plan.toLowerCase().split(' ');
  if (first === 'enterprise') return 'team';
  return first === 'free' || first === 'pro' || first === 'max' || first === 'ultra' || first === 'team' ? first : '';
}

export const TOOLS = ['remote', 'pause'] as const;
export type Tool = (typeof TOOLS)[number];

export function readHiddenTools(saved: string | null): Record<number, Tool[]> {
  try {
    const entries = Object.entries(JSON.parse(saved ?? '{}') ?? {}).flatMap(([number, hidden]) =>
      Array.isArray(hidden) ? [[number, TOOLS.filter(tool => hidden.includes(tool))] as const] : [],
    );
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
}

// A paused account keeps its button, or there would be no way to resume it.
export function cardTools(hidden: Tool[] | undefined, isDisabled: boolean): Tool[] {
  return TOOLS.filter(tool => !hidden?.includes(tool) || (tool === 'pause' && isDisabled));
}
