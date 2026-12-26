// Only server-confirmed transitions qualify. Initial and reconnect snapshots
// establish a baseline, so refreshes never replay a success celebration.
export function approvalEvents(previous, visits, { fromCache, loading, error } = {}) {
  if (loading || error || fromCache) return { baseline: null, approved: [] };
  const baseline = new Map();
  const approved = [];
  for (const visit of visits) {
    if (visit.syncing) {
      if (previous?.has(visit.id)) baseline.set(visit.id, previous.get(visit.id));
      continue;
    }
    baseline.set(visit.id, visit.status);
    if (previous?.get(visit.id) === 'pending' && visit.status === 'approved') approved.push(visit.id);
  }
  return { baseline, approved };
}

// Keep the last confirmed fields visible while Firestore reports a local write.
// Action controls still receive syncing=true and therefore remain disabled.
export function confirmedVisitViews(previous, incoming) {
  const known = new Map((previous ?? []).map(visit => [visit.id, visit]));
  return incoming.map(visit => visit.syncing && known.has(visit.id)
    ? { ...known.get(visit.id), syncing: true } : visit);
}
