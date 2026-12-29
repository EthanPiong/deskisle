export type Permission = 'new' | 'asked' | 'allowed' | 'blocked';

export interface Site {
  host: string;
  permission: Permission;
  lastSeen: number;
}

export interface SiteNotification {
  host: string;
  title: string;
}

const PERMISSIONS: Permission[] = ['new', 'asked', 'allowed', 'blocked'];

export function readNotification(line: string): SiteNotification | null {
  try {
    const { launch, attribution, title } = JSON.parse(line);
    const shownName = /^[^\s/]+\.[^\s/]+$/.exec(attribution)?.[0];
    const address = /https?:\/\/[^/|\s]+/.exec(launch)?.[0] ?? `https://${shownName ?? ''}`;
    const { host } = new URL(address);
    return host ? { host, title: String(title) } : null;
  } catch {
    return null;
  }
}

export function removeSite(sites: Site[], host: string): Site[] {
  return sites.filter(site => site.host !== host);
}

export function recordSite(sites: Site[], host: string, now: number): Site[] {
  const permission = sites.find(site => site.host === host)?.permission ?? 'new';
  return [{ host, permission, lastSeen: now }, ...removeSite(sites, host)];
}

export function decideSite(sites: Site[], host: string, permission: Permission): Site[] {
  return sites.map(site => (site.host === host ? { ...site, permission } : site));
}

export function parseSites(saved: string | null): Site[] {
  try {
    const entries: Partial<Site>[] = JSON.parse(saved ?? '[]');
    return entries.flatMap(entry => {
      if (typeof entry?.host !== 'string') return [];
      const permission = PERMISSIONS.find(known => known === entry.permission) ?? 'new';
      return [{ host: entry.host, permission, lastSeen: Number(entry.lastSeen) || 0 }];
    });
  } catch {
    return [];
  }
}
