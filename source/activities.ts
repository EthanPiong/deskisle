import type { MediaSession } from 'zebar';
import { buildTopbarView, type SystemReadings } from './view.ts';

export type Alert = 'offline' | 'battery-low';

export interface Container {
  name: string;
  state: string;
  project: string;
}

export interface ContainerGroup {
  project: string;
  running: number;
  containers: Container[];
}

export function findAlert(previous: SystemReadings, current: SystemReadings): Alert | null {
  if (previous.network?.defaultInterface && current.network && !current.network.defaultInterface) return 'offline';
  const isLow = (readings: SystemReadings) => buildTopbarView(readings, null).battery?.status === 'low';
  return previous.battery && !isLow(previous) && isLow(current) ? 'battery-low' : null;
}

export function parseContainers(output: string): Container[] {
  const containers = output.split(/\r?\n/).flatMap(line => {
    const [name, state, project = ''] = line.split('\t');
    return name && state ? [{ name, state, project }] : [];
  });
  return containers.sort((first, second) => Number(second.state === 'running') - Number(first.state === 'running'));
}

export function groupContainers(containers: Container[]): ContainerGroup[] {
  const groups = new Map<string, ContainerGroup>();
  for (const container of containers) {
    const group = groups.get(container.project) ?? { project: container.project, running: 0, containers: [] };
    group.containers.push(container);
    if (container.state === 'running') group.running += 1;
    groups.set(container.project, group);
  }
  return [...groups.values()].sort((first, second) => Number(second.running > 0) - Number(first.running > 0));
}

export function formatSong(song: Pick<MediaSession, 'title' | 'artist'> | null): string | null {
  return [song?.title, song?.artist].filter(Boolean).join(' - ') || null;
}
