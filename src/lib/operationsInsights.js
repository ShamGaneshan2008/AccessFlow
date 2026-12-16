import { asDate, dayKey } from './time.js';
import { approvalExpired } from './visitLifecycle.js';

const minute = 60_000;
const day = 1_440 * minute;
const appointmentLength = visit => (visit.expectedMinutes ?? 30) * minute;
export const expectedStay = visit => (visit.expectedMinutes ?? 120) * minute;
const mean = values => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
const hostKey = host => (host ?? '').trim().toLowerCase();

export function scheduleInsights(visits, now) {
  const current = now.getTime();
  const byHost = new Map();
  const slots = new Map();
  const duplicates = [];
  const overdue = [];
  const pending = [];
  const conflicts = [];
  for (const visit of visits) {
    const scheduled = asDate(visit.scheduledAt)?.getTime();
    const entered = asDate(visit.checkedInAt)?.getTime();
    const created = asDate(visit.createdAt)?.getTime();
    if (visit.status === 'checked_in' && entered != null && current - entered >= expectedStay(visit)) overdue.push(visit);
    if (visit.status === 'pending' && ((created != null && current - created >= day) || (scheduled != null && scheduled <= current))) pending.push(visit);
    if (scheduled == null) continue;
    const slot = `${visit.visitorId}:${Math.floor(scheduled / minute)}`;
    if (slots.has(slot)) duplicates.push(visit);
    else slots.set(slot, visit.id);
    if (scheduled >= current && ['pending', 'approved'].includes(visit.status)) {
      const host = hostKey(visit.host);
      const bookings = byHost.get(host) ?? [];
      bookings.push({ scheduled, end: scheduled + appointmentLength(visit), visit });
      byHost.set(host, bookings);
    }
  }

  for (const bookings of byHost.values()) {
    bookings.sort((a, b) => a.scheduled - b.scheduled);
    let covering = bookings[0];
    for (let index = 1; index < bookings.length; index++) {
      const next = bookings[index];
      if (next.scheduled < covering.end) {
        let available = Math.max(covering.end, next.end);
        const duration = appointmentLength(next.visit);
        for (const booking of bookings.slice(index + 1)) {
          if (available + duration <= booking.scheduled) break;
          available = Math.max(available, booking.end);
        }
        conflicts.push({ first: covering.visit, second: next.visit, alternative: new Date(available) });
      }
      if (next.end > covering.end) covering = next;
    }
  }
  return { conflicts, duplicates, overdue, pending };
}

const hourFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' });

export function visitorAnalytics(visits, now) {
  const midnight = new Date(`${dayKey(now)}T00:00:00+05:30`).getTime();
  const days = Array.from({ length: 90 }, (_, index) => ({ date: dayKey(new Date(midnight - (89 - index) * day)), arrivals: 0 }));
  const dayLookup = new Map(days.map(bucket => [bucket.date, bucket]));
  const hourly = Array(24).fill(0);
  const departments = new Map();
  const durations = [];
  const turnaround = [];
  let cancellations = 0;
  let noShows = 0;
  let awaitingExpiry = 0;
  let occupancy = 0;
  let approved = 0;
  let rejected = 0;
  let oldest = Infinity;
  for (const visit of visits) {
    if (visit.syncing) continue;
    const arrived = asDate(visit.checkedInAt);
    const departed = asDate(visit.checkedOutAt);
    const created = asDate(visit.createdAt);
    const reviewed = asDate(visit.reviewedAt);
    const scheduled = dayLookup.get(dayKey(visit.scheduledAt));
    if (visit.status === 'checked_in') occupancy++;
    if (scheduled && visit.status === 'cancelled') cancellations++;
    if (scheduled && visit.status === 'expired') noShows++;
    if (scheduled && visit.status === 'approved' && approvalExpired(visit.scheduledAt, now.getTime())) awaitingExpiry++;
    if (reviewed && reviewed <= now && dayLookup.has(dayKey(reviewed))) {
      if (visit.status === 'rejected') rejected++;
      else approved++;
      if (created && reviewed >= created) turnaround.push((reviewed - created) / minute);
    }
    const bucket = dayLookup.get(dayKey(arrived));
    if (!arrived || arrived.getTime() > now.getTime() || !bucket) continue;
    oldest = Math.min(oldest, arrived.getTime());
    bucket.arrivals++;
    hourly[Number(hourFormat.format(arrived))]++;
    const key = hostKey(visit.host);
    const department = departments.get(key) ?? { label: visit.host?.trim() || 'Unspecified', arrivals: 0 };
    department.arrivals++;
    departments.set(key, department);
    if (departed && departed >= arrived) durations.push((departed - arrived) / minute);
  }
  const completedDays = days.slice(0, -1);
  const holdoutStart = completedDays.length - 7;
  const history = completedDays.slice(-35);
  let forecast = null;
  if (oldest < midnight - 34 * day && history.filter(bucket => bucket.arrivals > 0).length >= 14) {
    const holdout = completedDays.slice(holdoutStart);
    const errors = holdout.map(({ arrivals }, index) => {
      const position = holdoutStart + index;
      const prediction = mean(completedDays.slice(position - 7, position).map(bucket => bucket.arrivals));
      return { model: Math.abs(arrivals - prediction), baseline: Math.abs(arrivals - completedDays[position - 1].arrivals) };
    });
    const error = mean(errors.map(entry => entry.model));
    const baselineError = mean(errors.map(entry => entry.baseline));
    forecast = { error, baselineError, nextDay: error <= baselineError ? mean(holdout.map(bucket => bucket.arrivals)) : null };
  }
  const weeks = Array.from({ length: 4 }, (_, index) => {
    const end = days.length - index * 7;
    const week = days.slice(end - 7, end);
    return { start: week[0].date, end: week.at(-1).date, arrivals: week.reduce((sum, bucket) => sum + bucket.arrivals, 0) };
  });
  const months = new Map();
  for (const bucket of days) {
    const month = bucket.date.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + bucket.arrivals);
  }
  return { days, weeks, months: Array.from(months, ([month, arrivals]) => ({ month, arrivals })).reverse(),
    hourly, departments: [...departments.values()].sort((a, b) => b.arrivals - a.arrivals),
    averageDuration: mean(durations), averageApproval: mean(turnaround), occupancy, approved, rejected, cancellations, noShows, awaitingExpiry, forecast };
}

export function visitRejectionRates({ approved, rejected }) {
  const reviewed = approved + rejected;
  return reviewed ? { approved: Math.round(100 * approved / reviewed), rejected: Math.round(100 * rejected / reviewed) } : null;
}
