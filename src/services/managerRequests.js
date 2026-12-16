import { collection, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

const requestRef = uid => doc(db, 'managerRequests', uid);

export function watchManagerRequest(uid, onData, onError) {
  return onSnapshot(requestRef(uid), { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) onData(snapshot.data());
  }, onError);
}

export function watchManagerRequests(onData, onError) {
  const requests = query(collection(db, 'managerRequests'), orderBy('createdAt', 'desc'));
  return onSnapshot(requests, { includeMetadataChanges: true }, snapshot => {
    if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
      onData(snapshot.docs.map(item => ({ ...item.data(), uid: item.id })));
    }
  }, onError);
}

export function requestManagerAccess(user, profile, note) {
  const ref = requestRef(user.uid);
  return runTransaction(db, async transaction => {
    if ((await transaction.get(ref)).exists()) return;
    transaction.set(ref, {
      displayName: profile.displayName,
      email: user.email,
      note: note.trim(),
      status: 'pending',
      createdAt: serverTimestamp(),
      reviewedBy: null,
      reviewedAt: null,
    });
  });
}

export function reviewManagerAccess(uid, reviewer, decision) {
  const ref = requestRef(uid);
  return runTransaction(db, async transaction => {
    if ((await transaction.get(ref)).get('status') !== 'pending') {
      throw new Error('This request has already been reviewed.');
    }
    transaction.update(ref, { status: decision, reviewedBy: reviewer.uid, reviewedAt: serverTimestamp() });
    if (decision === 'approved') {
      transaction.update(doc(db, 'users', uid), { role: 'admin', managerApprovedAt: serverTimestamp() });
    }
  });
}
