import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

type Entry = { matcher?: string; hooks: { type: string; command?: string; url?: string; async?: boolean; timeout?: number }[] };
type Settings = { hooks?: Record<string, Entry[]>; [key: string]: unknown };

// The events the island tells about, and which of their cases.
const EVENTS: [event: string, matcher?: string][] = [
  ['Stop'],
  ['Notification', 'permission_prompt|elicitation_dialog|agent_needs_input'],
  ['PreToolUse', 'AskUserQuestion'],
  ['StopFailure', 'rate_limit'],
  ['UserPromptSubmit'],
  ['SessionEnd'],
  // These two take back a question that was answered in the terminal.
  ['PostToolUse'],
  ['PostToolUseFailure'],
];

const isOurs = (entry: Entry) => entry.hooks.some(hook => /desktop-watch\.exe" --(hook|permit)$/.test(hook.command ?? ''));

export function removeHooks(settings: Settings): Settings {
  if (!settings.hooks) return settings;
  const kept = Object.entries(settings.hooks)
    .map(([event, entries]) => [event, entries.filter(entry => !isOurs(entry))] as const)
    .filter(([, entries]) => entries.length > 0);
  return { ...settings, hooks: Object.fromEntries(kept) };
}

export function addHooks(settings: Settings, helper: string): Settings & { hooks: Record<string, Entry[]> } {
  const hooks = { ...removeHooks(settings).hooks };
  for (const [event, matcher] of EVENTS) {
    hooks[event] = [...(hooks[event] ?? []), { ...(matcher && { matcher }), hooks: [{ type: 'command', command: `${helper} --hook`, async: true, timeout: 10 }] }];
  }
  // Not async: its answer is the decision.
  hooks.PermissionRequest = [...(hooks.PermissionRequest ?? []), { hooks: [{ type: 'command', command: `${helper} --permit`, timeout: 600 }] }];
  return { ...settings, hooks };
}

if (import.meta.main) {
  const file = join(homedir(), '.claude', 'settings.json');
  const settings = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const helper = join(homedir(), '.glzr', 'zebar', 'deskisle', 'desktop-watch.exe').replaceAll('\\', '/');
  const isRemoval = process.argv.includes('remove');
  if (existsSync(file)) copyFileSync(file, `${file}.bak-topbar`);
  writeFileSync(file, `${JSON.stringify(isRemoval ? removeHooks(settings) : addHooks(settings, `"${helper}"`), null, 2)}\n`);
  console.log(`${isRemoval ? 'Removed the island hooks from' : 'Added the island hooks to'} ${file}`);
}
