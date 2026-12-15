import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { limits } from '../lib/validation';
import { transitions } from '../lib/visitLifecycle';
import { observeOperation } from '../lib/diagnostics';
import { auditRef, recordAudit } from './audit';

export async function changeVisitStatus(id, nextStatus, user, reason, operationId) {
  const ref = doc(db, 'visits', id);
  const rejectionReason = reason.trim();
  if (rejectionReason.length > limits.rejectionReason) {
    throw Object.assign(new Error('The rejection reason is too long.'), { code: 'accessflow/invalid-details' });
  }
  await observeOperation('Visit status update', () => runTransaction(db, async transaction => {
    const existing = await transaction.get(ref);
    const visit = existing.data();
    if (visit && visit.status !== nextStatus &&
        (transitions.visitor[visit.status]?.includes(nextStatus) || transitions.admin[visit.status]?.includes(nextStatus))) {
      const update = { status: nextStatus, updatedAt: serverTimestamp() };
      if (nextStatus === 'approved' || nextStatus === 'rejected') {
        update.reviewedBy = user.uid;
        update.reviewedAt = serverTimestamp();
        if (nextStatus === 'rejected') update.rejectionReason = rejectionReason;
      }
      if (nextStatus === 'checked_in') update.checkedInAt = serverTimestamp();
      if (nextStatus === 'checked_out') update.checkedOutAt = serverTimestamp();
      transaction.update(ref, update);
      recordAudit(transaction, ref, user.uid, visit.status, nextStatus, operationId);
      return;
    }
    if (visit && Object.values(transitions).some(states => Object.values(states).some(targets => targets.includes(nextStatus)))) {
      const event = (await transaction.get(auditRef(ref, nextStatus))).data();
      if (event?.actorId === user.uid && event.operationId === operationId) return;
    }
    throw Object.assign(new Error('The visit has already changed.'), { code: 'accessflow/stale-visit' });
  }, { maxAttempts: 4 }));
}
