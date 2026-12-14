import { createContext, useEffect, useState } from 'react';
import { subscribeVisits } from '../services/visits';

export const VisitsContext = createContext(null);

export function VisitsProvider({ uid, role, children }) {
  const [state, setState] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const subscription = `${uid}:${role}:${attempt}`;
  useEffect(() => {
    let receivedServer = false;
    const offlineTimer = setTimeout(() => {
      setState(previous => previous?.subscription === subscription ? previous : {
        subscription, visits: [], error: 'Waiting for Firestore. Check your connection and try refreshing the records.',
      });
    }, 12000);
    const stop = subscribeVisits(uid, role, (visits, fromCache) => {
      if (fromCache && !receivedServer) return;
      if (!fromCache) receivedServer = true;
      clearTimeout(offlineTimer);
      setState({ subscription, visits, fromCache, error: '' });
    }, () => {
      clearTimeout(offlineTimer);
      setState({ subscription, visits: [], error: 'Could not load visit records. Check your connection or access and try again.' });
    });
    return () => { clearTimeout(offlineTimer); stop(); };
  }, [uid, role, subscription]);
  const current = state?.subscription === subscription ? state : null;
  return (
    <VisitsContext.Provider value={{
      visits: current?.visits ?? [],
      loading: !current,
      error: current?.error,
      fromCache: current?.fromCache,
      retry: () => setAttempt(value => value + 1),
    }}>
      {children}
    </VisitsContext.Provider>
  );
}
