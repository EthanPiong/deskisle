export interface ApprovalRequest {
  id: string;
  folder: string;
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
      entry => /^[0-9a-f]{32}$/.test(entry?.id) && [entry.folder, entry.tool, entry.detail].every(value => typeof value === 'string') && typeof entry.truncated === 'boolean',
    );
  } catch {
    return null;
  }
}

export function canAllow({ detail, truncated }: ApprovalRequest): boolean {
  return !truncated && detail !== '' && detail.length <= LONGEST_DETAIL && detail.split('\n').length <= MOST_LINES && !HIDDEN_CHARACTERS.test(detail);
}
