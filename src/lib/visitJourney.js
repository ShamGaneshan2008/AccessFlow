import { asDate } from './time.js';

export function visitJourney(visit, audit = {}) {
  const events = [];
  function add(key, label, time, actorId, by) {
    const timestamp = asDate(time);
    if (timestamp) events.push({ key, label, time: timestamp, actorId, by });
  }
  add('pending', 'Request submitted', audit.pending?.occurredAt ?? visit.createdAt, audit.pending?.actorId ?? visit.visitorId, 'Visitor');
  const decision = audit.rejected || visit.status === 'rejected' ? 'rejected' : 'approved';
  const review = audit[decision]?.occurredAt ?? visit.reviewedAt;
  const reviewer = audit[decision]?.actorId ?? visit.reviewedBy;
  add('review', 'Request reviewed', review, reviewer, 'Visitor Manager');
  add(decision, decision === 'approved' ? 'Request approved' : 'Request rejected', review, reviewer, 'Visitor Manager');
  if (decision === 'approved') add('pass', 'Digital pass issued', review, reviewer, 'Visitor Manager');
  add('checked_in', 'Visitor checked in', audit.checked_in?.occurredAt ?? visit.checkedInAt, audit.checked_in?.actorId, 'Visitor Manager');
  add('checked_out', 'Visitor checked out', audit.checked_out?.occurredAt ?? visit.checkedOutAt, audit.checked_out?.actorId, 'Visitor Manager');
  for (const [status, label, by] of [['cancelled', 'Request cancelled', 'Visitor'], ['expired', 'Approval marked expired', 'Visitor Manager']]) {
    if (visit.status === status) add(status, label, audit[status]?.occurredAt ?? visit.updatedAt, audit[status]?.actorId, by);
  }
  return events.sort((left, right) => left.time - right.time);
}
