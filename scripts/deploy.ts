import { cpSync, existsSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const zebarFolder = join(homedir(), '.glzr', 'zebar');
const packFolder = join(zebarFolder, 'my-topbar');
const settingsFile = join(zebarFolder, 'settings.json');

cpSync('dist', packFolder, { recursive: true });
console.log(`Copied to ${packFolder}`);

if (existsSync(settingsFile)) {
  console.log(`Kept the existing ${settingsFile}`);
} else {
  const startupConfigs = [{ pack: 'my-topbar', widget: 'topbar', preset: 'default' }];
  writeFileSync(settingsFile, `${JSON.stringify({ startupConfigs }, null, 2)}\n`);
  console.log(`Created ${settingsFile}`);
}
