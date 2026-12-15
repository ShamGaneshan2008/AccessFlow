import { createContext, useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { createAccount, endSession, refreshEmailStatus, requestVerification, signIn, signInWithGoogle, verificationSentAt, verifiedClaim, watchSession } from '../services/authentication';
import { ensureVisitorProfile } from '../services/profiles';
import { watchStaffOwner } from '../services/staffAccess';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState({ ready: false, user: null, error: '' });
  const [record, setRecord] = useState(null);
  const [revision, setRevision] = useState(0);
  const [ownerRecord, setOwnerRecord] = useState(null);
  const [ownerRevision, setOwnerRevision] = useState(0);
  const [provisioning, setProvisioning] = useState(false);
  const [lastVerification, setLastVerification] = useState(null);
  const uid = session.user?.uid;
  const verified = session.verified === true;
  const user = session.user;
  useEffect(() => {
    let generation = 0;
    let previousUid;
    const failed = () => setSession({ ready: true, user: null, error: 'Could not confirm your sign-in session. Reload to try again.' });
    const stop = watchSession(async user => {
      const current = ++generation;
      if (previousUid !== user?.uid) {
        previousUid = user?.uid;
        setRecord(null);
        setOwnerRecord(null);
        setSession({ ready: false, user: null, error: '' });
      }
      try {
        const verified = user ? await verifiedClaim(user) : false;
        if (generation === current) {
          if (!verified) { setRecord(null); setOwnerRecord(null); }
          setSession({ ready: true, user, verified, error: '' });
        }
      } catch {
        if (generation === current) failed();
      }
    }, () => { generation++; failed(); });
    return () => { generation++; stop(); };
  }, []);
  useEffect(() => {
    if (!uid || !verified || provisioning) return;
    let active = true;
    let initializing = false;
    const report = values => setRecord({ uid, revision, ...values });
    const timer = setTimeout(() => report({
      error: 'Could not confirm your AccessFlow profile. Check your connection and try again.',
    }), 12000);
    const unsubscribe = onSnapshot(doc(db, 'users', uid), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache) return;
      clearTimeout(timer);
      const profile = snapshot.data();
      const name = user.displayName?.trim() || (user.providerData.some(provider => provider.providerId === 'google.com') ? 'Visitor' : '');
      if (!profile && name) {
        if (initializing) return;
        initializing = true;
        ensureVisitorProfile(user, name.slice(0, 100)).catch(() => {
          if (active) report({ error: 'Could not create your visitor profile. Check your connection and try again.' });
        });
        return;
      }
      report({ profile });
    }, () => {
      clearTimeout(timer);
      report({ error: 'Could not read your AccessFlow profile. Check your connection and try again.' });
    });
    return () => {
      active = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, [uid, user, verified, revision, provisioning]);

  async function register(displayName, email, password) {
    setProvisioning(true);
    try {
      const delivery = await createAccount(displayName, email, password);
      setLastVerification(delivery);
    } finally {
      setProvisioning(false);
    }
  }

  async function resendVerification() {
    const sentAt = await requestVerification(user);
    setLastVerification({ uid, sentAt });
  }

  const matching = verified && record?.uid === uid && record?.revision === revision ? record : null;
  const profile = matching?.profile;
  const role = profile?.role === 'admin' || profile?.role === 'visitor' ? profile.role : null;
  useEffect(() => {
    if (!uid || !verified || role !== 'admin') return;
    let active = true;
    const update = (owner, phase = 'ready') => {
      if (active) setOwnerRecord({ uid, ownerRevision, phase, owner });
    };
    const timer = setTimeout(() => update(false, 'unavailable'), 12000);
    const stop = watchStaffOwner(uid, (owner, phase) => {
      clearTimeout(timer);
      update(owner, phase);
    }, () => {
      clearTimeout(timer);
      update(false, 'unavailable');
    });
    return () => { active = false; clearTimeout(timer); stop(); };
  }, [uid, verified, role, ownerRevision]);
  const checkedOwner = verified && role === 'admin' && ownerRecord?.uid === uid && ownerRecord?.ownerRevision === ownerRevision
    ? ownerRecord : null;
  const value = {
    user,
    staffOwner: checkedOwner?.owner === true,
    staffOwnerPending: role === 'admin' && !checkedOwner,
    staffOwnerUnavailable: checkedOwner?.phase === 'unavailable',
    retryStaffOwner: () => setOwnerRevision(number => number + 1),
    verified,
    role,
    profile,
    loading: !session.ready || provisioning || Boolean(uid && verified && !matching),
    error: session.error || matching?.error,
    missingProfile: Boolean(uid && matching && !matching.error && !profile),
    completeProfile: displayName => ensureVisitorProfile(session.user, displayName),
    register,
    loginWithGoogle: signInWithGoogle,
    resendVerification,
    refreshVerification: () => refreshEmailStatus(user),
    verificationSentAt: lastVerification?.uid === uid ? lastVerification?.sentAt : uid && verificationSentAt(uid),
    verificationDeliveryFailed: lastVerification?.uid === uid && lastVerification?.deliveryFailed === true,
    retryProfile: () => setRevision(number => number + 1),
    login: signIn,
    logout: endSession,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
