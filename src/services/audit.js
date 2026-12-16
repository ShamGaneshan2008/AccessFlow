import { collection, doc, getDocsFromServer, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { visitCollection } from '../lib/visitLifecycle';

export function auditRef(visitRef, status) {
  return doc(visitRef, 'audit', status);
}

export async function readVisitAudit(id, demo) {
  const snapshot = await getDocsFromServer(collection(db, visitCollection(demo), id, 'audit'));
  return Object.fromEntries(snapshot.docs.map(entry => [entry.id, entry.data()]));
}

export function recordAudit(writer, visitRef, actorId, previousStatus, status, operationId) {
  writer.set(auditRef(visitRef, status), {
    actorId, visitId: visitRef.id, previousStatus, status, operationId,
    occurredAt: serverTimestamp(),
  });
}
