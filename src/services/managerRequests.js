import { collection, doc, getDocFromServer, onSnapshot, orderBy, query, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { reconcileConcurrentWrite } from '../lib/transactions';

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

export function requestManagerAccess(user, note) {
  const ref = requestRef(user.uid);
  const profileRef = doc(db, 'users', user.uid);
  return runTransaction(db, async transaction => {
    if ((await transaction.get(ref)).exists()) return;
    const profile = await transaction.get(profileRef);
    transaction.set(ref, {
      displayName: profile.get('displayName'),
      email: user.email,
      note: note.trim(),
      status: 'pending',
      createdAt: serverTimestamp(),
      reviewedBy: null,
      reviewedAt: null,
    });
  }).catch(error => reconcileConcurrentWrite(error, async () => {
    const existing = await getDocFromServer(ref);
    return existing.exists() ? existing : null;
  }, () => undefined));
}

export async function reviewManagerAccess(uid, reviewer, decision) {
  if (decision !== 'approved' && decision !== 'rejected') throw new Error('Choose a valid review decision.');
  const ref = requestRef(uid);
  const alreadyReviewed = () => new Error('This request has already been reviewed.');
  await runTransaction(db, async transaction => {
    if ((await transaction.get(ref)).get('status') !== 'pending') {
      throw alreadyReviewed();
    }
    transaction.update(ref, { status: decision, reviewedBy: reviewer.uid, reviewedAt: serverTimestamp() });
    if (decision === 'approved') {
      transaction.update(doc(db, 'users', uid), { role: 'admin', managerApprovedAt: serverTimestamp() });
    }
  }).catch(error => reconcileConcurrentWrite(error, async () => {
    const existing = await getDocFromServer(ref);
    return ['approved', 'rejected'].includes(existing.get('status')) ? existing : null;
  }, () => { throw alreadyReviewed(); }));
}
