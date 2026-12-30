const KINDS = ['headphones', 'mouse', 'keyboard', 'other'] as const;
export const LOW_PERCENT = 20;

export interface DeviceBattery {
  name: string;
  percent: number;
  kind: (typeof KINDS)[number];
}

export function readBatteries(line: string): DeviceBattery[] | null {
  try {
    const { batteries } = JSON.parse(line) ?? {};
    if (!Array.isArray(batteries)) return null;
    return batteries
      .filter(entry => typeof entry?.name === 'string' && Number.isInteger(entry.percent) && entry.percent >= 0 && entry.percent <= 100)
      .map(({ name, percent, kind }) => ({ name, percent, kind: KINDS.find(known => known === kind) ?? 'other' }));
  } catch {
    return null;
  }
}

// A device that disconnects stays warned; only a charge above the line resets it.
export function newLowBatteries(warned: Set<string>, devices: DeviceBattery[]): { found: DeviceBattery[]; warned: Set<string> } {
  const next = new Set(warned);
  const found = devices.filter(({ name, percent }) => percent <= LOW_PERCENT && !next.has(name));
  for (const { name, percent } of devices) {
    if (percent <= LOW_PERCENT) next.add(name);
    else next.delete(name);
  }
  return { found, warned: next };
}
