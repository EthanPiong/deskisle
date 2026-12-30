// The part of the iCalendar format that calendar feeds use for meetings.
export interface CalendarEvent {
  title: string;
  start: number;
  end: number;
  isAllDay: boolean;
}

// A date and time as written, before its time zone is applied.
interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  zone: string;
  isDate: boolean;
}

interface Entry {
  id: string;
  title: string;
  start: Wall;
  length: number;
  rule: Record<string, string> | null;
  excluded: number[];
  replaces: number | null;
  isCancelled: boolean;
}

const DAY = 86_400_000;
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const MOST_PERIODS = 20_000;
// Outlook writes Windows zone names.
const WINDOWS_ZONES: Record<string, string> = {
  'China Standard Time': 'Asia/Shanghai', 'Singapore Standard Time': 'Asia/Singapore', 'Tokyo Standard Time': 'Asia/Tokyo',
  'India Standard Time': 'Asia/Kolkata', 'GMT Standard Time': 'Europe/London', 'W. Europe Standard Time': 'Europe/Berlin',
  'Romance Standard Time': 'Europe/Paris', 'Eastern Standard Time': 'America/New_York', 'Central Standard Time': 'America/Chicago',
  'Pacific Standard Time': 'America/Los_Angeles', 'AUS Eastern Standard Time': 'Australia/Sydney', 'SE Asia Standard Time': 'Asia/Bangkok',
};
const UNREAD_PARTS = ['BYWEEKNO', 'BYYEARDAY', 'BYHOUR', 'BYMINUTE', 'BYSECOND'];
// Making a formatter is slow, so there is one for each zone.
const formatters = new Map<string, Intl.DateTimeFormat>();

function offsetAt(time: number, zone: string): number {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: WINDOWS_ZONES[zone] ?? zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    formatters.set(zone, formatter);
  }
  const parts = formatter.formatToParts(time);
  const part = (type: string) => Number(parts.find(entry => entry.type === type)?.value);
  return Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second')) - Math.floor(time / 1000) * 1000;
}

function toTime({ year, month, day, hour, minute, zone }: Wall): number {
  const local = () => new Date(year, month - 1, day, hour, minute).getTime();
  if (!zone) return local();
  const asUtc = Date.UTC(year, month - 1, day, hour, minute);
  try {
    // The second pass settles the hours around a change of the clocks.
    return asUtc - offsetAt(asUtc - offsetAt(asUtc, zone), zone);
  } catch {
    return local();
  }
}

function readWall(value: string, parameters: string): Wall | null {
  const found = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})\d{2}(Z)?)?$/.exec(value);
  if (!found) return null;
  const [, year, month, day, hour = '0', minute = '0', utc] = found;
  const zone = utc ? 'UTC' : (/TZID="?([^";:]+)/.exec(parameters)?.[1] ?? '');
  return { year: Number(year), month: Number(month), day: Number(day), hour: Number(hour), minute: Number(minute), zone, isDate: found[4] === undefined };
}

function readEntry(lines: string[]): Entry | null {
  const fields = lines.map(line => /^([A-Z-]+)((?:;[^:"]*(?:"[^"]*")?)*):(.*)$/.exec(line)).filter(found => found !== null);
  const field = (name: string) => fields.find(found => found[1] === name);
  const wallOf = (name: string) => {
    const found = field(name);
    return found ? readWall(found[3]!, found[2]!) : null;
  };
  const start = wallOf('DTSTART');
  if (!start) return null;
  const end = wallOf('DTEND');
  const replaces = wallOf('RECURRENCE-ID');
  const rule = field('RRULE')?.[3];
  return {
    id: field('UID')?.[3] ?? '',
    title: (field('SUMMARY')?.[3] ?? '').replace(/\\([\\;,nN])/g, (_, next) => (next.toLowerCase() === 'n' ? ' ' : next)),
    start,
    length: end ? Math.max(toTime(end) - toTime(start), 0) : start.isDate ? DAY : 0,
    rule: rule ? Object.fromEntries(rule.split(';').map(part => part.split('='))) : null,
    excluded: fields.filter(found => found[1] === 'EXDATE').flatMap(found => found[3]!.split(',').map(value => readWall(value, found[2]!))).filter(wall => wall !== null).map(toTime),
    replaces: replaces ? toTime(replaces) : null,
    isCancelled: field('STATUS')?.[3] === 'CANCELLED',
  };
}

export function readCalendar(text: string): Entry[] | null {
  if (!text.startsWith('BEGIN:VCALENDAR')) return null;
  // A long line is folded onto the next one behind a space.
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const entries: Entry[] = [];
  let inside: string[] | null = null;
  let nested = 0;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') inside = [];
    else if (line === 'END:VEVENT') {
      const entry = inside && readEntry(inside);
      if (entry) entries.push(entry);
      inside = null;
    } else if (inside && line.startsWith('BEGIN:')) nested++;
    else if (inside && line.startsWith('END:')) nested--;
    else if (inside && nested === 0) inside.push(line);
  }
  return entries;
}

const weekdayOf = (date: number) => WEEKDAYS[new Date(date).getUTCDay()]!;

// The days of a month named by entries such as MO (every Monday), 2TU or -1FR.
function namedDays(year: number, month: number, names: string[]): number[] {
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const all = Array.from({ length }, (_, index) => Date.UTC(year, month, index + 1));
  const found = names.flatMap(name => {
    const [, nth = '', weekday = ''] = /^([+-]?\d*)([A-Z]{2})$/.exec(name) ?? [];
    const matching = all.filter(date => weekdayOf(date) === weekday);
    const chosen = nth ? matching.at(Number(nth) > 0 ? Number(nth) - 1 : Number(nth)) : null;
    return chosen === null ? matching : chosen === undefined ? [] : [chosen];
  });
  return [...new Set(found)].sort((a, b) => a - b);
}

// The days of one repeat period, as UTC midnights so that no clock change can shift them.
function daysOfPeriod(start: Wall, rule: Record<string, string>, period: number): number[] {
  const step = period * Math.max(Number(rule.INTERVAL) || 1, 1);
  const first = Date.UTC(start.year, start.month - 1, start.day);
  const byDay = rule.BYDAY?.split(',') ?? [];
  if (rule.FREQ === 'DAILY') {
    const date = first + step * DAY;
    return byDay.length === 0 || byDay.includes(weekdayOf(date)) ? [date] : [];
  }
  if (rule.FREQ === 'WEEKLY') {
    const weekStart = Math.max(WEEKDAYS.indexOf(rule.WKST ?? 'MO'), 0);
    const offset = (day: number) => (day - weekStart + 7) % 7;
    const begin = first - offset(new Date(first).getUTCDay()) * DAY + step * 7 * DAY;
    const wanted = byDay.length > 0 ? byDay : [weekdayOf(first)];
    return wanted.map(name => begin + offset(WEEKDAYS.indexOf(name)) * DAY).sort((a, b) => a - b);
  }
  const months = rule.FREQ === 'MONTHLY' ? step : rule.FREQ === 'YEARLY' ? step * 12 : null;
  if (months === null) return period === 0 ? [first] : [];
  const month = (rule.FREQ === 'YEARLY' && rule.BYMONTH ? Number(rule.BYMONTH) - 1 : start.month - 1) + months;
  if (byDay.length > 0) {
    const days = namedDays(start.year, month, byDay);
    const position = Number(rule.BYSETPOS) || 0;
    const chosen = position ? days.at(position > 0 ? position - 1 : position) : null;
    return chosen === null ? days : chosen === undefined ? [] : [chosen];
  }
  const day = Number(rule.BYMONTHDAY) || start.day;
  const length = new Date(Date.UTC(start.year, month + 1, 0)).getUTCDate();
  // A month without that date is skipped.
  return day > 0 && day <= length ? [Date.UTC(start.year, month, day)] : [];
}

function occurrences({ start, rule, length }: Entry, from: number, until: number): number[] {
  if (!rule) return [toTime(start)];
  if (UNREAD_PARTS.some(part => part in rule)) return [];
  const last = rule.UNTIL ? readWall(rule.UNTIL, '') : null;
  const stop = last ? toTime(last.isDate ? { ...last, hour: 23, minute: 59, zone: start.zone } : last) : Infinity;
  const count = Number(rule.COUNT) || Infinity;
  const firstDate = Date.UTC(start.year, start.month - 1, start.day);
  const found: number[] = [];
  let seen = 0;
  for (let period = 0; period < MOST_PERIODS && seen < count; period++) {
    for (const date of daysOfPeriod(start, rule, period)) {
      if (date < firstDate) continue;
      if (date > until + DAY || date > stop + DAY || ++seen > count) return found;
      // Long before the window it only has to be counted; applying the zone is the slow part.
      if (date + length + 2 * DAY < from) continue;
      const day = new Date(date);
      const time = toTime({ ...start, year: day.getUTCFullYear(), month: day.getUTCMonth() + 1, day: day.getUTCDate() });
      if (time <= stop && time <= until && time + length > from) found.push(time);
    }
  }
  return found;
}

export function upcoming(entries: Entry[], from: number, days: number): CalendarEvent[] {
  const until = from + days * DAY;
  const replaced = new Set(entries.filter(entry => entry.replaces !== null).map(entry => `${entry.id} ${entry.replaces}`));
  return entries
    .filter(entry => !entry.isCancelled)
    .flatMap(entry =>
      occurrences(entry, from, until)
        .filter(time => !entry.excluded.includes(time) && (entry.replaces !== null || !replaced.has(`${entry.id} ${time}`)))
        .filter(time => time <= until && time + entry.length > from)
        .map(time => ({ title: entry.title, start: time, end: time + entry.length, isAllDay: entry.start.isDate })),
    )
    .sort((first, second) => first.start - second.start);
}

// Day numbers in rows of seven starting on Monday; 0 is a day of another month.
export function monthGrid(year: number, month: number): number[] {
  const lead = (new Date(year, month - 1, 1).getDay() + 6) % 7;
  const length = new Date(year, month, 0).getDate();
  return Array.from({ length: Math.ceil((lead + length) / 7) * 7 }, (_, index) => (index < lead || index >= lead + length ? 0 : index - lead + 1));
}
