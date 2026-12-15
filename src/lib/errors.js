const authMessages = {
  'auth/email-already-in-use': 'An account already uses this email address. Try signing in instead.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/weak-password': 'Choose a stronger password and try again.',
  'auth/password-does-not-meet-requirements': 'This password does not meet the configured requirements.',
  'auth/invalid-credential': 'The email address or password is incorrect.',
  'auth/wrong-password': 'The email address or password is incorrect.',
  'auth/user-not-found': 'The email address or password is incorrect.',
  'auth/too-many-requests': 'Too many attempts. Wait a moment and try again.',
  'auth/network-request-failed': 'Could not reach Firebase Authentication. Check the connection and try again.',
  'auth/operation-not-allowed': 'Email/password sign-in is disabled. Ask the AccessFlow administrator to enable it.',
};

export function authenticationMessage(error) {
  return authMessages[error?.code] ?? 'AccessFlow could not complete this action. Try again in a moment.';
}

export function visitErrorMessage(error) {
  if (error?.code === 'accessflow/duplicate-slot') return 'You already have a request for that minute. Open My visits or choose a different time.';
  if (error?.code === 'accessflow/stale-visit') return 'This visit has already changed. Close this dialog and review its latest status.';
  if (error?.code === 'accessflow/invalid-details') return error.message;
  if (error?.code === 'permission-denied') return 'This action is not allowed for your account or this request’s current status.';
  if (error?.code === 'unavailable' || error?.code === 'failed-precondition') {
    return 'Firestore could not complete this action. Check your connection and try again.';
  }
  if (error?.message?.startsWith('This request has already changed')) return error.message;
  return 'The request could not be saved. Check your information and try again.';
}
