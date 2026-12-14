import { createContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut,
} from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ ready: false, user: null, error: '' });
  const [record, setRecord] = useState(null);
  const [revision, setRevision] = useState(0);
  const [provisioning, setProvisioning] = useState(false);
  const uid = session.user?.uid;
  useEffect(() => onAuthStateChanged(auth,
    user => { setRecord(null); setSession({ ready: true, user, error: '' }); },
    () => setSession({ ready: true, user: null, error: 'Could not load your sign-in session. Reload to try again.' }),
  ), []);
  useEffect(() => {
    if (!uid) return;
    const report = values => setRecord({ uid, revision, ...values });
    const timer = setTimeout(() => report({
      error: 'Could not confirm your AccessFlow profile. Check your connection and try again.',
    }), 12000);
    const unsubscribe = onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache) return;
      clearTimeout(timer);
      const profile = snapshot.data();
      report({ profile });
    }, () => {
      clearTimeout(timer);
      report({ error: 'Could not read your AccessFlow profile. Check your connection and try again.' });
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [uid, revision]);

  async function register(displayName, email, password) {
    setProvisioning(true);
    let account;
    try {
      ({ user: account } = await createUserWithEmailAndPassword(auth, email.trim(), password));
      await setDoc(doc(db, 'users', account.uid), {
        displayName: displayName.trim(),
        email: account.email,
        role: 'visitor',
        createdAt: serverTimestamp(),
      });
    } finally {
      setProvisioning(false);
    }
  }

  const matching = record?.uid === uid && record?.revision === revision ? record : null;
  const profile = matching?.profile;
  const role = profile?.role === 'admin' || profile?.role === 'visitor' ? profile.role : null;
  const value = {
    user: session.user,
    role,
    profile,
    loading: !session.ready || provisioning || Boolean(uid && !matching),
    error: session.error || matching?.error,
    register,
    retryProfile: () => setRevision(number => number + 1),
    login: (email, password) => signInWithEmailAndPassword(auth, email.trim(), password),
    logout: () => signOut(auth),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
