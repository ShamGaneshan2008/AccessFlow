import { doc, getDocFromServer, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { limits } from '../lib/validation';
import { transitions, visitCollection } from '../lib/visitLifecycle';
import { observeOperation } from '../lib/diagnostics';
import { auditRef, recordAudit } from './audit';
import { passRejection } from '../lib/passReference';
import { reconcileConcurrentWrite } from '../lib/transactions';

export async function readVisitFromServer(id, demo) {
  const snapshot = await getDocFromServer(doc(db, visitCollection(demo), id));
  return snapshot.exists() ? { ...snapshot.data(), id: snapshot.id } : null;
}

export async function changeVisitStatus(visit, nextStatus, user, role, reason, operationId, demo) {
  const ref = doc(db, visitCollection(demo), visit.id);
  const previousStatus = visit.status;
  const rejectionReason = reason.trim();
  if (rejectionReason.length > limits.rejectionReason) {
    throw Object.assign(new Error('The rejection reason is too long.'), { code: 'accessflow/invalid-details' });
  }
  const staleVisit = () => Object.assign(new Error('The visit has already changed.'), { code: 'accessflow/stale-visit' });
  if (!transitions[role]?.[previousStatus]?.includes(nextStatus)) throw staleVisit();
  const eventRef = auditRef(ref, nextStatus);
  function confirmPriorAttempt(event) {
    if (event?.actorId === user.uid && event.operationId === operationId && event.previousStatus === previousStatus) return;
    throw staleVisit();
  }

  await observeOperation('Visit status update', () => runTransaction(db, async transaction => {
    const existing = await transaction.get(ref);
    if (!existing.exists()) throw staleVisit();
    if (existing.get('status') !== previousStatus) {
      return confirmPriorAttempt((await transaction.get(eventRef)).data());
    }
    if (nextStatus === 'checked_in') {
      const rejection = passRejection(existing.data());
      if (rejection) throw Object.assign(new Error(rejection), { code: 'accessflow/invalid-pass' });
    }

    const update = { status: nextStatus, updatedAt: serverTimestamp() };
    if (nextStatus === 'approved' || nextStatus === 'rejected') {
      update.reviewedBy = user.uid;
      update.reviewedAt = serverTimestamp();
      update.rejectionReason = nextStatus === 'rejected' ? rejectionReason : '';
    }
    if (nextStatus === 'checked_in') update.checkedInAt = serverTimestamp();
    if (nextStatus === 'checked_out') update.checkedOutAt = serverTimestamp();
    transaction.update(ref, update);
    recordAudit(transaction, ref, user.uid, previousStatus, nextStatus, operationId);
  }, { maxAttempts: 4 }).catch(error => reconcileConcurrentWrite(error, async () => {
    const current = await getDocFromServer(ref);
    if (!current.exists() || current.get('status') === previousStatus) return null;
    return await getDocFromServer(eventRef);
  }, event => confirmPriorAttempt(event.data()))));
}
