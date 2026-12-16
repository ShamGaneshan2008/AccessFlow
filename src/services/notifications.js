import { collection, doc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

const readCollection = (uid, demo) => collection(db, demo ? 'demoWorkspaces' : 'users', uid, 'notificationReads');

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
