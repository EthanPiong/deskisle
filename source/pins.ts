// Which tools have their own button on the bar. The others are listed under More.
export const FEATURES = ['countdown', 'ports', 'accounts', 'containers', 'files', 'monitors', 'sites'] as const;
export type Feature = (typeof FEATURES)[number];

// More would not fit on the bar beside the readings.
export const MOST_PINNED = 5;
const STANDARD: Feature[] = ['countdown', 'ports', 'accounts', 'containers'];

export function togglePin(pins: Feature[], feature: Feature): Feature[] {
  if (pins.includes(feature)) return pins.filter(pinned => pinned !== feature);
  return pins.length < MOST_PINNED ? [...pins, feature] : pins;
}

export function readPins(saved: string | null): Feature[] {
  try {
    const list = saved === null ? null : JSON.parse(saved);
    if (!Array.isArray(list)) return STANDARD;
    return [...new Set(list.filter((entry): entry is Feature => FEATURES.includes(entry)))].slice(0, MOST_PINNED);
  } catch {
    return STANDARD;
  }
}
