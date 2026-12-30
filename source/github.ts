export interface GitHubItem {
  title: string;
  repository: string;
  address: string;
}

export interface GitHubAnswer {
  state: 'ok' | 'missing' | 'refused' | 'failed';
  items: GitHubItem[];
}

const PAGES: Record<string, string> = { pulls: 'pull', issues: 'issues', commits: 'commit' };

// The address is opened by a command, so it is rebuilt from checked parts and never passed on as received.
export function webAddress(repository: string, api: string | null): string {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) return 'https://github.com/notifications';
  const [, kind = '', id = ''] = /^https:\/\/api\.github\.com\/repos\/[\w.-]+\/[\w.-]+\/(pulls|issues|commits)\/([A-Za-z0-9]+)$/.exec(api ?? '') ?? [];
  return `https://github.com/${repository}${kind ? `/${PAGES[kind]}/${id}` : ''}`;
}

export function readGitHub(output: string): GitHubAnswer {
  try {
    const { state, items } = JSON.parse(output);
    if (state === 'missing' || state === 'refused') return { state, items: [] };
    if (state !== 'ok' || !Array.isArray(items)) return { state: 'failed', items: [] };
    const found = items
      .filter(item => typeof item?.title === 'string' && typeof item.repository === 'string')
      .map(item => ({ title: item.title, repository: item.repository, address: webAddress(item.repository, item.url) }));
    return { state, items: found };
  } catch {
    return { state: 'failed', items: [] };
  }
}
