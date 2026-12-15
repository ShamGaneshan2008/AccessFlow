import { asDate, dayKey } from './time.js';
import { approvalExpired } from './visitLifecycle.js';

const dayMilliseconds = 86_400_000;

export function canShowPass(visit, fromCache) {
  return Boolean(visit && !fromCache && !visit.syncing && (visit.status === 'checked_in'
    || (visit.status === 'approved' && !approvalExpired(visit.scheduledAt))));
}

export function weeklyTraffic(visits, now) {
  const midnight = new Date(`${dayKey(now)}T00:00:00+05:30`).getTime();
  const days = Array.from({ length: 7 }, (_, index) => ({
    date: dayKey(new Date(midnight - (6 - index) * dayMilliseconds)), arrivals: 0, departures: 0,
  }));
  const byDate = new Map(days.map(day => [day.date, day]));
  for (const visit of visits) {
    if (visit.syncing) continue;
    const arrival = byDate.get(dayKey(visit.checkedInAt));
    const departure = byDate.get(dayKey(visit.checkedOutAt));
    if (arrival) arrival.arrivals++;
    if (departure) departure.departures++;
  }
  return days;
}

export function isUpcomingVisit(visit, now) {
  if (visit.status === 'checked_in') return true;
  return ['pending', 'approved'].includes(visit.status)
    && (asDate(visit.scheduledAt)?.getTime() ?? 0) >= now.getTime();
}

export function recentActivity(visits, limit = 5) {
  const events = visits.flatMap(visit => [
    { kind: 'Requested a visit', time: visit.createdAt },
    ...(visit.reviewedAt ? [{ kind: visit.status === 'rejected' ? 'Request rejected' : 'Request approved', time: visit.reviewedAt }] : []),
    ...(visit.checkedInAt ? [{ kind: 'Checked in', time: visit.checkedInAt }] : []),
    ...(visit.checkedOutAt ? [{ kind: 'Checked out', time: visit.checkedOutAt }] : []),
    ...(visit.status === 'cancelled' ? [{ kind: 'Request cancelled', time: visit.updatedAt }] : []),
    ...(visit.status === 'expired' ? [{ kind: 'Approval expired', time: visit.updatedAt }] : []),
  ].map(event => ({ ...event, id: `${visit.id}:${event.kind}`, visitorName: visit.visitorName, host: visit.host })));
  return events.filter(event => asDate(event.time))
    .sort((a, b) => asDate(b.time).getTime() - asDate(a.time).getTime() || a.id.localeCompare(b.id))
    .slice(0, limit);
}
