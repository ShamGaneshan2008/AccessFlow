import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { observeOperation } from '../lib/diagnostics';

export const watchSession = (onUser, onError) => onAuthStateChanged(auth, onUser, onError);
export const createAccount = (email, password) => observeOperation('Registration', () => createUserWithEmailAndPassword(auth, email.trim(), password));
export const signIn = (email, password) => observeOperation('Sign-in', () => signInWithEmailAndPassword(auth, email.trim(), password));
export const endSession = () => signOut(auth);
