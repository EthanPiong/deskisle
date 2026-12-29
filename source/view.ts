import type { BatteryOutput, CpuOutput, MemoryOutput, NetworkOutput } from 'zebar';

export interface SystemReadings {
  cpu: Pick<CpuOutput, 'usage'> | null;
  memory: Pick<MemoryOutput, 'usage'> | null;
  network: Pick<NetworkOutput, 'defaultInterface' | 'traffic'> | null;
  battery: Pick<BatteryOutput, 'chargePercent' | 'isCharging'> | null;
}

export interface TopbarView {
  cpu: string;
  memory: string;
  network: string;
  battery: string | null;
}

const PLACEHOLDER = '--';
const WEEKDAYS = '日一二三四五六';

function isUsable(value: number | null | undefined): value is number {
  return Number.isFinite(value);
}

export function formatClock(time: Date): string {
  const hours = String(time.getHours()).padStart(2, '0');
  const minutes = String(time.getMinutes()).padStart(2, '0');
  return `${time.getMonth() + 1}月${time.getDate()}日 周${WEEKDAYS[time.getDay()]} ${hours}:${minutes}`;
}

export function formatPercent(percent: number | null | undefined): string {
  if (!isUsable(percent)) return PLACEHOLDER;
  return `${Math.round(Math.min(Math.max(percent, 0), 100))}%`;
}

export function formatSpeed(bytesPerSecond: number | null | undefined): string {
  if (!isUsable(bytesPerSecond) || bytesPerSecond < 0) return PLACEHOLDER;
  if (bytesPerSecond < 999_500) return `${Math.round(bytesPerSecond / 1_000)} KB/s`;
  if (bytesPerSecond < 999_950_000) return `${(bytesPerSecond / 1_000_000).toFixed(1)} MB/s`;
  return `${(bytesPerSecond / 1_000_000_000).toFixed(1)} GB/s`;
}

function formatNetwork(network: SystemReadings['network']): string {
  if (!network) return PLACEHOLDER;
  if (!network.defaultInterface) return '离线';
  const { traffic } = network;
  return `↓ ${formatSpeed(traffic?.received.bytes)}  ↑ ${formatSpeed(traffic?.transmitted.bytes)}`;
}

function formatBattery(battery: SystemReadings['battery'], batteryError: string | null): string | null {
  if (batteryError?.includes('No battery found')) return null;
  const charge = formatPercent(battery?.chargePercent);
  return battery?.isCharging ? `⚡ ${charge}` : charge;
}

export function buildTopbarView(readings: SystemReadings, batteryError: string | null): TopbarView {
  return {
    cpu: formatPercent(readings.cpu?.usage),
    memory: formatPercent(readings.memory?.usage),
    network: formatNetwork(readings.network),
    battery: formatBattery(readings.battery, batteryError),
  };
}
