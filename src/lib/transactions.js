const contentionCodes = new Set(['aborted', 'already-exists', 'permission-denied']);

export async function reconcileConcurrentWrite(failure, readCommitted, resolveCommitted) {
  if (!contentionCodes.has(failure.code)) throw failure;
  // Rules may reject a stale transaction before the SDK can retry its write precondition.
  // Keep authorization failures intact unless an authorized server read confirms a winner.
  const committed = await readCommitted().catch(() => null);
  if (committed == null) throw failure;
  return resolveCommitted(committed);
}
