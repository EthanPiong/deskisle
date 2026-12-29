import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { findCswap, findDocker } from './docker.ts';

const zebarFolder = join(homedir(), '.glzr', 'zebar');
const packFolder = join(zebarFolder, 'my-topbar');
const settingsFile = join(zebarFolder, 'settings.json');

cpSync('dist', packFolder, { recursive: true });
// Zebar only starts programs whose full path is listed here.
const packFile = join(packFolder, 'zpack.json');
const pack = JSON.parse(readFileSync(packFile, 'utf8'));
const { privileges } = pack.widgets[0];
// An entry stays only if its program is on this PC.
const paths: Record<string, string | null> = {
  'desktop-watch.exe': join(packFolder, 'desktop-watch.exe'),
  'docker.exe': findDocker(),
  'cswap.exe': findCswap(),
};
privileges.shellCommands = privileges.shellCommands.flatMap((command: { program: string }) => {
  const program = paths[command.program];
  return program ? [{ ...command, program }] : [];
});
writeFileSync(packFile, `${JSON.stringify(pack, null, 2)}\n`);
console.log(`Copied to ${packFolder}`);

if (existsSync(settingsFile)) {
  console.log(`Kept the existing ${settingsFile}`);
} else {
  const startupConfigs = [{ pack: 'my-topbar', widget: 'topbar', preset: 'default' }];
  writeFileSync(settingsFile, `${JSON.stringify({ startupConfigs }, null, 2)}\n`);
  console.log(`Created ${settingsFile}`);
}
