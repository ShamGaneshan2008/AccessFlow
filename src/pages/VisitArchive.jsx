import { useContext, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Feedback, Loading, PageHeader, StatusBadge } from '../components/Common';
import { AuthContext } from '../context/AuthContext';
import { readArchivePage } from '../services/visitArchive';
import { formatStamp } from '../lib/time';
import { VisitJourney } from '../components/VisitJourney';

export default function VisitArchive() {
  const { user } = useContext(AuthContext);
  const { role, demo, base } = useOutletContext();
  const isVisitor = role === 'visitor';
  const ownerId = isVisitor || demo ? user.uid : null;
  const [cursors, setCursors] = useState([null]);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [journey, setJourney] = useState(null);
  const position = cursors.length - 1;
  const cursor = cursors[position];
  const current = result?.cursor === cursor && result?.attempt === attempt ? result : null;

  useEffect(() => {
    let active = true;
    readArchivePage(cursor, ownerId, demo).then(
      page => { if (active) setResult({ page, cursor, attempt }); },
      () => { if (active) setResult({ error: true, cursor, attempt }); },
    );
    return () => { active = false; };
  }, [cursor, attempt, ownerId, demo]);

  return <><PageHeader title="Visit archive" description="Browse server-confirmed records by request creation time."
    action={<Link className="button secondary" to={base + (isVisitor ? '/history' : '/visits')}>{isVisitor ? 'My visits' : 'Manage visits'}</Link>} />
    <section className="record-panel" aria-label="Archive records">
      {!current && <Loading>Loading archive page…</Loading>}
      {current?.error && <div className="insight-content"><Feedback>Could not load this page from Firestore.</Feedback>
        <button type="button" className="button secondary" onClick={() => setAttempt(value => value + 1)}>Retry page</button></div>}
      {current?.page && <>
        {current.page.visits.length ? <ol className="activity-list">{current.page.visits.map(visit => <li key={visit.id}>
          <div><strong>{visit.visitorName}</strong><p>{visit.host} · {formatStamp(visit.scheduledAt)} IST</p><StatusBadge status={visit.status} /></div>
          <div className="action-buttons">
            <button className="button small secondary" type="button" onClick={() => setJourney(visit)}>View timeline</button>
            {!isVisitor && <Link className="button small secondary" to={`${base}/visits?reference=${encodeURIComponent(visit.id)}`}>Open record</Link>}
          </div>
        </li>)}</ol> : <p className="activity-message">No records on this page.</p>}
        <div className="insight-content"><div className="action-buttons" aria-label="Archive pagination">
          <button type="button" className="button secondary" disabled={position === 0} onClick={() => setCursors(previous => previous.slice(0, -1))}>Previous</button>
          <span role="status">Page {position + 1}</span>
          <button type="button" className="button secondary" disabled={!current.page.next} onClick={() => setCursors(previous => [...previous, current.page.next])}>Next</button>
        </div></div>
      </>}
    </section>
    {journey && <VisitJourney visit={journey} demo={demo} admin={!isVisitor} onClose={() => setJourney(null)} />}
  </>;
}
