import { collection, doc, limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

const readCollection = (uid, demo) => collection(db, demo ? 'demoWorkspaces' : 'users', uid, 'notificationReads');
const alertCollection = (uid, demo) => collection(db, demo ? 'demoWorkspaces' : 'users', uid, 'notificationAlerts');

export function watchNotificationAlerts(uid, demo, onChange, onError) {
  const recent = query(alertCollection(uid, demo), orderBy('recordedAt', 'desc'), limit(100));
  return onSnapshot(recent, { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
      onChange(snapshot.docs.map(entry => ({ ...entry.data(), id: entry.id })));
    }
  }, onError);
}

export function recordNotificationAlert(uid, demo, item) {
  const ref = doc(alertCollection(uid, demo), item.id);
  return runTransaction(db, async transaction => {
    if ((await transaction.get(ref)).exists()) return;
    transaction.set(ref, {
      type: item.type, visitId: item.visitId, relatedId: item.relatedId, recordedAt: serverTimestamp(),
    });
  }, { maxAttempts: 3 });
}

export function watchReadNotifications(uid, demo, onChange, onError) {
  return onSnapshot(readCollection(uid, demo), { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache) onChange(new Set(snapshot.docs.map(entry => entry.id)));
  }, onError);
}

export function markNotificationRead(uid, id, demo) {
  const ref = doc(readCollection(uid, demo), id);
  return runTransaction(db, async transaction => {
    if (!(await transaction.get(ref)).exists()) transaction.set(ref, { readAt: serverTimestamp() });
  }, { maxAttempts: 3 });
}
