const readings = {
  cpu: { usage: 12 }, memory: { usage: 46 },
  network: { defaultInterface: { type: 'wifi' }, traffic: { received: { bytes: 2_400_000 }, transmitted: { bytes: 180_000 } } },
  battery: { chargePercent: 82, state: 'discharging' },
  media: { currentSession: { title: 'Morning Light', artist: 'Demo Band', isPlaying: true } },
};
export const createProviderGroup = () => ({ outputMap: readings, errorMap: {}, onOutput() {}, onError() {} });
export const currentWidget = () => ({ htmlPath: 'C:/demo/index.html', tauriWindow: { setSize: async () => {}, setPosition: async () => {} } });
export const shellSpawn = async () => ({ onStdout: send => (window.send = send), onStderr() {}, onExit() {} });
const account = (number, alias, email, active, five, week) => ({
  number, alias, email, active, plan: { label: number === 1 ? 'Max 5x' : 'Pro' },
  usage: { fiveHour: { pct: five, countdown: number === 1 ? '1h 20m' : '3h 45m' }, sevenDay: { pct: week, countdown: number === 1 ? '2d 4h' : '5d 9h' } },
});
const containers = [
  ['shop-web', 'running', 'web-shop', '0.0.0.0:3000->3000/tcp', 'Up 2 hours'],
  ['shop-db', 'running', 'web-shop', '127.0.0.1:5432->5432/tcp', 'Up 2 hours (healthy)'],
  ['shop-worker', 'running', 'web-shop', '', 'Up 5 minutes (unhealthy)'],
  ['blog-web', 'running', 'blog', '127.0.0.1:8080->80/tcp', 'Up 1 day'],
];
export const shellExec = async (program, args) => {
  let stdout = '';
  const day = offset => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10).replaceAll('-', '');
  const meeting = (offset, time, title) => ['BEGIN:VEVENT', `DTSTART:${day(offset)}T${time}00Z`, `SUMMARY:${title}`, 'END:VEVENT'];
  if (args[0] === '--calendar') return { code: 0, stdout: ['BEGIN:VCALENDAR', ...meeting(1, '0200', 'Sprint planning'), ...meeting(2, '0700', 'Design review'), 'END:VCALENDAR'].join('\r\n'), stderr: '' };
  if (args[0] === '--check') return { code: 0, stdout: args[1].includes('staging') ? '503' : '200', stderr: '' };
  if (args[0] === '--github') return { code: 0, stdout: JSON.stringify({ state: 'ok', items: [{ title: 'Fix checkout rounding', repository: 'demo/web-shop', url: '' }, { title: 'Add dark mode', repository: 'demo/blog', url: '' }] }), stderr: '' };
  if (program === 'docker') stdout = containers.map(fields => fields.join('\t')).join('\n');
  else if (args[0] === 'list') stdout = JSON.stringify({ accounts: [account(1, 'work', 'alex@example.com', true, 64, 38), account(2, 'personal', 'sam@example.com', false, 8, 21)] });
  else if (args[1] === 'get') stdout = args[2].startsWith('auto') ? '90' : 'true';
  return { code: 0, stdout, stderr: '' };
};
