import { useContext, useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Feedback, Loading, PageHeader } from '../components/Common';
import { AuthContext } from '../context/AuthContext';
import { VisitsContext } from '../context/VisitsContext';
import { formatStamp } from '../lib/time';
import { visitNotifications } from '../lib/visitNotifications';
import { markNotificationRead, watchReadNotifications } from '../services/notifications';

export default function Notifications() {
  const { user } = useContext(AuthContext);
  const { visits, loading, fromCache, error } = useContext(VisitsContext);
  const { now, role, base, demo } = useOutletContext();
  const [read, setRead] = useState(null);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [visible, setVisible] = useState(20);
  const items = useMemo(() => visitNotifications(visits, role, now), [visits, role, now]);
  useEffect(() => {
    const timer = setTimeout(() => setFailure('Could not confirm read status. Check your connection and try again.'), 12_000);
    const stop = watchReadNotifications(user.uid, demo, entries => { clearTimeout(timer); setRead(entries); setFailure(''); }, () => {
      clearTimeout(timer);
      setFailure('Could not load read status. Check your connection and try again.');
    });
    return () => { clearTimeout(timer); stop(); };
  }, [user.uid, demo, attempt]);

  async function acknowledge(id) {
    if (busy) return;
    setBusy(id);
    setFailure('');
    try { await markNotificationRead(user.uid, id, demo); }
    catch { setFailure('Could not mark the notification as read. Try again when connected.'); }
    finally { setBusy(null); }
  }

  return <><PageHeader title="Notifications" description="Updates from your visit records. Time-based reminders update while AccessFlow is open." />
    {(error || failure || fromCache) && <Feedback>{error || failure || 'Waiting for a confirmed connection.'}</Feedback>}
    {!read && failure && <button type="button" className="button secondary" onClick={() => { setFailure(''); setAttempt(value => value + 1); }}>Retry read status</button>}
    {!error && !fromCache && (loading || (!read && !failure)) && <Loading>Loading notifications…</Loading>}
    {read && !loading && !error && !fromCache && <section className="record-panel" aria-label="Visit notifications">
      {items.length ? <ol className="activity-list">{items.slice(0, visible).map(item => <li key={item.id}>
        <div><strong>{item.title}</strong><p>{item.host} · {formatStamp(item.time)} IST · {read.has(item.id) ? 'Read' : 'Unread'}</p></div>
        <div className="action-buttons">
          <Link className="button small secondary" to={role === 'admin' ? `${base}/visits?reference=${encodeURIComponent(item.visitId)}` : base + '/history'}>View visit</Link>
          {!read.has(item.id) && <button className="button small secondary" type="button" disabled={Boolean(busy)} onClick={() => acknowledge(item.id)}>{busy === item.id ? 'Saving…' : 'Mark as read'}</button>}
        </div>
      </li>)}</ol> : <p className="activity-message">No visit notifications right now.</p>}
      {items.length > visible && <button className="button secondary" type="button" onClick={() => setVisible(value => value + 20)}>Show more notifications</button>}
    </section>}
  </>;
}
