import { doc, getDocFromServer, onSnapshot, runTransaction } from 'firebase/firestore';
import { db } from '../lib/firebase';

const knownRole = role => role === 'visitor' || role === 'admin';

export function watchStaffOwner(uid, onResult, onError) {
  let receivedServer = false;
  return onSnapshot(doc(db, 'staffOwners', uid), { includeMetadataChanges: true }, snapshot => {
    // Do not redirect on an initial cached result or retain owner UI on lost connectivity.
    if (snapshot.metadata.fromCache) {
      if (receivedServer) onResult(false, 'unavailable');
      return;
    }
    receivedServer = true;
    onResult(snapshot.exists());
  }, onError);
}

function exactAccountId(value, ownerUid) {
  const accountId = value.trim();
  if (!accountId || accountId.length > 128 || /[\s/]/.test(accountId) || accountId === '.' || accountId === '..' || /^__.*__$/.test(accountId)) {
    throw new Error('Enter the exact Account ID copied from the person’s AccessFlow settings.');
  }
  if (accountId === ownerUid) throw new Error('You cannot change your own access.');
  return accountId;
}

function accountDetails(snapshot) {
  if (!snapshot.exists()) return null;
  const { displayName, email, role } = snapshot.data();
  if (typeof displayName !== 'string' || !displayName.trim() || typeof email !== 'string' || !email.trim() || !knownRole(role)) return null;
  return { accountId: snapshot.id, displayName, email, role };
}

export async function findStaffAccount(input, ownerUid) {
  const accountId = exactAccountId(input, ownerUid);
  return accountDetails(await getDocFromServer(doc(db, 'users', accountId)));
}

export async function setManagerAccess(preview, ownerUid) {
  const accountId = exactAccountId(preview.accountId, ownerUid);
  if (!knownRole(preview.role)) throw new Error('This account does not have an editable role.');
  const nextRole = preview.role === 'visitor' ? 'admin' : 'visitor';
  await runTransaction(db, async transaction => {
    const ref = doc(db, 'users', accountId);
    const current = accountDetails(await transaction.get(ref));
    if (!current || current.role !== preview.role || current.email !== preview.email || current.displayName !== preview.displayName) {
      throw new Error('This account changed after your preview. Close the dialog and find the account again before changing access.');
    }
    transaction.update(ref, { role: nextRole });
  });
  return nextRole;
}
