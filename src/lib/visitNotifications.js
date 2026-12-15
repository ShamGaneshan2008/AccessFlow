import { scheduleInsights } from './operationsInsights.js';
import { asDate } from './time.js';

export function visitNotifications(visits, role, now) {
  const notifications = new Map();
  function add(visit, type, title, timestamp) {
    const time = asDate(timestamp);
    if (!time) return;
    const id = `${visit.id}_${type}`;
    notifications.set(id, { id, visitId: visit.id, title, time, host: visit.host });
  }
  for (const visit of visits) {
    if (visit.syncing) continue;
    if (role === 'visitor') {
      add(visit, 'submitted', 'Visit request submitted', visit.createdAt);
      if (visit.reviewedAt) add(visit, 'decision', visit.status === 'rejected' ? 'Request rejected' : 'Request approved', visit.reviewedAt);
      const until = (asDate(visit.scheduledAt)?.getTime() ?? 0) - now.getTime();
      if (visit.status === 'approved' && until >= 0 && until <= 86_400_000) add(visit, 'upcoming', 'Visit scheduled within 24 hours', visit.scheduledAt);
    } else if (visit.status === 'pending') {
      add(visit, 'pending', 'Request waiting for review', visit.createdAt);
    }
  }
  if (role === 'admin') {
    const { overdue, conflicts } = scheduleInsights(visits.filter(visit => !visit.syncing), now);
    for (const visit of overdue) add(visit, 'overdue', 'Visitor has been checked in for at least two hours', visit.checkedInAt);
    for (const { second } of conflicts) add(second, 'conflict', 'Overlapping appointments for this host', second.scheduledAt);
  }
  return Array.from(notifications.values()).sort((one, two) => two.time - one.time || one.id.localeCompare(two.id));
}
