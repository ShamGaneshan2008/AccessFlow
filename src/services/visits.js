import {
  Timestamp, addDoc, collection, doc, onSnapshot, query, runTransaction, serverTimestamp, where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { asDate, dayKey } from '../lib/time';

export const statusLabels = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  checked_in: 'Checked in',
  checked_out: 'Checked out',
};

const lifecycle = {
  approved: 'pending',
  rejected: 'pending',
  cancelled: 'pending',
  checked_in: 'approved',
  checked_out: 'checked_in',
};

export const limits = {
  displayName: 100,
  visitorName: 100,
  contactNumber: 40,
  organisation: 120,
  host: 120,
  purpose: 500,
  rejectionReason: 300,
};

export function subscribeVisits(uid, role, onData, onError) {
  const visits = collection(db, 'visits');
  const records = role === 'admin' ? visits : query(visits, where('visitorId', '==', uid));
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

export function createVisit(uid, values) {
  return addDoc(collection(db, 'visits'), {
    visitorId: uid,
    visitorName: values.visitorName.trim(),
    contactNumber: values.contactNumber.trim(),
    organisation: values.organisation.trim(),
    host: values.host.trim(),
    purpose: values.purpose.trim(),
    scheduledAt: Timestamp.fromDate(values.scheduledAt),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    reviewedBy: null,
    reviewedAt: null,
    rejectionReason: '',
    checkedInAt: null,
    checkedOutAt: null,
  });
}

export function changeVisitStatus(id, nextStatus, user, reason = '') {
  if (!Object.hasOwn(lifecycle, nextStatus)) throw new Error('Invalid visit action.');
  const ref = doc(db, 'visits', id);
  return runTransaction(db, async transaction => {
    const existing = await transaction.get(ref);
    if (!existing.exists() || existing.data().status !== lifecycle[nextStatus]) {
      throw new Error('This request has already changed. Close this dialog and review its latest status.');
    }
    const update = { status: nextStatus, updatedAt: serverTimestamp() };
    if (nextStatus === 'approved' || nextStatus === 'rejected') {
      update.reviewedBy = user.uid;
      update.reviewedAt = serverTimestamp();
      if (nextStatus === 'rejected') update.rejectionReason = reason.trim();
    } else if (nextStatus === 'checked_in') {
      update.checkedInAt = serverTimestamp();
    } else if (nextStatus === 'checked_out') {
      update.checkedOutAt = serverTimestamp();
    }
    transaction.update(ref, update);
  });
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

export function filterVisits(visits, status, date, search) {
  const searchText = search.trim();
  const term = searchText.toLocaleLowerCase('en-IN');
  return visits.filter(visit =>
    (!status || visit.status === status) &&
    (!date || dayKey(visit.scheduledAt) === date) &&
    (!term || visit.id === searchText || [visit.visitorName, visit.host, visit.purpose]
      .some(value => value?.toLocaleLowerCase('en-IN').includes(term))),
  );
}
