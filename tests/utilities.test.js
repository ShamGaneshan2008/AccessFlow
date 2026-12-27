import assert from 'node:assert/strict';
import { test } from 'node:test';
import { visitsCsv } from '../src/lib/csv.js';
import { canShowPass, filterVisits, isUpcomingVisit, recentActivity, weeklyTraffic } from '../src/lib/visitViews.js';
import { dayKey, nextVisitTime, parseVisitTime } from '../src/lib/time.js';
import { scheduleInsights, visitorAnalytics, visitRejectionRates } from '../src/lib/operationsInsights.js';
import { combineNotifications, visitNotifications } from '../src/lib/visitNotifications.js';
import { passCode, passRejection, readPassCode } from '../src/lib/passReference.js';
import { managerActions } from '../src/lib/visitLifecycle.js';
import { visitJourney } from '../src/lib/visitJourney.js';
import { passwordError, passwordStrength } from '../src/lib/passwords.js';
import { reconcileConcurrentWrite } from '../src/lib/transactions.js';
import { approvalEvents, confirmedVisitViews } from '../src/lib/approvalEvents.js';

test('pending local writes retain the last confirmed badge and metric state', () => {
  const before = [{ id: 'visit-a', status: 'pending', host: 'Reception', syncing: false }];
  const local = [{ id: 'visit-a', status: 'approved', host: 'Reception', syncing: true }];
  const retained = confirmedVisitViews(before, local);
  assert.equal(retained[0].status, 'pending');
  assert.equal(retained[0].syncing, true);
  assert.equal(confirmedVisitViews(retained, [{ ...local[0], syncing: false }])[0].status, 'approved');
  assert.equal(confirmedVisitViews(retained, before)[0].status, 'pending', 'A failed write restores its confirmed record');
  assert.deepEqual(confirmedVisitViews([], local), local, 'Unseen records retain pending metadata and cannot issue passes');
  assert.equal(before[0].syncing, false, 'Existing snapshots are not mutated');
});

test('approval celebrations require a confirmed transition and suppress refresh and reconnection', () => {
  const pending = [{ id: 'visit-a', status: 'pending' }];
  const approved = [{ id: 'visit-a', status: 'approved' }];
  assert.deepEqual(approvalEvents(null, approved).approved, [], 'Initial snapshot is not a new approval');
  const baseline = approvalEvents(null, pending).baseline;
  const local = approvalEvents(baseline, [{ ...approved[0], syncing: true }]);
  assert.deepEqual(local.approved, [], 'Pending local writes cannot celebrate');
  const confirmed = approvalEvents(local.baseline, approved);
  assert.deepEqual(confirmed.approved, ['visit-a']);
  assert.deepEqual(approvalEvents(confirmed.baseline, approved).approved, [], 'Repeated snapshots cannot celebrate');
  for (const state of [{ fromCache: true }, { error: 'offline' }, { loading: true }]) {
    const disconnected = approvalEvents(baseline, approved, state);
    assert.equal(disconnected.baseline, null);
    assert.deepEqual(disconnected.approved, []);
    assert.deepEqual(approvalEvents(disconnected.baseline, approved).approved, [], 'Reconnect establishes a new baseline');
  }
  assert.deepEqual(approvalEvents(baseline, [{ id: 'visit-a', status: 'rejected' }]).approved, []);
  assert.deepEqual(approvalEvents(baseline, [...pending, { id: 'visit-b', status: 'approved' }]).approved, [], 'Unobserved visits are never celebrated');
});

test('password rules reject short and mismatched new credentials and preserve whitespace', () => {
  assert.match(passwordError('short', 'short'), /between 12 and 128/);
  assert.match(passwordError('a'.repeat(129), 'a'.repeat(129)), /between 12 and 128/);
  assert.match(passwordError(' ExamplePass!42 ', 'ExamplePass!42'), /do not match/);
  assert.equal(passwordError(' ExamplePass!42 ', ' ExamplePass!42 '), '');
  assert.equal(passwordStrength('aaaaaaaaaaaa'), 'Weak');
  assert.equal(passwordStrength('LongExample!42'), 'Strong');
});

test('contention recovery does not turn unconfirmed or unauthorized writes into success', async () => {
  const denied = Object.assign(new Error('Denied'), { code: 'permission-denied' });
  const unavailable = Object.assign(new Error('Offline'), { code: 'unavailable' });
  const confirmed = async () => ({ id: 'confirmed' });
  const deniedRead = async () => { throw denied; };
  assert.equal(await reconcileConcurrentWrite(denied, confirmed, value => value.id), 'confirmed');
  await assert.rejects(reconcileConcurrentWrite(denied, deniedRead, assert.fail), error => error === denied);
  await assert.rejects(reconcileConcurrentWrite(denied, async () => null, assert.fail), error => error === denied);
  await assert.rejects(reconcileConcurrentWrite(unavailable, assert.fail, assert.fail), error => error === unavailable);
});

test('scheduling finds same-host overlaps and suggests a gap after contiguous bookings', () => {
  const now = new Date('2026-12-15T00:00:00Z');
  const visits = ['08:00', '08:15', '08:55', '09:12'].map((time, index) => ({
    id: String(index), visitorId: String(index), host: index % 2 ? ' Admissions ' : 'admissions', status: 'approved',
    scheduledAt: new Date(`2026-12-15T${time}:00Z`),
  }));
  const { conflicts } = scheduleInsights(visits, now);
  assert.deepEqual(conflicts.map(conflict => conflict.second.id), ['1', '3']);
  assert.ok(conflicts.every(conflict => conflict.alternative.toISOString() === '2026-12-15T09:42:00.000Z'));
  assert.equal(visitNotifications(visits, 'admin', now).filter(item => item.id.endsWith('_conflict')).length, 2);
});

test('analytics use actual duration and review times and withhold forecasts on sparse history', () => {
  const now = new Date('2026-12-15T18:31:00Z');
  const arrival = new Date('2026-12-14T18:30:00Z');
  const visit = { host: 'Operations', status: 'checked_out', scheduledAt: arrival,
    checkedInAt: arrival, checkedOutAt: new Date(arrival.getTime() + 60 * 60_000),
    createdAt: new Date(arrival.getTime() - 30 * 60_000), reviewedAt: new Date(arrival.getTime() - 15 * 60_000) };
  const data = visitorAnalytics([visit], now);
  assert.equal(data.days.at(-2).arrivals, 1);
  assert.equal(data.hourly[0], 1);
  assert.equal(data.weeks[0].arrivals, 1);
  assert.deepEqual(data.months[0], { month: '2026-12', arrivals: 1 });
  assert.equal(data.averageDuration, 60);
  assert.equal(data.averageApproval, 15);
  assert.deepEqual(visitRejectionRates(data), { approved: 100, rejected: 0 });
  assert.equal(data.forecast, null);
});

test('manager actions respect visit ownership and the exact end of the arrival window', () => {
  const scheduledAt = new Date('2026-12-15T08:00:00Z');
  const cutoff = scheduledAt.getTime() + 7_200_000;
  const visit = { visitorId: 'owner', scheduledAt, status: 'pending' };
  assert.deepEqual(managerActions(visit, 'owner', false, cutoff - 1), []);
  assert.deepEqual(managerActions(visit, 'owner', true, cutoff - 1), ['approved', 'rejected']);
  assert.deepEqual(managerActions(visit, 'manager', false, cutoff - 1), ['approved', 'rejected']);
  assert.deepEqual(managerActions(visit, 'manager', false, cutoff), ['rejected']);
  const approved = { ...visit, status: 'approved' };
  assert.deepEqual(managerActions(approved, 'manager', false, cutoff - 1), ['checked_in']);
  assert.deepEqual(managerActions(approved, 'manager', false, cutoff), ['expired']);
  assert.deepEqual(managerActions(approved, 'owner', false, cutoff), []);
});

test('opaque pass codes keep workspace scope and reject used or expired passes', () => {
  const id = 'ABCDEFGHIJKLMNOP1234';
  const scheduledAt = new Date('2026-12-15T08:00:00Z');
  assert.equal(readPassCode(passCode(id, true), true), id);
  assert.equal(readPassCode(passCode(id, true), false), null);
  assert.equal(readPassCode(passCode(id, false) + ':extra', false), null);
  assert.equal(passRejection({ status: 'approved', scheduledAt }, scheduledAt.getTime()), '');
  assert.match(passRejection({ status: 'approved', scheduledAt }, scheduledAt.getTime() + 7_200_000), /expired/);
  assert.match(passRejection({ status: 'checked_in' }), /already been used/);
  assert.match(passRejection({ status: 'rejected' }), /active approval/);
  assert.match(passRejection({ status: 'approved', scheduledAt: 'invalid' }), /no valid scheduled time/);
  assert.equal(readPassCode(null, false), null);
  assert.equal(readPassCode('x'.repeat(65), false), null);
});

test('timeline uses actual authorization events and only issues a pass for an approval', () => {
  const time = new Date('2026-12-15T08:00:00Z');
  const visit = { visitorId: 'visitor', createdAt: time, status: 'checked_out', reviewedAt: time, checkedInAt: time, checkedOutAt: time };
  const events = visitJourney(visit, { approved: { actorId: 'manager', occurredAt: time } });
  assert.deepEqual(events.map(event => event.key), ['pending', 'review', 'approved', 'pass', 'checked_in', 'checked_out']);
  assert.equal(events.find(event => event.key === 'pass').actorId, 'manager');
  assert.equal(visitJourney({ ...visit, status: 'rejected', checkedInAt: null, checkedOutAt: null }).some(event => event.key === 'pass'), false);
});

test('scheduling honors the expected visit duration and retains previously recorded alerts', () => {
  const now = new Date('2026-12-15T08:00:00Z');
  const inside = { id: 'inside', host: 'Operations', status: 'checked_in', expectedMinutes: 20, checkedInAt: new Date(now - 30 * 60_000) };
  const overdue = visitNotifications([inside], 'admin', now).find(item => item.type === 'overdue');
  assert.ok(overdue);
  const done = { ...inside, status: 'checked_out', checkedOutAt: now };
  const items = combineNotifications([done], visitNotifications([done], 'admin', now), [{ ...overdue, recordedAt: now }], 'admin');
  assert.ok(items.some(item => item.type === 'overdue'));
  assert.ok(items.some(item => item.type === 'checked_out'));
});

test('the moving average reports actual holdout error without using the partial current day', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const history = Array.from({ length: 42 }, (_, index) => ({ host: 'School', checkedInAt: new Date(now.getTime() - (index + 1) * 86_400_000) }));
  assert.deepEqual(visitorAnalytics([...history, { host: 'School', checkedInAt: now }], now).forecast,
    { error: 0, baselineError: 0, nextDay: 1 });
});

test('notification identifiers stay stable when visit timestamps or state change', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const visit = { id: 'visit', host: 'School', status: 'approved', createdAt: now, reviewedAt: now,
    scheduledAt: new Date(now.getTime() + 360_000) };
  const ids = role => visitNotifications([visit, visit], role, now).map(item => item.id).sort();
  assert.deepEqual(ids('visitor'), ['visit_decision', 'visit_submitted', 'visit_upcoming']);
  visit.status = 'checked_in';
  assert.deepEqual(ids('visitor'), ['visit_decision', 'visit_submitted']);
  assert.deepEqual(ids('admin'), []);
});

test('passes require an active confirmed visit and current server records', () => {
  const scheduledAt = new Date(Date.now() + 60_000);
  for (const status of ['approved', 'checked_in']) {
    assert.equal(canShowPass({ status, scheduledAt }, false), true);
    assert.equal(canShowPass({ status }, true), false);
    assert.equal(canShowPass({ status, syncing: true }, false), false);
  }
  for (const status of ['pending', 'rejected', 'cancelled', 'checked_out']) {
    assert.equal(canShowPass({ status }, false), false);
  }
  assert.equal(canShowPass(undefined, false), false);
  assert.equal(canShowPass({ status: 'approved' }, false), false);
});

test('conflict recommendations preserve the earliest fitting gap across separate occupied blocks', () => {
  const now = new Date('2026-12-15T00:00:00Z');
  const visits = [
    ['a', '08:00', 60], ['b', '08:05', 15], ['c', '08:10', 45], ['d', '09:20', 15],
    ['e', '10:30', 30],
  ].map(([id, clock, expectedMinutes]) => ({
    id, visitorId: id, host: 'Testing', status: 'approved', expectedMinutes,
    scheduledAt: new Date(`2026-12-15T${clock}:00Z`),
  }));
  const { conflicts } = scheduleInsights(visits, now);
  assert.deepEqual(conflicts.map(({ second, alternative }) => [second.id, alternative.toISOString()]), [
    ['b', '2026-12-15T09:00:00.000Z'], ['c', '2026-12-15T09:35:00.000Z'],
  ]);
  assert.deepEqual(filterVisits([{ id: 'known', host: 42 }], '', '', 'missing'), []);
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
