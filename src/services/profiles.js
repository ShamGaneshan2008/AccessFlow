import { doc, getDocFromServer, runTransaction, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { reconcileConcurrentWrite } from '../lib/transactions';

export async function ensureVisitorProfile(account, displayName) {
  const name = displayName.trim();
  if (!name || name.length > 100) throw new Error('Enter your full name (up to 100 characters).');
  const reference = doc(db, 'users', account.uid);
  await runTransaction(db, async transaction => {
    const existing = await transaction.get(reference);
    // Another tab or a trusted operator may have finished provisioning already.
    if (existing.exists()) return;
    transaction.set(reference, {
      displayName: name,
      email: account.email,
      role: 'visitor',
      createdAt: serverTimestamp(),
    });
  }).catch(error => reconcileConcurrentWrite(error, async () => {
    const existing = await getDocFromServer(reference);
    return existing.exists() ? existing : null;
  }, () => undefined));
}

export async function updateProfileName(uid, displayName) {
  const name = displayName.trim();
  if (!name || name.length > 100) throw new Error('Enter your full name (up to 100 characters).');
  await updateDoc(doc(db, 'users', uid), { displayName: name });
}
