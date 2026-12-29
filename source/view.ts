import type { BatteryOutput, CpuOutput, MemoryOutput, NetworkOutput } from 'zebar';

export interface SystemReadings {
  cpu: Pick<CpuOutput, 'usage'> | null;
  memory: Pick<MemoryOutput, 'usage'> | null;
  network: Pick<NetworkOutput, 'defaultInterface' | 'traffic'> | null;
  battery: Pick<BatteryOutput, 'chargePercent' | 'state'> | null;
}

export interface NetworkView {
  connection: 'wifi' | 'wired' | 'offline';
  download: string;
  upload: string;
}

export interface BatteryView {
  charge: string;
  level: number;
  status: 'normal' | 'charging' | 'low';
}

export interface TopbarView {
  cpu: string;
  memory: string;
  network: NetworkView;
  battery: BatteryView | null;
}

const PLACEHOLDER = '--';
const LOW_BATTERY_PERCENT = 20;
const WEEKDAYS = '日一二三四五六';

function isUsable(value: number | null | undefined): value is number {
  return Number.isFinite(value);
}

function roundPercent(percent: number): number {
  return Math.round(Math.min(Math.max(percent, 0), 100));
}

export function formatClock(time: Date): string {
  const hours = String(time.getHours()).padStart(2, '0');
  const minutes = String(time.getMinutes()).padStart(2, '0');
  return `${time.getMonth() + 1}月${time.getDate()}日 周${WEEKDAYS[time.getDay()]} ${hours}:${minutes}`;
}

export function formatPercent(percent: number | null | undefined): string {
  return isUsable(percent) ? `${roundPercent(percent)}%` : PLACEHOLDER;
}

export function formatSpeed(bytesPerSecond: number | null | undefined): string {
  if (!isUsable(bytesPerSecond) || bytesPerSecond < 0) return PLACEHOLDER;
  if (bytesPerSecond < 999_500) return `${Math.round(bytesPerSecond / 1_000)} KB/s`;
  if (bytesPerSecond < 999_950_000) return `${(bytesPerSecond / 1_000_000).toFixed(1)} MB/s`;
  return `${(bytesPerSecond / 1_000_000_000).toFixed(1)} GB/s`;
}

function buildNetworkView(network: SystemReadings['network']): NetworkView {
  const download = formatSpeed(network?.traffic?.received.bytes);
  const upload = formatSpeed(network?.traffic?.transmitted.bytes);
  if (network && !network.defaultInterface) return { connection: 'offline', download, upload };
  const isWired = network !== null && network.defaultInterface?.type !== 'wifi';
  return { connection: isWired ? 'wired' : 'wifi', download, upload };
}

function buildBatteryView(battery: SystemReadings['battery'], batteryError: string | null): BatteryView | null {
  if (batteryError?.includes('No battery found')) return null;
  if (!isUsable(battery?.chargePercent)) return { charge: PLACEHOLDER, level: 0, status: 'normal' };
  const level = roundPercent(battery.chargePercent);
  const isPluggedIn = battery.state !== 'discharging' && battery.state !== 'empty';
  const status = isPluggedIn ? 'charging' : level <= LOW_BATTERY_PERCENT ? 'low' : 'normal';
  return { charge: String(level), level, status };
}

export function buildTopbarView(readings: SystemReadings, batteryError: string | null): TopbarView {
  return {
    cpu: formatPercent(readings.cpu?.usage),
    memory: formatPercent(readings.memory?.usage),
    network: buildNetworkView(readings.network),
    battery: buildBatteryView(readings.battery, batteryError),
  };
}
