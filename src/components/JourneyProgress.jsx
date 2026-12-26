import { Check, Clock3 } from 'lucide-react';
import { formatStamp } from '../lib/time';

export function JourneyProgress({ visit }) {
  const accepted = ['approved', 'checked_in', 'checked_out', 'expired'].includes(visit.status);
  const steps = [
    { label: 'Request submitted', complete: Boolean(visit.createdAt), time: visit.createdAt },
    { label: 'Pending approval', complete: accepted || visit.status === 'rejected', current: visit.status === 'pending' },
    { label: 'Approved', complete: accepted, time: accepted ? visit.reviewedAt : null },
    { label: 'Pass available', complete: accepted, current: visit.status === 'approved' },
    { label: 'Checked in', complete: Boolean(visit.checkedInAt), time: visit.checkedInAt, current: visit.status === 'checked_in' },
    { label: 'Checked out', complete: Boolean(visit.checkedOutAt), time: visit.checkedOutAt, current: visit.status === 'checked_out' },
  ];
  if (['rejected', 'cancelled', 'expired'].includes(visit.status)) {
    return <p className="command-note">{visit.status === 'rejected' ? 'Review complete · visit not approved.' : visit.status === 'cancelled' ? 'This visit was cancelled.' : 'The arrival window has expired.'}</p>;
  }
  return <ol className="journey-stages" aria-label="Visitor journey">{steps.map((step, index) => <li key={step.label} className={`${step.complete ? 'done' : ''} ${step.current ? 'current' : ''}`} aria-current={step.current ? 'step' : undefined}>
    <span className="stage-icon" aria-hidden="true">{step.complete ? <Check size={13} /> : step.current ? <Clock3 size={13} /> : index + 1}</span>
    <div><span>{step.label}</span>{step.time && <small>{formatStamp(step.time)} IST</small>}{step.current && <small>{visit.status === 'pending' ? 'Your manager is reviewing the request.' : visit.status === 'approved' ? 'Next: present your pass at reception.' : visit.status === 'checked_in' ? 'Next: check out at reception before leaving.' : 'Your visit is complete.'}</small>}</div>
  </li>)}</ol>;
}
