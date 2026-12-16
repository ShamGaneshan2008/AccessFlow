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
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for AccessFlow and try again.',
  'auth/popup-closed-by-user': 'Google sign-in was cancelled. You can try again or use your AccessFlow password.',
  'auth/cancelled-popup-request': 'The Google sign-in window was cancelled. Try again.',
  'auth/account-exists-with-different-credential': 'Sign in with your existing method, then connect Google in Profile & settings.',
  'auth/credential-already-in-use': 'That Google account already belongs to another AccessFlow account.',
  'auth/provider-already-linked': 'Google is already connected to this account.',
  'auth/unauthorized-domain': 'Google sign-in is unavailable on this site. Contact the AccessFlow administrator.',
  'auth/invalid-action-code': 'This link is invalid or has already been used. Request a fresh email.',
  'auth/expired-action-code': 'This link has expired. Request a fresh email.',
  'auth/requires-recent-login': 'Please sign in again before changing your account security settings.',
  'auth/user-token-expired': 'Your session expired. Sign in again to continue.',
  'auth/user-disabled': 'This account cannot sign in. Contact the AccessFlow administrator.',
};

export function authenticationMessage(error, { google = false } = {}) {
  if (google && ['auth/operation-not-allowed', 'auth/configuration-not-found'].includes(error?.code)) {
    return 'Google sign-in is unavailable. Use your AccessFlow password or contact the site owner.';
  }
  return authMessages[error?.code] ?? 'AccessFlow could not complete this action. Try again in a moment.';
}

export function visitErrorMessage(error) {
  if (error?.code === 'accessflow/duplicate-slot') return 'You already have a request for that minute. Open My visits or choose a different time.';
  if (error?.code === 'accessflow/stale-visit') return 'This visit has already changed. Close this dialog and review its latest status.';
  if (error?.code === 'accessflow/invalid-details') return error.message;
  if (error?.code === 'accessflow/invalid-pass') return error.message;
  if (error?.code === 'permission-denied') return 'This action is not allowed for your account or this request’s current status.';
  if (error?.code === 'unavailable' || error?.code === 'failed-precondition') {
    return 'Firestore could not complete this action. Check your connection and try again.';
  }
  if (error?.message?.startsWith('This request has already changed')) return error.message;
  return 'The request could not be saved. Check your information and try again.';
}
