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

export const newFiles = (shelf: string[], copied: string[]): string[] => [...new Set(copied)].filter(path => !shelf.includes(path));

export const removeFiles = (shelf: string[], gone: string[]): string[] => shelf.filter(path => !gone.includes(path));

export type FileGroup = 'document' | 'sheet' | 'slides' | 'image' | 'video' | 'audio' | 'archive' | 'code' | 'app' | 'folder' | 'other';

const GROUPS: [FileGroup, string][] = [
  ['document', 'pdf doc docx txt md rtf odt'],
  ['sheet', 'xls xlsx csv ods'],
  ['slides', 'ppt pptx key odp'],
  ['image', 'png jpg jpeg gif webp svg bmp heic ico psd'],
  ['video', 'mp4 mov mkv avi webm'],
  ['audio', 'mp3 wav flac m4a ogg'],
  ['archive', 'zip rar 7z tar gz'],
  ['code', 'ts tsx js jsx json html css py cs java go rs sql yml yaml xml sh ps1'],
  ['app', 'exe msi apk'],
];

function describePath(path: string, folders: string[]): { group: FileGroup; badge: string } {
  if (folders.includes(path)) return { group: 'folder', badge: '' };
  // A name that only begins with a dot has no type, and a long ending is part of the name.
  const extension = /.\.([A-Za-z0-9]{1,4})$/.exec(fileName(path))?.[1] ?? '';
  const group = GROUPS.find(([, endings]) => endings.split(' ').includes(extension.toLowerCase()))?.[0] ?? 'other';
  return { group, badge: extension.toUpperCase() };
}

export function describeFiles(paths: string[], folders: string[]): { name: string; others: number; group: FileGroup; badge: string } {
  const [first, ...rest] = paths.map(path => describePath(path, folders));
  const isOneKind = rest.every(other => other.group === first!.group);
  return { name: fileName(paths[0]!), others: rest.length, ...(isOneKind ? first! : { group: 'other' as const, badge: '' }) };
}

export function readCopied(line: string): { files: string[]; folders: string[] } | null {
  try {
    const { copied, folders } = JSON.parse(line) ?? {};
    return Array.isArray(copied) ? { files: copied.filter(isPath), folders: Array.isArray(folders) ? folders.filter(isPath) : [] } : null;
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
