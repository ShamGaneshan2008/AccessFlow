import { expectedStay, scheduleInsights } from './operationsInsights.js';
import { asDate } from './time.js';

const alertTitles = {
  upcoming: 'Visit scheduled within 24 hours',
  overdue: 'Visitor has exceeded the expected visit duration',
  review_overdue: 'Visit request is overdue for review',
  conflict: 'Overlapping appointments for this host',
};

export function visitNotifications(visits, role, now) {
  const notifications = new Map();
  function add(visit, type, title, timestamp, relatedId = null) {
    const time = asDate(timestamp);
    if (!time) return;
    const id = `${visit.id}_${type}`;
    notifications.set(id, { id, visitId: visit.id, type, title, time, host: visit.host, relatedId });
  }
  for (const visit of visits) {
    if (visit.syncing) continue;
    if (role === 'visitor') {
      add(visit, 'submitted', 'Visit request submitted', visit.createdAt);
      if (visit.reviewedAt) add(visit, 'decision', visit.status === 'rejected' ? 'Request rejected' : 'Request approved', visit.reviewedAt);
      const until = (asDate(visit.scheduledAt)?.getTime() ?? 0) - now.getTime();
      if (visit.status === 'approved' && until >= 0 && until <= 86_400_000) add(visit, 'upcoming', alertTitles.upcoming, visit.scheduledAt);
    } else if (visit.status === 'pending') {
      add(visit, 'pending', 'Request waiting for review', visit.createdAt);
    }
    add(visit, 'checked_in', 'Visitor checked in', visit.checkedInAt);
    add(visit, 'checked_out', 'Visitor checked out', visit.checkedOutAt);
  }
  if (role === 'admin') {
    const { overdue, conflicts, pending } = scheduleInsights(visits.filter(visit => !visit.syncing), now);
    for (const visit of overdue) add(visit, 'overdue', alertTitles.overdue, new Date(asDate(visit.checkedInAt).getTime() + expectedStay(visit)));
    for (const visit of pending) add(visit, 'review_overdue', alertTitles.review_overdue, now);
    for (const { first, second } of conflicts) add(second, 'conflict', alertTitles.conflict, second.scheduledAt, first.id);
  }
  return Array.from(notifications.values()).sort((one, two) => two.time - one.time || one.id.localeCompare(two.id));
}

export const isVisitAlert = item => Object.hasOwn(alertTitles, item.type);

export function combineNotifications(visits, events, recorded, role) {
  const byVisit = new Map(visits.map(visit => [visit.id, visit]));
  const items = new Map(events.map(item => [item.id, item]));
  for (const alert of recorded) {
    if (items.has(alert.id) || !isVisitAlert(alert) || (alert.type === 'upcoming') !== (role === 'visitor')) continue;
    const visit = byVisit.get(alert.visitId);
    const time = asDate(alert.recordedAt);
    if (visit && time) items.set(alert.id, { ...alert, title: alertTitles[alert.type], host: visit.host, time });
  }
  return [...items.values()].sort((left, right) => right.time - left.time || left.id.localeCompare(right.id));
}
