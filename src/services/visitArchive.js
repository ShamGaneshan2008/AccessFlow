import { collection, getDocsFromServer, limit, orderBy, query, startAfter, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { visitCollection } from '../lib/visitLifecycle';

export const archivePageSize = 25;

export async function readArchivePage(cursor, ownerId, demo) {
  const constraints = [orderBy('createdAt', 'desc'), limit(archivePageSize + 1)];
  if (ownerId) constraints.unshift(where('visitorId', '==', ownerId));
  if (cursor) constraints.push(startAfter(cursor));
  const result = await getDocsFromServer(query(collection(db, visitCollection(demo)), ...constraints));
  const visible = result.docs.slice(0, archivePageSize);
  return {
    visits: visible.map(entry => ({ ...entry.data(), id: entry.id })),
    next: result.docs.length > archivePageSize ? visible.at(-1) : null,
  };
}
