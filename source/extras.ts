// The panels reached from the clock and the More button.
import { shellExec } from 'zebar';
import { monthGrid, readCalendar, upcoming } from './ical.ts';
import { text } from './text.ts';

export type ExtraPanel = 'calendar';

export interface Island {
  helper: () => string;
  open: (panel: ExtraPanel) => void;
  close: () => void;
  report: (error: unknown) => void;
}

const CALENDAR_PAUSE = 10 * 60_000;
const DAYS_AHEAD = 14;
const LARGEST_AGENDA = 5;

const getElement = (id: string): HTMLElement => document.getElementById(id)!;

function createElement(tag: string, content: string): HTMLElement {
  const element = document.createElement(tag);
  element.textContent = content;
  return element;
}

let calendar: ReturnType<typeof readCalendar> = null;
let calendarNote = '';

async function readFeed(island: Island): Promise<void> {
  const result = await shellExec(island.helper(), ['--calendar']);
  const found = result.code === 0 ? readCalendar(result.stdout) : null;
  // A feed that cannot be read for a while keeps what was read before.
  if (found) calendar = found;
  calendarNote = found ? '' : result.stdout.startsWith('{') ? text.calendarMissing : text.calendarFailed;
  showCalendar();
}

function showCalendar(): void {
  const today = new Date();
  getElement('date').textContent = today.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' });
  getElement('calendar-heading').textContent = today.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  const cells = text.weekdays.map(name => createElement('small', name));
  for (const day of monthGrid(today.getFullYear(), today.getMonth() + 1)) {
    const cell = createElement('span', day === 0 ? '' : String(day));
    if (day === today.getDate()) cell.ariaCurrent = 'date';
    cells.push(cell);
  }
  getElement('month').replaceChildren(...cells);

  const events = calendar ? upcoming(calendar, today.getTime(), DAYS_AHEAD).slice(0, LARGEST_AGENDA) : [];
  const rows = events.map(({ title, start, isAllDay }) => {
    const when = new Date(start).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', ...(!isAllDay && { hour: '2-digit', minute: '2-digit' }) });
    const row = document.createElement('li');
    row.append(createElement('small', when), createElement('span', title || text.untitled));
    return row;
  });
  getElement('agenda').replaceChildren(...rows);
  getElement('calendar-note').textContent = calendarNote || (calendar && events.length === 0 ? text.noMeetings : '');
}

export function setUpExtras(island: Island, repeat: (task: () => Promise<void>, pause: number) => void): void {
  getElement('open-calendar').addEventListener('click', () => {
    showCalendar();
    island.open('calendar');
  });
  getElement('calendar-back').addEventListener('click', island.close);
  getElement('calendar-back').title = getElement('calendar-back').ariaLabel = text.back;
  showCalendar();
  setInterval(showCalendar, 60_000);
  repeat(() => readFeed(island), CALENDAR_PAUSE);
}
