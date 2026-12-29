import { createProviderGroup } from 'zebar';
import { buildTopbarView, formatClock } from './view.ts';

const providers = createProviderGroup({
  cpu: { type: 'cpu', refreshInterval: 2000 },
  memory: { type: 'memory', refreshInterval: 5000 },
  network: { type: 'network', refreshInterval: 2000 },
  battery: { type: 'battery', refreshInterval: 10000 },
});

function showText(id: string, text: string): void {
  const element = document.getElementById(id);
  if (element && element.textContent !== text) element.textContent = text;
}

function showReadings(): void {
  const view = buildTopbarView(providers.outputMap, providers.errorMap.battery);
  showText('cpu', view.cpu);
  showText('memory', view.memory);
  showText('network', view.network);
  showText('battery', view.battery ?? '');
  document.getElementById('battery-group')?.toggleAttribute('hidden', view.battery === null);
}

function showClock(): void {
  showText('clock', formatClock(new Date()));
}

providers.onOutput(showReadings);
providers.onError(showReadings);
showReadings();
showClock();
setInterval(showClock, 1000);
