export interface ApprovalRequest {
  id: string;
  folder: string;
  cwd: string;
  tool: string;
  detail: string;
  truncated: boolean;
}

const LONGEST_DETAIL = 600;
const MOST_LINES = 12;
// Control and invisible formatting characters can make a command read as something else.
const HIDDEN_CHARACTERS = /(?![\n\t])[\p{Cc}\p{Cf}\u2028\u2029]/u;

export function readRequests(line: string): ApprovalRequest[] | null {
  try {
    const { requests } = JSON.parse(line) ?? {};
    if (!Array.isArray(requests)) return null;
    return requests.filter(
      // The id goes into a command, so only the form the helper writes passes.
      entry => /^[0-9a-f]{32}$/.test(entry?.id) && [entry.folder, entry.cwd, entry.tool, entry.detail].every(value => typeof value === 'string') && typeof entry.truncated === 'boolean',
    );
  } catch {
    return null;
  }
}

export function canAllow({ tool, cwd, detail, truncated }: ApprovalRequest): boolean {
  const isReadable = [tool, cwd, detail].every(value => !HIDDEN_CHARACTERS.test(value)) && tool.length <= 200 && cwd.length <= 300;
  return !truncated && isReadable && detail !== '' && detail.length <= LONGEST_DETAIL && detail.split('\n').length <= MOST_LINES;
}
