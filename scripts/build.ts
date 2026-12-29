import { build } from 'esbuild';
import { cpSync, rmSync } from 'node:fs';

rmSync('dist', { recursive: true, force: true });
await build({ entryPoints: ['source/main.ts'], outdir: 'dist', bundle: true, format: 'esm', target: 'es2023', minify: true });
for (const file of ['index.html', 'style.css', 'zpack.json']) cpSync(`source/${file}`, `dist/${file}`);
