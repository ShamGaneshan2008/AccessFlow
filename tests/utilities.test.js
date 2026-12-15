import assert from 'node:assert/strict';
import { test } from 'node:test';
import { visitsCsv } from '../src/lib/csv.js';
import { canShowPass, isUpcomingVisit, recentActivity, weeklyTraffic } from '../src/lib/visitViews.js';
import { dayKey, nextVisitTime, parseVisitTime } from '../src/lib/time.js';

test('passes require an active confirmed visit and current server records', () => {
  for (const status of ['approved', 'checked_in']) {
    assert.equal(canShowPass({ status }, false), true);
    assert.equal(canShowPass({ status }, true), false);
    assert.equal(canShowPass({ status, syncing: true }, false), false);
  }
  for (const status of ['pending', 'rejected', 'cancelled', 'checked_out']) {
    assert.equal(canShowPass({ status }, false), false);
  }
  assert.equal(canShowPass(undefined, false), false);
});

test('weekly traffic counts confirmed events on their own IST dates across a year boundary', () => {
  const now = new Date('2026-12-31T18:30:00Z');
  const days = weeklyTraffic([
    { checkedInAt: new Date('2026-12-31T18:29:59Z'), checkedOutAt: now },
    { checkedInAt: new Date('2026-12-25T18:30:00Z') },
    { checkedInAt: new Date('2026-12-25T18:29:59Z') },
    { checkedInAt: now, syncing: true },
    { checkedInAt: null },
  ], now);
  assert.equal(days.length, 7);
  assert.deepEqual(days[0], { date: '2026-12-26', arrivals: 1, departures: 0 });
  assert.deepEqual(days.at(-2), { date: '2026-12-31', arrivals: 1, departures: 0 });
  assert.deepEqual(days.at(-1), { date: '2027-01-01', arrivals: 0, departures: 1 });
  assert.ok(days.slice(1, 5).every(day => day.arrivals === 0 && day.departures === 0));
});

test('visit dates use IST and reject invalid calendar input', () => {
  assert.equal(dayKey(new Date('2026-12-14T18:30:00Z')), '2026-12-15');
  assert.equal(parseVisitTime('2027-01-01T00:00').toISOString(), '2026-12-31T18:30:00.000Z');
  for (const invalid of ['2027-02-30T12:00', '2027-13-01T12:00', '2027-01-01T25:00', '', 'invalid']) {
    assert.equal(parseVisitTime(invalid), null);
  }
});

test('the next selectable IST minute is strictly in the future, including at minute boundaries', () => {
  for (const [now, expected] of [
    ['2026-12-14T04:30:00.000Z', '2026-12-14T10:01'],
    ['2026-12-14T04:30:00.001Z', '2026-12-14T10:01'],
    ['2026-12-14T04:30:59.999Z', '2026-12-14T10:01'],
    ['2026-12-14T06:29:59.999Z', '2026-12-14T12:00'],
  ]) {
    const current = new Date(now);
    const result = nextVisitTime(current);
    assert.equal(result, expected);
    assert.ok(parseVisitTime(result).getTime() > current.getTime());
    assert.ok(parseVisitTime(result).getTime() - current.getTime() <= 60_000);
  }
});

test('IST picker minimum rolls over midnight, month, leap day and year correctly', () => {
  for (const [now, expected] of [
    ['2026-12-14T18:29:59.999Z', '2026-12-15T00:00'],
    ['2026-12-14T18:30:00.000Z', '2026-12-15T00:01'],
    ['2026-04-30T18:29:59.999Z', '2026-05-01T00:00'],
    ['2028-02-28T18:29:59.999Z', '2028-02-29T00:00'],
    ['2026-12-31T18:29:59.999Z', '2027-01-01T00:00'],
  ]) assert.equal(nextVisitTime(new Date(now)), expected);
});

test('upcoming view includes active occupancy and excludes past or terminal visits', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const tomorrow = new Date('2026-12-15T10:00:00Z');
  const yesterday = new Date('2026-12-13T10:00:00Z');
  for (const status of ['pending', 'approved']) {
    assert.equal(isUpcomingVisit({ status, scheduledAt: tomorrow }, now), true);
    assert.equal(isUpcomingVisit({ status, scheduledAt: yesterday }, now), false);
  }
  assert.equal(isUpcomingVisit({ status: 'checked_in', scheduledAt: yesterday }, now), true);
  for (const status of ['rejected', 'cancelled', 'checked_out']) {
    assert.equal(isUpcomingVisit({ status, scheduledAt: tomorrow }, now), false);
  }
});

test('recent activity preserves lifecycle events and orders actual timestamps', () => {
  const date = minute => new Date(`2026-12-14T10:${minute}:00Z`);
  const events = recentActivity([
    { id: 'a', visitorName: 'Alice', status: 'checked_out', createdAt: date('00'), reviewedAt: date('01'), checkedInAt: date('02'), checkedOutAt: date('03') },
    { id: 'b', visitorName: 'Bob', status: 'rejected', createdAt: date('00'), reviewedAt: date('04'), rejectionReason: '' },
    { id: 'c', visitorName: 'Carol', status: 'cancelled', createdAt: date('00'), updatedAt: date('05') },
  ], 4);
  assert.deepEqual(events.map(event => event.kind), ['Request cancelled', 'Request rejected', 'Checked out', 'Checked in']);
  assert.equal(events[0].visitorName, 'Carol');
  assert.equal(recentActivity([{ id: 'missing', status: 'pending' }]).length, 0);
});

test('CSV quotes delimiters, preserves Unicode and neutralizes spreadsheet formulas', () => {
  const output = visitsCsv([{ id: 'one', visitorName: '=HYPERLINK("bad")', host: '  @SUM(1)', purpose: 'Meeting, with "Team"\nNext line', organisation: 'தமிழ்' }]);
  assert.ok(output.startsWith('\uFEFF"Visit ID"'));
  assert.ok(output.includes('"\'=HYPERLINK(""bad"")"'));
  assert.ok(output.includes('"\'  @SUM(1)"'));
  assert.ok(output.includes('"Meeting, with ""Team""\nNext line"'));
  assert.ok(output.includes('தமிழ்'));
  assert.ok(output.endsWith('\r\n'));
  for (const prefix of ['+', '-', '@', '\t', '\r', '\n', ' =']) {
    assert.ok(visitsCsv([{ visitorName: prefix + 'malicious' }]).includes('"\'' + prefix + 'malicious"'));
  }
  assert.equal(visitsCsv([]).split('\r\n').length, 2);
});
