import type { AudioDevice, MediaSession } from 'zebar';
import { buildTopbarView, type SystemReadings } from './view.ts';

export type Alert = 'offline' | 'battery-low';
export type Volume = Pick<AudioDevice, 'deviceId' | 'volume' | 'isMuted'>;

export interface Container {
  name: string;
  state: string;
}

export function findAlert(previous: SystemReadings, current: SystemReadings): Alert | null {
  if (previous.network?.defaultInterface && current.network && !current.network.defaultInterface) return 'offline';
  const isLow = (readings: SystemReadings) => buildTopbarView(readings, null).battery?.status === 'low';
  return previous.battery && !isLow(previous) && isLow(current) ? 'battery-low' : null;
}

export function hasVolumeChanged(previous: Volume | null, current: Volume | null): boolean {
  if (!previous || !current || previous.deviceId !== current.deviceId) return false;
  return Math.round(previous.volume) !== Math.round(current.volume) || previous.isMuted !== current.isMuted;
}

export function parseContainers(output: string): Container[] {
  const containers = output.split(/\r?\n/).flatMap(line => {
    const [name, state] = line.split('\t');
    return name && state ? [{ name, state }] : [];
  });
  return containers.sort((first, second) => Number(second.state === 'running') - Number(first.state === 'running'));
}

export function formatSong(song: Pick<MediaSession, 'title' | 'artist'> | null): string | null {
  return [song?.title, song?.artist].filter(Boolean).join(' - ') || null;
}
