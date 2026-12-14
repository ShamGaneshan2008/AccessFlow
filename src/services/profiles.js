import { doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';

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
  });
}
