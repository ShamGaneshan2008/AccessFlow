import { dismissDialog } from './dismissDialog';
import { useContext, useEffect, useRef, useState } from 'react';
import { AuthContext } from '../context/AuthContext';
import { readVisitAudit } from '../services/audit';
import { formatStamp } from '../lib/time';
import { visitJourney } from '../lib/visitJourney';
import { Feedback, StatusBadge } from './Common';
import { JourneyProgress } from './JourneyProgress';

export function VisitJourney({ visit, demo, admin, onClose }) {
  const { user } = useContext(AuthContext);
  const dialog = useRef(null);
  const dismiss = () => dismissDialog(dialog.current, onClose);
  const [audit, setAudit] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    let active = true;
    readVisitAudit(visit.id, demo).then(result => {
      if (active) { setAudit(result); setError(false); }
    }, () => {
      if (active) { setAudit(null); setError(true); }
    });
    return () => { active = false; };
  }, [visit.id, visit.status, demo]);
  return <dialog ref={dialog} className="visit-dialog journey-dialog" aria-labelledby="journey-heading"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <section className="insight-content">
      <h2 id="journey-heading">Visit timeline</h2>
      <p>{visit.visitorName} · {visit.host}</p>
      <div><StatusBadge status={visit.status} /></div>
      <JourneyProgress visit={visit} />
      {visit.status === 'rejected' && <Feedback kind="info">{visit.rejectionReason || 'This request could not be approved. Contact your host before requesting another visit.'}</Feedback>}
      {error && <Feedback kind="info">Audit details are unavailable. Showing timestamps from the visit record.</Feedback>}
      <details className="journey-events" open><summary>Recorded event details</summary><ol className="journey-list">{visitJourney(visit, audit ?? {}).map(event => {
        const actor = event.actorId === user.uid ? 'You' : event.by;
        return <li key={event.key}><strong>{event.label}</strong>
          <time dateTime={event.time.toISOString()}>{formatStamp(event.time)} IST</time>
          <span>{actor}{admin && event.actorId && actor !== 'You' ? ` · ${event.actorId}` : ''}</span>
        </li>;
      })}</ol></details>
      <div className="dialog-actions"><button className="button secondary" type="button" onClick={dismiss}>Close</button></div>
    </section>
  </dialog>;
}
