const outcomes = [];

export function recordOutcome(operation, started, error) {
  const allowedCodes = ['unavailable', 'deadline-exceeded', 'permission-denied', 'aborted',
    'accessflow/stale-visit', 'accessflow/duplicate-slot', 'auth/network-request-failed', 'auth/invalid-credential'];
  const code = error ? (allowedCodes.includes(error.code) ? error.code : 'failure') : 'success';
  outcomes.unshift({ operation, code, duration: Math.round(performance.now() - started) });
  if (outcomes.length > 20) outcomes.pop();
}

export function recentOutcomes() {
  return [...outcomes];
}

export async function observeOperation(operation, execute) {
  const started = performance.now();
  try {
    const result = await execute();
    recordOutcome(operation, started);
    return result;
  } catch (error) {
    recordOutcome(operation, started, error);
    throw error;
  }
}
