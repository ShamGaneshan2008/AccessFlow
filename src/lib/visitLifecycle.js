export const statusLabels = {
  pending: 'Pending', approved: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled',
  checked_in: 'Checked in', checked_out: 'Checked out', expired: 'Expired',
};

export const approvalGraceMs = 2 * 60 * 60 * 1000;
export const visitCollection = demo => demo ? 'demoVisits' : 'visits';

export const transitions = {
  visitor: { pending: ['cancelled'], approved: ['cancelled'] },
  admin: { pending: ['approved', 'rejected'], approved: ['checked_in', 'expired'], checked_in: ['checked_out'] },
};

export function approvalExpired(scheduledAt, now = Date.now()) {
  const scheduled = scheduledAt?.toMillis?.() ?? scheduledAt?.getTime?.();
  return Number.isFinite(scheduled) && now >= scheduled + approvalGraceMs;
}

export function requiresAnotherManager(visit, uid, demo) {
  return !demo && visit.visitorId === uid;
}

export function managerActions(visit, uid, demo, now) {
  if (requiresAnotherManager(visit, uid, demo)) return [];
  const expired = approvalExpired(visit.scheduledAt, now);
  if (visit.status === 'pending' && expired) return ['rejected'];
  if (visit.status === 'approved') return [expired ? 'expired' : 'checked_in'];
  return transitions.admin[visit.status] ?? [];
}
