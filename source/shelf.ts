// Files put aside on the island. Only their paths are kept; the files stay where they are.
export const MOST_FILES = 30;
const FULL_PATH = /^[A-Za-z]:\\/;

const isPath = (value: unknown): value is string => typeof value === 'string' && FULL_PATH.test(value);

export function addFiles(shelf: string[], paths: string[]): string[] {
  const added = paths.filter(isPath);
  return [...new Set([...added, ...shelf])].slice(0, MOST_FILES);
}

export const fileName = (path: string): string => path.split('\\').filter(Boolean).at(-1) ?? path;

// A path can hold spaces and any language, so it travels through a command as base64.
export function encodePath(path: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(path)));
}

export function readFiles(output: string): string[] {
  try {
    const { files } = JSON.parse(output);
    return Array.isArray(files) ? files.filter(isPath) : [];
  } catch {
    return [];
  }
}

export const newFiles = (shelf: string[], copied: string[]): string[] => [...new Set(copied)].filter(path => !shelf.includes(path));

export const removeFiles = (shelf: string[], gone: string[]): string[] => shelf.filter(path => !gone.includes(path));

export function readCopied(line: string): string[] | null {
  try {
    const { copied } = JSON.parse(line) ?? {};
    return Array.isArray(copied) ? copied.filter(isPath) : null;
  } catch {
    return null;
  }
}

export function readShelf(saved: string | null): string[] {
  try {
    const list = JSON.parse(saved ?? '[]');
    return Array.isArray(list) ? list.filter(isPath).slice(0, MOST_FILES) : [];
  } catch {
    return [];
  }
}
