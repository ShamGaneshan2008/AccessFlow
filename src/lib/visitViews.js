import { asDate } from './time.js';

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
  ].map(event => ({ ...event, id: `${visit.id}:${event.kind}`, visitorName: visit.visitorName, host: visit.host })));
  return events.filter(event => asDate(event.time))
    .sort((a, b) => asDate(b.time).getTime() - asDate(a.time).getTime() || a.id.localeCompare(b.id))
    .slice(0, limit);
}
