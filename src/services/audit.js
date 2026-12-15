import { doc, serverTimestamp } from 'firebase/firestore';

export function auditRef(visitRef, status) {
  return doc(visitRef, 'audit', status);
}

export function recordAudit(writer, visitRef, actorId, previousStatus, status, operationId) {
  writer.set(auditRef(visitRef, status), {
    actorId, visitId: visitRef.id, previousStatus, status, operationId,
    occurredAt: serverTimestamp(),
  });
}
