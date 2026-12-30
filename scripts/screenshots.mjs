import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { animate, decode } from './demo/apng.mjs';
import { join } from 'node:path';
import { build } from 'esbuild';
// Records the animated pictures in docs/images with made-up data, using a headless Edge. Run: npm run screenshots
const repository = fileURLToPath(new URL('..', import.meta.url));
const mocks = fileURLToPath(new URL('demo', import.meta.url));
const here = mkdtempSync(join(tmpdir(), 'deskisle-screenshots-'));
await build({ entryPoints: [`${repository}/source/main.ts`], outfile: `${here}/main.js`, bundle: true, format: 'esm', nodePaths: [join(repository, 'node_modules')],
  alias: { zebar: `${mocks}/zebar.js`, '@tauri-apps/api/window': `${mocks}/tauri.js`, '@tauri-apps/api/webview': `${mocks}/tauri.js`, '@tauri-apps/api/dpi': `${mocks}/tauri.js` },
  define: { DOCKER_PROGRAM: '"docker"', CSWAP_PROGRAM: '"cswap"' } });
const files = { '/': [`${here}/index.html`, 'text/html'], '/clock.js': [`${mocks}/clock.js`, 'text/javascript'], '/style.css': [`${repository}/source/style.css`, 'text/css'], '/main.js': [`${here}/main.js`, 'text/javascript'] };
// The clock has to be in place before the island reads the time.
writeFileSync(`${here}/index.html`, readFileSync(`${repository}/source/index.html`, 'utf8').replace('<head>', '<head><script src="/clock.js"></script>'));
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
const RATE = 30;
const WIDTH = 760;
const HEIGHT = 470;
const SCALE = 1.5;
const POINTER = '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l16 9-7 1.6L10 20z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>';

const run = async expression => {
  const reply = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (reply.exceptionDetails) problems.push(reply.exceptionDetails.exception?.description);
  return reply.result?.value;
};
const send = value => run(`window.send(${JSON.stringify(typeof value === 'string' ? value : JSON.stringify(value))})`);
const shoot = async () => Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64');

await call('Runtime.enable');
await call('Page.enable');
await call('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: SCALE, mobile: false });

let frames = [];
let lowest = 0;
let pointer = { x: WIDTH - 90, y: 150 };
const rest = { ...pointer };

async function frame() {
  await run(`window.step(${1000 / RATE})`);
  lowest = Math.max(lowest, await run("document.getElementById('island').getBoundingClientRect().bottom"));
  frames.push(decode(await shoot()));
}
const wait = async seconds => {
  for (let count = Math.round(seconds * RATE); count > 0; count--) await frame();
};
const place = ({ x, y }) => run(`Object.assign(document.getElementById('pointer').style, { left: '${x}px', top: '${y}px' })`);

async function moveTo(to, seconds = 0.55) {
  const from = pointer;
  const count = Math.round(seconds * RATE);
  for (let index = 1; index <= count; index++) {
    const part = index / count;
    const eased = part < 0.5 ? 4 * part ** 3 : 1 - (-2 * part + 2) ** 3 / 2;
    pointer = { x: from.x + (to.x - from.x) * eased, y: from.y + (to.y - from.y) * eased };
    await place(pointer);
    await frame();
  }
}
const centre = selector => run(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; })()`);
const press = isDown => run(`document.getElementById('pointer').style.scale = '${isDown ? 0.82 : 1}'`);
// Moves the pointer onto something, presses it and lets the island react.
async function click(selector, after = 0.9) {
  await moveTo(await centre(selector));
  await press(true);
  await wait(0.12);
  await run(`document.querySelector(${JSON.stringify(selector)}).click()`);
  await press(false);
  // Out of the way of the panel that just opened.
  if (selector.startsWith('#open-')) {
    await wait(0.4);
    await moveTo({ x: 570, y: 130 }, 0.4);
  }
  await wait(after);
}
async function type(selector, value) {
  for (let length = 1; length <= value.length; length++) {
    await run(`document.querySelector(${JSON.stringify(selector)}).value = ${JSON.stringify(value.slice(0, length))}`);
    await wait(0.05);
  }
}

// A fresh island each time, resting as the bar. A clip ends the same way, so it loops without a jump.
async function open(before) {
  await call('Page.navigate', { url: 'http://127.0.0.1:8765/' });
  await sleep(700);
  await run(`localStorage.clear()`);
  await call('Page.reload');
  await sleep(900);
  await run(`document.documentElement.style.cssText = 'background: linear-gradient(135deg, #5b6c8f, #8a9bb5); min-height: 100%';
    const pointer = document.body.appendChild(document.createElement('div'));
    pointer.id = 'pointer';
    pointer.innerHTML = ${JSON.stringify(POINTER)};
    Object.assign(pointer.style, { position: 'fixed', zIndex: 9, pointerEvents: 'none', margin: '-3px 0 0 -4px', transformOrigin: '4px 3px' });`);
  await run(`window.step(500)`);
  await send('desktop');
  await send({ ports: [{ port: 3000, program: 'com.docker.backend', lan: true }, { port: 5173, program: 'node', lan: false }, { port: 5432, program: 'com.docker.backend', lan: false }, { port: 8080, program: 'com.docker.backend', lan: false }] });
  await send({ batteries: [{ name: 'Wireless headset', percent: 76, kind: 'headphones' }, { name: 'Wireless mouse', percent: 58, kind: 'mouse' }] });
  await send({ session: 'working', folder: 'docs-site', id: 'c', pid: 3, window: 1, tab: 'eA==' });
  if (before) await before();
  for (let count = 0; count < 40; count++) await run(`window.step(500)`);
  pointer = { ...rest };
  await place(pointer);
  frames = [];
  lowest = 0;
}

const recorded = {};
const heights = {};
async function clip(name, scene, before) {
  await open(before);
  await wait(0.8);
  await scene();
  await moveTo(rest, 0.7);
  await wait(1.2);
  const height = Math.round(Math.min(HEIGHT, Math.max(190, Math.ceil(lowest) + 24)) * SCALE);
  recorded[name] = frames;
  heights[name] = height;
  writeFileSync(`${repository}/docs/images/${name}.png`, animate(frames, height, RATE));
  console.log(name, frames.length, 'frames,', height / 2, 'high');
}

const session = (kind, folder, id) => ({ session: kind, folder, id, pid: id.charCodeAt(0), window: 1, tab: 'eA==' });

await clip('sessions', async () => {
  await send(session('approval', 'api-server', 'b'));
  await wait(1.8);
  await send(session('done', 'web-shop', 'a'));
  await wait(2);
  await click('#session-open', 0.8);
  await click('#open-accounts', 1.2);
  if (!(await run("document.querySelector('#sessions').hasAttribute('data-active')"))) await click('#accounts [data-tab=sessions]', 0.4);
  await wait(1.6);
  await click('#sessions-back');
});

await clip('approve', async () => {
  await send({ requests: [{ id: 'a'.repeat(32), folder: 'api-server', cwd: 'C:\\demo\\api-server', tool: 'Bash', detail: 'npm run migrate -- --env staging', truncated: false }] });
  await wait(2.6);
  await click('#permit-allow', 0.3);
  await send({ requests: [] });
  await wait(1);
}, () => run("document.getElementById('approve-here').click()"));

await clip('accounts', async () => {
  await click('#open-accounts', 2.6);
  await click('#accounts-back');
});

await clip('containers', async () => {
  await click('#open-containers', 1.4);
  await click('#container-list button', 2.2);
  await click('#containers-back', 0.8);
  await click('#containers-back');
});

await clip('ports', async () => {
  await click('#open-ports', 1.4);
  await moveTo(await centre('#port-search'));
  for (const value of ['s', 'sh', 'shop']) {
    await run(`(() => { const field = document.getElementById('port-search'); field.value = '${value}'; field.dispatchEvent(new Event('input')); })()`);
    await wait(0.25);
  }
  await wait(1.6);
  await click('#ports-back');
});

await clip('camera', async () => {
  await send({ using: [{ device: 'camera', program: 'Teams' }] });
  await wait(3.2);
  await click('#watching-close', 0.6);
  await send({ using: [] });
  await wait(0.8);
  await send({ using: [{ device: 'microphone', program: 'chrome' }] });
  await wait(3.2);
  await click('#watching-close', 0.3);
  await send({ using: [] });
  await wait(0.6);
});

const pinShelf = async () => {
  await run("document.getElementById('island').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))");
  await run("[...document.querySelectorAll('#settings-list button')].find(button => button.textContent === 'File shelf').click()");
  await run("document.getElementById('settings-back').click()");
};

await clip('shelf', async () => {
  await send({ copied: ['C:\\demo\\invoice.pdf'] });
  await wait(2.4);
  await send({ copied: ['C:\\demo\\photos\\logo.png'] });
  await wait(2.4);
  // The notice has gone by itself after four seconds.
  await wait(2.4);
  await click('#open-files', 2);
  await click('#shelf-settings', 1.6);
  await click('#file-settings-back', 0.8);
  await click('#files-empty', 1.2);
  await click('#files-back');
}, pinShelf);

await clip('monitor', async () => {
  await click('#open-more', 1);
  await click('#more-list li:nth-child(2) button', 0.9);
  for (const address of ['shop.example.com', 'staging.example.com']) {
    await moveTo(await centre('#monitor-field'), 0.35);
    await type('#monitor-field', address);
    await click('#monitor-add', 0.8);
  }
  await wait(1);
  await click('#monitor-list li:first-child button', 1.4);
  await click('#monitor-list li[data-edited] button:last-child', 0.8);
  await click('#monitors-back', 0.8);
  await click('#more-back');
});

await clip('settings', async () => {
  await moveTo({ x: 470, y: 24 });
  await run("document.getElementById('island').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }))");
  await wait(1.4);
  await click('#settings-list li:nth-child(5) button', 1);
  await click('#settings-back', 1.2);
  await click('#open-more', 1.6);
  await click('#more-back');
});

// The one still picture, of the bar by itself.
await open();
await run("document.getElementById('pointer').remove()");
writeFileSync(`${repository}/docs/images/bar.png`, Buffer.from((await call('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: WIDTH, height: 60, scale: 1 } })).data, 'base64'));

// The tour at the top of the page. Every clip starts and ends on the same bar, so they join up.
const toured = ['sessions', 'approve', 'camera'];
const tour = toured.flatMap(name => recorded[name]);
writeFileSync(`${repository}/docs/images/demo.png`, animate(tour, Math.max(...toured.map(name => heights[name])), RATE));
console.log('demo', tour.length, 'frames; problems', JSON.stringify(problems));
await call('Browser.close');
server.close(); edge.kill(); process.exit(0);
