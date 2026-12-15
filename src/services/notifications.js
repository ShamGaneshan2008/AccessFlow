import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

export function watchReadNotifications(uid, onChange, onError) {
  return onSnapshot(collection(db, 'users', uid, 'notificationReads'), { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache) onChange(new Set(snapshot.docs.map(entry => entry.id)));
  }, onError);
}

export function markNotificationRead(uid, id) {
  const ref = doc(db, 'users', uid, 'notificationReads', id);
  return runTransaction(db, async transaction => {
    if (!(await transaction.get(ref)).exists()) transaction.set(ref, { readAt: serverTimestamp() });
  }, { maxAttempts: 3 });
}
