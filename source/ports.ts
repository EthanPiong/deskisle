import type { Container } from './activities.ts';

export interface Port {
  port: number;
  program: string;
  isOnNetwork: boolean;
}

export interface PortEntry {
  port: number;
  name: string;
  isOnNetwork: boolean;
}

const WINDOWS_PROGRAMS = ['system', 'svchost', 'lsass', 'wininit', 'services', 'spoolsv', 'jhi_service'];

export function readPorts(line: string): Port[] | null {
  try {
    const { ports } = JSON.parse(line);
    if (!Array.isArray(ports)) return null;
    return ports.flatMap(entry =>
      Number.isInteger(entry?.port) && entry.port > 0 && entry.port <= 65535
        ? [{ port: entry.port, program: String(entry.program ?? ''), isOnNetwork: entry.lan === true }]
        : [],
    );
  } catch {
    return null;
  }
}

export function groupPorts(ports: Port[], containers: Pick<Container, 'name' | 'ports'>[]): { own: PortEntry[]; system: PortEntry[] } {
  const entries = new Map<number, PortEntry & { isWindows: boolean }>();
  for (const { port, program, isOnNetwork } of ports) {
    const isDocker = /docker|wslrelay/i.test(program);
    const container = isDocker ? containers.find(candidate => candidate.ports.includes(port)) : undefined;
    entries.set(port, {
      port,
      name: container?.name ?? program,
      isOnNetwork: isOnNetwork || entries.get(port)?.isOnNetwork === true,
      isWindows: WINDOWS_PROGRAMS.includes(program.toLowerCase()),
    });
  }
  const sorted = [...entries.values()].sort((first, second) => first.port - second.port);
  const pick = (isWindows: boolean) =>
    sorted.filter(entry => entry.isWindows === isWindows).map(({ port, name, isOnNetwork }) => ({ port, name, isOnNetwork }));
  return { own: pick(false), system: pick(true) };
}
export function filterPorts(entries: PortEntry[], query: string): PortEntry[] {
  // A Chinese input method puts apostrophes between the letters while they are being typed.
  const wanted = query.replace(/['\s]/g, '').toLowerCase();
  return entries.filter(({ port, name }) => name.toLowerCase().includes(wanted) || String(port).includes(wanted));
}
