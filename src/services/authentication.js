import {
  applyActionCode, browserLocalPersistence, browserSessionPersistence, checkActionCode, confirmPasswordReset,
  createUserWithEmailAndPassword, EmailAuthProvider, getIdTokenResult, GoogleAuthProvider, linkWithPopup,
  onIdTokenChanged, reauthenticateWithCredential, reload, sendEmailVerification,
  sendPasswordResetEmail, setPersistence, signInWithEmailAndPassword, signInWithPopup, signOut,
  updatePassword, updateProfile, verifyPasswordResetCode,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { observeOperation } from '../lib/diagnostics';
import { portalLogin, portalVerification } from '../lib/authPortals';

export const watchSession = (onUser, onError) => onIdTokenChanged(auth, onUser, onError);
export const verifiedClaim = async user => (await getIdTokenResult(user)).claims.email_verified === true;
export const endSession = () => signOut(auth);

const persist = remember => setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);

function googleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

const returnTo = path => ({ url: new URL(path, window.location.origin).href, handleCodeInApp: false });

const verificationKey = uid => `accessflow.verification-sent.${uid}`;

export function verificationSentAt(uid) {
  try { return Number(sessionStorage.getItem(verificationKey(uid))) || 0; }
  catch { return 0; }
}

export async function requestVerification(user, manager = false) {
  await sendEmailVerification(user, returnTo(portalVerification(manager)));
  const sentAt = Date.now();
  try { sessionStorage.setItem(verificationKey(user.uid), String(sentAt)); }
  catch { /* Keep the in-memory cooldown when browser storage is unavailable. */ }
  return sentAt;
}

export async function createAccount(name, email, password) {
  return observeOperation('Registration', async () => {
    await persist(false);
    const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const [, delivery] = await Promise.allSettled([
      updateProfile(user, { displayName: name.trim() }),
      requestVerification(user),
    ]);
    return {
      uid: user.uid,
      sentAt: delivery.status === 'fulfilled' ? delivery.value : null,
      deliveryFailed: delivery.status === 'rejected',
    };
  });
}

export const signIn = (email, password, remember) => observeOperation('Sign-in', async () => {
  await persist(remember);
  return signInWithEmailAndPassword(auth, email.trim(), password);
});

export const signInWithGoogle = remember => observeOperation('Google sign-in', async () => {
  await persist(remember);
  return signInWithPopup(auth, googleProvider());
});

export async function refreshEmailStatus(user) {
  await reload(user);
  return (await getIdTokenResult(user, true)).claims.email_verified === true;
}

export async function requestReset(email, manager = false) {
  try {
    await sendPasswordResetEmail(auth, email.trim(), returnTo(portalLogin(manager)));
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error;
  }
}

export async function verifyEmailAction(code) {
  const action = await checkActionCode(auth, code);
  if (action.operation !== 'VERIFY_EMAIL') throw Object.assign(new Error('Invalid email action'), { code: 'auth/invalid-action-code' });
  await applyActionCode(auth, code);
}

export const checkResetAction = code => verifyPasswordResetCode(auth, code);
export const resetPassword = (code, password) => confirmPasswordReset(auth, code, password);

export async function changePassword(user, currentPassword, newPassword) {
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
  await updatePassword(user, newPassword);
}

export async function connectGoogle(user, currentPassword) {
  if (!user.emailVerified || !user.providerData.some(provider => provider.providerId === 'password')) {
    throw Object.assign(new Error('A verified password account is required.'), { code: 'auth/operation-not-allowed' });
  }
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
  await linkWithPopup(user, googleProvider());
}
