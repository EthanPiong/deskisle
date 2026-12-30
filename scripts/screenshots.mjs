import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { crc32 } from 'node:zlib';
import { join } from 'node:path';
import { build } from 'esbuild';
// Draws the pictures in docs/images with made-up data, using a headless Edge. Run: npm run screenshots
const repository = fileURLToPath(new URL('..', import.meta.url));
const mocks = fileURLToPath(new URL('demo', import.meta.url));
const here = mkdtempSync(join(tmpdir(), 'deskisle-screenshots-'));
await build({ entryPoints: [`${repository}/source/main.ts`], outfile: `${here}/main.js`, bundle: true, format: 'esm', nodePaths: [join(repository, 'node_modules')],
  alias: { zebar: `${mocks}/zebar.js`, '@tauri-apps/api/window': `${mocks}/tauri.js`, '@tauri-apps/api/webview': `${mocks}/tauri.js`, '@tauri-apps/api/dpi': `${mocks}/tauri.js` },
  define: { DOCKER_PROGRAM: '"docker"', CSWAP_PROGRAM: '"cswap"' } });
const files = { '/': [`${repository}/source/index.html`, 'text/html'], '/style.css': [`${repository}/source/style.css`, 'text/css'], '/main.js': [`${here}/main.js`, 'text/javascript'] };
const server = createServer((request, response) => {
  const file = files[request.url];
  if (!file) return response.writeHead(404).end();
  response.writeHead(200, { 'content-type': file[1] }).end(readFileSync(file[0]));
}).listen(8765, '127.0.0.1');
const edge = spawn(join(process.env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'), ['--headless=new', '--disable-gpu', `--user-data-dir=${join(here, 'profile')}`, '--remote-debugging-port=9444', 'about:blank']);
const sleep = time => new Promise(resolve => setTimeout(resolve, time));
let target;
for (let attempt = 0; !target && attempt < 50; attempt++) {
  await sleep(200);
  target = await fetch('http://127.0.0.1:9444/json').then(reply => reply.json()).then(list => list.find(entry => entry.type === 'page')).catch(() => null);
}
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => (socket.onopen = resolve));
const waiting = new Map();
const problems = [];
let id = 0;
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.method === 'Runtime.exceptionThrown') problems.push(message.params.exceptionDetails.exception?.description);
  waiting.get(message.id)?.(message.result);
};
const call = (method, params = {}) => new Promise(resolve => { waiting.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
const run = expression => call('Runtime.evaluate', { expression });
const click = selector => run(`document.querySelector('${selector}').click()`);
const send = value => run(`window.send(${JSON.stringify(typeof value === 'string' ? value : JSON.stringify(value))})`);
const size = scale => call('Emulation.setDeviceMetricsOverride', { width: 760, height: 450, deviceScaleFactor: scale, mobile: false });
const shoot = async () => Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64');
await call('Runtime.enable');
await size(1);
await call('Page.navigate', { url: 'http://127.0.0.1:8765/' });
await sleep(1500);
await run("document.documentElement.style.background = 'linear-gradient(135deg, #5b6c8f, #8a9bb5)'; document.documentElement.style.minHeight = '100%'");
await send('desktop');
await send({ ports: [{ port: 3000, program: 'com.docker.backend', lan: true }, { port: 5173, program: 'node', lan: false }, { port: 5432, program: 'com.docker.backend', lan: false }, { port: 8080, program: 'com.docker.backend', lan: false }] });
await send({ batteries: [{ name: 'Wireless headset', percent: 76, kind: 'headphones' }, { name: 'Wireless mouse', percent: 58, kind: 'mouse' }] });
await send({ session: 'done', folder: 'web-shop', id: 'a', pid: 1, window: 1, tab: 'eA==' });
await send({ session: 'working', folder: 'docs-site', id: 'c', pid: 3, window: 1, tab: 'eA==' });
await send({ session: 'approval', folder: 'api-server', id: 'b', pid: 2, window: 1, tab: 'eA==' });
await sleep(12_000);

const frames = [];
const record = async (action, hold) => {
  if (action) await action();
  for (let step = 0; step < 6; step++) frames.push([await shoot(), 90]);
  await sleep(700);
  frames.push([await shoot(), hold]);
};
const still = async name => { await size(2); await sleep(300); const { result } = await run("JSON.stringify(document.getElementById('island').getBoundingClientRect())"); const box = JSON.parse(result.value); const clip = { x: 0, y: 0, width: 760, height: box.bottom + 16, scale: 1 }; writeFileSync(`${repository}/docs/images/${name}.png`, Buffer.from((await call('Page.captureScreenshot', { format: 'png', clip })).data, 'base64')); await size(1); await sleep(300); };
const scene = async (name, action, hold = 2200) => { await record(action, hold); if (name) await still(name); };
await scene('bar', null, 1800);
await scene('accounts', () => click('#open-accounts'));
if ((await run("document.querySelector('#accounts').hasAttribute('data-active')")).result.value !== true) await scene('accounts', () => click('#accounts [data-tab=accounts]'));
await scene('sessions', () => click('#accounts [data-tab=sessions]'));
await click('#sessions-back');
await scene('containers', () => click('#open-containers'));
await scene(null, () => click('#container-list button'), 2600);
await click('#containers-back'); await click('#containers-back');
await scene('ports', () => click('#open-ports'));
await click('#ports-back');
await scene('notice', () => send({ session: 'done', folder: 'web-shop', id: 'a', pid: 1, window: 1, tab: 'eA==' }), 2600);

// The notice above has to be dismissed before the other panels can be seen.
await click('#session-message');
await sleep(900);
const extra = async (name, steps) => {
  await run(steps);
  await sleep(900);
  await still(name);
};
await send({ using: [{ device: 'camera', program: 'Teams' }] });
await sleep(300);
await sleep(1000);
await sleep(900);
await still('camera');
await send({ using: [] });
await click('#watching-close');
await sleep(900);
await send({ using: [{ device: 'microphone', program: 'chrome' }] });
await sleep(2200);
await still('microphone');
await click('#watching-close');
await send({ using: [] });
await sleep(900);
await run("document.getElementById('approve-here').click()");
await send({ requests: [{ id: 'a'.repeat(32), folder: 'api-server', cwd: 'C:\\demo\\api-server', tool: 'Bash', detail: 'npm run migrate -- --env staging', truncated: false }] });
await sleep(900);
await still('approve');
await send({ requests: [] });
await sleep(900);
await run("for (const [address] of [['shop.example.com'], ['staging.example.com'], ['docs.example.com']]) { document.getElementById('monitor-field').value = address; document.getElementById('monitor-form').requestSubmit(); } localStorage.setItem('files', JSON.stringify(['C:\\\\demo\\\\invoice.pdf']))");
await extra('more', "document.getElementById('open-more').click()");
await run("document.querySelector('#monitor-list li:last-child button').click()");
await extra('monitor', "document.getElementById('open-more').click(); document.getElementById('open-monitors').click()");
await run("document.getElementById('monitors-back').click()");
await run("document.getElementById('island').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))");
await sleep(900);
await still('settings');

await run("document.getElementById('settings-back').click()");
await send({ copied: ['C:\\\\demo\\\\invoice.pdf', 'C:\\\\demo\\\\logo.png'] });
await sleep(900);
await still('collected');
await sleep(3000);
await extra('shelf-empty', "document.getElementById('open-files').click(); document.getElementById('files-empty').click()");
await send({ copied: ['C:\\\\demo\\\\invoice.pdf', 'C:\\\\demo\\\\logo.png'] });
await sleep(3500);
await extra('shelf-settings', "document.getElementById('shelf-settings').click()");
await run("document.getElementById('file-settings-back').click()");
await extra('shelf', "document.getElementById('open-files').click()");

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};
const read = png => {
  const chunks = [];
  for (let at = 8; at < png.length; at += png.readUInt32BE(at) + 12) chunks.push([png.toString('latin1', at + 4, at + 8), png.subarray(at + 8, at + 8 + png.readUInt32BE(at))]);
  return { header: chunks.find(([type]) => type === 'IHDR')[1], pixels: Buffer.concat(chunks.filter(([type]) => type === 'IDAT').map(([, data]) => data)) };
};
const merged = [];
for (const [png, delay] of frames) {
  const last = merged.at(-1);
  if (last?.[0].equals(png)) last[1] += delay;
  else merged.push([png, delay]);
}
const { header } = read(merged[0][0]);
const count = Buffer.alloc(8); count.writeUInt32BE(merged.length);
const parts = [merged[0][0].subarray(0, 8), chunk('IHDR', header), chunk('acTL', count)];
let sequence = 0;
merged.forEach(([png, delay], index) => {
  const frame = read(png);
  if (!frame.header.equals(header)) throw new Error('frames differ in format');
  const control = Buffer.alloc(26);
  control.writeUInt32BE(sequence++); header.copy(control, 4, 0, 8); control.writeUInt16BE(delay, 20); control.writeUInt16BE(1000, 22);
  parts.push(chunk('fcTL', control));
  if (index === 0) return parts.push(chunk('IDAT', frame.pixels));
  const number = Buffer.alloc(4); number.writeUInt32BE(sequence++);
  parts.push(chunk('fdAT', Buffer.concat([number, frame.pixels])));
});
parts.push(chunk('IEND', Buffer.alloc(0)));
writeFileSync(`${repository}/docs/images/demo.png`, Buffer.concat(parts));
console.log('frames', merged.length, 'problems', JSON.stringify(problems));
await call('Browser.close');
server.close(); edge.kill(); process.exit(0);
