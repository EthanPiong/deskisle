import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { findDocker } from './docker.ts';

const zebarFolder = join(homedir(), '.glzr', 'zebar');
const packFolder = join(zebarFolder, 'my-topbar');
const settingsFile = join(zebarFolder, 'settings.json');

cpSync('dist', packFolder, { recursive: true });
// Zebar only starts programs whose full path is listed here.
const packFile = join(packFolder, 'zpack.json');
const pack = JSON.parse(readFileSync(packFile, 'utf8'));
const { privileges } = pack.widgets[0];
const [desktopWatch, docker] = privileges.shellCommands;
const dockerProgram = findDocker();
privileges.shellCommands = [{ ...desktopWatch, program: join(packFolder, 'desktop-watch.exe') }];
if (dockerProgram) privileges.shellCommands.push({ ...docker, program: dockerProgram });
writeFileSync(packFile, `${JSON.stringify(pack, null, 2)}\n`);
console.log(`Copied to ${packFolder}`);

if (existsSync(settingsFile)) {
  console.log(`Kept the existing ${settingsFile}`);
} else {
  const startupConfigs = [{ pack: 'my-topbar', widget: 'topbar', preset: 'default' }];
  writeFileSync(settingsFile, `${JSON.stringify({ startupConfigs }, null, 2)}\n`);
  console.log(`Created ${settingsFile}`);
}
