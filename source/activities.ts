import type { MediaSession } from 'zebar';
import { buildTopbarView, type SystemReadings } from './view.ts';

export type Alert = 'offline' | 'battery-low';

export interface Container {
  name: string;
  state: string;
  project: string;
  ports: number[];
  problem?: 'unhealthy' | 'restarting' | 'crashed';
}

export interface ContainerGroup {
  project: string;
  running: number;
  problems: number;
  containers: Container[];
}

export function findAlert(previous: SystemReadings, current: SystemReadings): Alert | null {
  if (previous.network?.defaultInterface && current.network && !current.network.defaultInterface) return 'offline';
  const isLow = (readings: SystemReadings) => buildTopbarView(readings, null).battery?.status === 'low';
  return previous.battery && !isLow(previous) && isLow(current) ? 'battery-low' : null;
}

function parsePublishedPorts(published: string): number[] {
  const ports = [...published.matchAll(/:(\d+)(?:-(\d+))?->/g)].flatMap(([, first, last = first]) =>
    Array.from({ length: Number(last) - Number(first) + 1 }, (_, offset) => Number(first) + offset),
  );
  return [...new Set(ports)];
}

function findProblem(state: string, status: string): Container['problem'] {
  if (state === 'restarting') return 'restarting';
  if (status.includes('(unhealthy)')) return 'unhealthy';
  // 0, 130 and 143 are how a container ends when it is stopped on purpose.
  const exitCode = state === 'exited' ? /^Exited \((\d+)\)/.exec(status)?.[1] : undefined;
  return state === 'dead' || (exitCode && !['0', '130', '143'].includes(exitCode)) ? 'crashed' : undefined;
}

export function parseContainers(output: string): Container[] {
  const containers = output.split(/\r?\n/).flatMap(line => {
    const [name, state, project = '', published = '', status = ''] = line.split('\t');
    if (!name || !state) return [];
    const problem = findProblem(state, status);
    return [{ name, state, project, ports: parsePublishedPorts(published), ...(problem && { problem }) }];
  });
  // Trouble first, so the short list never hides it.
  const rank = ({ problem, state }: Container) => (problem ? 2 : Number(state === 'running'));
  return containers.sort((first, second) => rank(second) - rank(first));
}

export function groupContainers(containers: Container[]): ContainerGroup[] {
  const groups = new Map<string, ContainerGroup>();
  for (const container of containers) {
    const group = groups.get(container.project) ?? { project: container.project, running: 0, problems: 0, containers: [] };
    group.containers.push(container);
    if (container.state === 'running') group.running += 1;
    if (container.problem) group.problems += 1;
    groups.set(container.project, group);
  }
  const rank = ({ problems, running }: ContainerGroup) => (problems > 0 ? 2 : Number(running > 0));
  return [...groups.values()].sort((first, second) => rank(second) - rank(first));
}

export function formatSong(song: Pick<MediaSession, 'title' | 'artist'> | null): string | null {
  return [song?.title, song?.artist].filter(Boolean).join(' - ') || null;
}
const QUIET_BEFORE_REPEAT = 5 * 60_000;

// A restart loop looks healthy between restarts, so a name is only forgotten after some quiet minutes.
export function newProblems(seen: Map<string, number>, containers: Container[], now: number): { found: Container[]; seen: Map<string, number> } {
  const next = new Map([...seen].filter(([, lastSeen]) => now - lastSeen < QUIET_BEFORE_REPEAT));
  const troubled = containers.filter(container => container.problem);
  const found = troubled.filter(container => !next.has(container.name));
  for (const container of troubled) next.set(container.name, now);
  return { found, seen: next };
}
