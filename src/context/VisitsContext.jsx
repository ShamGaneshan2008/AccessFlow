import { createContext, useEffect, useState } from 'react';
import { subscribeVisits } from '../services/visits';
import { confirmedVisitViews } from '../lib/approvalEvents';

export const VisitsContext = createContext(null);

export function VisitsProvider({ uid, role, demo, reference, enabled = true, children }) {
  const [state, setState] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const subscription = `${uid}:${role}:${reference ?? ''}:${attempt}`;
  useEffect(() => {
    if (!enabled) return;
    let receivedServer = false;
    let confirmedAt = null;
    const offlineTimer = setTimeout(() => {
      setState(previous => previous?.subscription === subscription ? previous : {
        subscription, visits: [], error: 'Waiting for Firestore. Check your connection and try refreshing the records.',
      });
    }, 12000);
    const stop = subscribeVisits(uid, role, demo, reference, (visits, fromCache) => {
      if (fromCache && !receivedServer) return;
      if (!fromCache) {
        receivedServer = true;
        confirmedAt = new Date();
      }
      clearTimeout(offlineTimer);
      setState(previous => ({ subscription,
        visits: confirmedVisitViews(previous?.subscription === subscription ? previous.visits : [], visits),
        fromCache, confirmedAt, error: '' }));
    }, () => {
      clearTimeout(offlineTimer);
      setState({ subscription, visits: [], error: 'Could not load visit records. Check your connection or access and try again.' });
    });
    return () => { clearTimeout(offlineTimer); stop(); };
  }, [uid, role, demo, reference, subscription, enabled]);
  const current = enabled && state?.subscription === subscription ? state : null;
  return (
    <VisitsContext.Provider value={{
      visits: current?.visits ?? [],
      loading: !current,
      error: current?.error,
      fromCache: current?.fromCache,
      confirmedAt: current?.confirmedAt,
      retry: () => setAttempt(value => value + 1),
    }}>
      {children}
    </VisitsContext.Provider>
  );
}
