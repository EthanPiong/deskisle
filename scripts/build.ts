import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
await build({ entryPoints: ['source/main.ts'], outdir: 'dist', bundle: true, format: 'esm', target: 'es2023', minify: true });

const compiler = `${process.env.SystemRoot}\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe`;
execFileSync(compiler, ['/nologo', '/optimize', '/warnaserror', '/target:exe', '/out:dist\\desktop-watch.exe', 'source\\desktop-watch.cs'], { stdio: 'inherit' });
for (const file of ['index.html', 'style.css', 'zpack.json']) cpSync(`source/${file}`, `dist/${file}`);
