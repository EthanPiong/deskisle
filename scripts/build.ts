import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';
import { findCswap, findDocker } from './docker.ts';

rmSync('dist', { recursive: true, force: true });
await build({
  entryPoints: ['source/main.ts'],
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  target: 'es2023',
  minify: true,
  define: { DOCKER_PROGRAM: JSON.stringify(findDocker() ?? ''), CSWAP_PROGRAM: JSON.stringify(findCswap() ?? '') },
});

const framework = `${process.env.SystemRoot}\\Microsoft.NET\\Framework64\\v4.0.30319`;
const compiler = `${framework}\\csc.exe`;
execFileSync(compiler, ['/nologo', '/optimize', '/warnaserror', '/target:exe', '/r:System.Web.Extensions.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', ...['WindowsBase', 'UIAutomationClient', 'UIAutomationTypes'].map(name => `/r:${framework}\\WPF\\${name}.dll`), '/out:dist\\desktop-watch.exe', 'source\\*.cs'], { stdio: 'inherit' });
for (const file of ['index.html', 'style.css', 'zpack.json']) cpSync(`source/${file}`, `dist/${file}`);
