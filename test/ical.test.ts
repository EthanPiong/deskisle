import assert from 'node:assert/strict';
import { test } from 'node:test';
import { monthGrid, readCalendar, upcoming } from '../source/ical.ts';

const calendar = (...events: string[][]) => ['BEGIN:VCALENDAR', ...events.flatMap(lines => ['BEGIN:VEVENT', ...lines, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
const list = (text: string, from = '2027-01-01T00:00:00Z', days = 14) => upcoming(readCalendar(text)!, Date.parse(from), days).map(event => [new Date(event.start).toISOString().slice(0, 16), event.title]);

test('single events in UTC and in a time zone, with folded and escaped titles', () => {
  const text = calendar(['UID:1', 'DTSTART:20270105T090000Z', 'DTEND:20270105T100000Z', 'SUMMARY:Plan\\, review and', '  retro'], ['UID:2', 'DTSTART;TZID=Asia/Kuala_Lumpur:20270104T090000', 'SUMMARY:Stand up']);
  assert.deepEqual(list(text), [['2027-01-04T01:00', 'Stand up'], ['2027-01-05T09:00', 'Plan, review and retro']]);
});

test('an event still running is listed and a finished or cancelled one is not', () => {
  const text = calendar(['UID:1', 'DTSTART:20261231T230000Z', 'DTEND:20270101T010000Z', 'SUMMARY:running'], ['UID:2', 'DTSTART:20261231T100000Z', 'DTEND:20261231T110000Z', 'SUMMARY:over'], ['UID:3', 'DTSTART:20270102T100000Z', 'STATUS:CANCELLED', 'SUMMARY:off']);
  assert.deepEqual(list(text), [['2026-12-31T23:00', 'running']]);
});

test('weekly days, exceptions and a moved occurrence', () => {
  const text = calendar(
    ['UID:w', 'DTSTART:20261228T090000Z', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'EXDATE:20270106T090000Z', 'SUMMARY:sync'],
    ['UID:w', 'RECURRENCE-ID:20270111T090000Z', 'DTSTART:20270111T150000Z', 'SUMMARY:sync moved'],
  );
  assert.deepEqual(list(text), [['2027-01-04T09:00', 'sync'], ['2027-01-11T15:00', 'sync moved'], ['2027-01-13T09:00', 'sync']]);
});

test('count, until and interval end or thin a series', () => {
  const series = (rule: string) => list(calendar(['UID:r', 'DTSTART:20270101T080000Z', `RRULE:${rule}`, 'SUMMARY:x'])).map(([start]) => start!.slice(8, 10));
  assert.deepEqual(series('FREQ=DAILY;COUNT=3'), ['01', '02', '03']);
  assert.deepEqual(series('FREQ=DAILY;UNTIL=20270102T080000Z'), ['01', '02']);
  assert.deepEqual(series('FREQ=DAILY;INTERVAL=5'), ['01', '06', '11']);
  assert.deepEqual(series('FREQ=WEEKLY;INTERVAL=2'), ['01']);
});

test('monthly and yearly rules', () => {
  const starts = (start: string, rule: string, from: string) => list(calendar(['UID:m', `DTSTART:${start}`, `RRULE:${rule}`, 'SUMMARY:x']), from, 40).map(([at]) => at!.slice(0, 10));
  assert.deepEqual(starts('20260112T080000Z', 'FREQ=MONTHLY;BYDAY=2TU', '2027-01-01T00:00:00Z'), ['2027-01-12', '2027-02-09']);
  assert.deepEqual(starts('20260131T080000Z', 'FREQ=MONTHLY', '2027-01-01T00:00:00Z'), ['2027-01-31']);
  assert.deepEqual(starts('20200105T080000Z', 'FREQ=YEARLY', '2027-01-01T00:00:00Z'), ['2027-01-05']);
});

test('a series keeps its local time across daylight saving', () => {
  const text = calendar(['UID:d', 'DTSTART;TZID=Europe/London:20270322T090000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:x']);
  assert.deepEqual(list(text, '2027-03-20T00:00:00Z').map(([start]) => start), ['2027-03-22T09:00', '2027-03-29T08:00']);
});

test('all-day events are marked and text that is no calendar is refused', () => {
  const [event] = upcoming(readCalendar(calendar(['UID:a', 'DTSTART;VALUE=DATE:20270103', 'SUMMARY:holiday']))!, Date.parse('2027-01-01T00:00:00Z'), 14);
  assert.equal(event!.isAllDay, true);
  assert.equal(new Date(event!.start).getDate(), 3);
  assert.equal(readCalendar('<html>'), null);
  assert.equal(readCalendar('{"configured":false}'), null);
});

test('the month grid starts on Monday and pads the other months', () => {
  const grid = monthGrid(2027, 1);
  assert.equal(grid.length % 7, 0);
  assert.deepEqual(grid.slice(0, 5), [0, 0, 0, 0, 1]);
  assert.equal(Math.max(...grid), 31);
});

const starts = (start: string, rule: string, days = 40) =>
  list(calendar(['UID:r', `DTSTART:${start}`, `RRULE:${rule}`, 'SUMMARY:x']), '2027-01-01T00:00:00Z', days).map(([at]) => at!.slice(5, 10));

test('rules that limit or pick days', () => {
  assert.deepEqual(starts('20270101T090000Z', 'FREQ=DAILY;BYDAY=MO,FR', 10), ['01-01', '01-04', '01-08']);
  assert.deepEqual(starts('20270103T090000Z', 'FREQ=WEEKLY;INTERVAL=2;WKST=SU;BYDAY=SU,MO', 17), ['01-03', '01-04', '01-17']);
  assert.deepEqual(starts('20260113T090000Z', 'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2'), ['01-12', '02-09']);
  assert.deepEqual(starts('20260105T090000Z', 'FREQ=MONTHLY;BYDAY=+1MO'), ['01-04', '02-01']);
  assert.deepEqual(starts('20261126T090000Z', 'FREQ=YEARLY;BYMONTH=1;BYDAY=4TH'), ['01-28']);
  // A rule that cannot be read is left out rather than shown on wrong days.
  assert.deepEqual(starts('20270101T090000Z', 'FREQ=YEARLY;BYWEEKNO=1'), []);
});

test('Windows zone names from Outlook are understood', () => {
  assert.deepEqual(list(calendar(['UID:z', 'DTSTART;TZID=China Standard Time:20270104T090000', 'SUMMARY:x'])), [['2027-01-04T01:00', 'x']]);
});

test('many long-running series are worked out quickly', () => {
  const events = Array.from({ length: 100 }, (_, index) => [`UID:${index}`, 'DTSTART;TZID=Europe/London:20200106T090000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:x']);
  const before = performance.now();
  assert.equal(list(calendar(...events)).length, 200);
  assert.ok(performance.now() - before < 700);
});
