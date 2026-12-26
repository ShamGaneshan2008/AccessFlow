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
