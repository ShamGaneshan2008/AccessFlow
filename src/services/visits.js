import {
  Timestamp, collection, doc, documentId, getDocFromServer, onSnapshot, query, runTransaction, serverTimestamp, where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { asDate, dayKey } from '../lib/time';
import { visitFields } from '../lib/validation';
import { observeOperation } from '../lib/diagnostics';
import { recordAudit } from './audit';
import { visitCollection } from '../lib/visitLifecycle';
import { reconcileConcurrentWrite } from '../lib/transactions';

export { limits } from '../lib/validation';
export { statusLabels } from '../lib/visitLifecycle';

export function subscribeVisits(uid, role, demo, reference, onData, onError) {
  const visits = collection(db, visitCollection(demo));
  const constraints = role === 'admin' && !demo ? [] : [where('visitorId', '==', uid)];
  if (reference) constraints.push(where(documentId(), '==', reference));
  const records = query(visits, ...constraints);
  return onSnapshot(records, { includeMetadataChanges: true }, snapshot => {
    const entries = snapshot.docs.map(entry => ({
      ...entry.data({ serverTimestamps: 'estimate' }),
      id: entry.id,
      syncing: entry.metadata.hasPendingWrites,
    }));
    entries.sort((one, two) => {
      const a = asDate(one.createdAt)?.getTime() ?? 0;
      const b = asDate(two.createdAt)?.getTime() ?? 0;
      return b - a || one.id.localeCompare(two.id);
    });
    onData(entries, snapshot.metadata.fromCache);
  }, onError);
}

export function subscribePendingCount(onCount) {
  const pending = query(collection(db, visitCollection(false)), where('status', '==', 'pending'));
  return onSnapshot(pending, { includeMetadataChanges: true }, snapshot => {
    onCount(snapshot.metadata.fromCache ? null : snapshot.size);
  }, () => onCount(null));
}

export function createVisit(uid, values, demo) {
  const fields = visitFields(values);
  const millis = asDate(values.scheduledAt)?.getTime();
  if (!Number.isFinite(millis) || millis <= Date.now() || millis % 60_000 !== 0) {
    throw Object.assign(new Error('Choose a future visit minute.'), { code: 'accessflow/invalid-details' });
  }
  const slot = doc(db, demo ? 'demoVisitSlots' : 'visitSlots', uid, 'minutes', String(millis));
  const visits = collection(db, visitCollection(demo));
  const ref = doc(visits);
  const operationId = crypto.randomUUID();
  function confirmDuplicate(previous) {
    if (previous?.exists() && Object.entries(fields).every(([field, value]) =>
      (previous.get(field) ?? (field === 'expectedMinutes' ? 30 : undefined)) === value)) {
      return { reused: true };
    }
    throw Object.assign(new Error('This minute already has a request.'), { code: 'accessflow/duplicate-slot' });
  }
  return observeOperation('Visit submission', () => runTransaction(db, async transaction => {
    const reservation = await transaction.get(slot);
    if (reservation.exists()) {
      const previous = await transaction.get(doc(visits, reservation.get('visitId')));
      return confirmDuplicate(previous);
    }
    transaction.set(ref, {
      schemaVersion: 2,
      visitorId: uid,
      ...fields,
      scheduledAt: Timestamp.fromMillis(millis),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      reviewedBy: null,
      reviewedAt: null,
      rejectionReason: '',
      checkedInAt: null,
      checkedOutAt: null,
    });
    transaction.set(slot, { visitId: ref.id });
    recordAudit(transaction, ref, uid, null, 'pending', operationId);
    return { reused: false };
  }, { maxAttempts: 4 }).catch(error => reconcileConcurrentWrite(error, async () => {
    const reservation = await getDocFromServer(slot);
    if (!reservation.exists()) return null;
    const previous = await getDocFromServer(doc(visits, reservation.get('visitId')));
    return previous.exists() ? previous : null;
  }, confirmDuplicate)));
}

export function visitMetrics(visits, today) {
  return visits.reduce((metrics, visit) => {
    if (dayKey(visit.scheduledAt) === today) metrics.requested++;
    if (visit.status === 'pending') metrics.pending++;
    if (visit.status === 'checked_in') metrics.inside++;
    if (visit.status === 'checked_out' && dayKey(visit.checkedOutAt) === today) metrics.completed++;
    return metrics;
  }, { requested: 0, pending: 0, inside: 0, completed: 0 });
}
