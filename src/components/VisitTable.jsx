import { dismissDialog } from './dismissDialog';
import { useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDownToLine, ArrowUpFromLine, CalendarCheck, Check, Clock3, X } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { VisitsContext } from '../context/VisitsContext';
import { visitErrorMessage } from '../lib/errors';
import { formatStamp } from '../lib/time';
import { canShowPass } from '../lib/visitViews';
import { changeVisitStatus } from '../services/visitActions';
import { limits } from '../lib/validation';
import { managerActions, requiresAnotherManager, transitions } from '../lib/visitLifecycle';
import { EmptyState, Feedback, Loading, StatusBadge } from './Common';
import { VisitorPass } from './VisitorPass';
import { VisitJourney } from './VisitJourney';

const actions = {
  approved: { label: 'Accept visit', title: 'Accept visit?', success: 'Visit approved.', description: 'The visitor will see the approval and can open their pass.', icon: Check },
  rejected: { label: 'Decline visit', title: 'Decline visit?', success: 'Visit rejected.', description: 'The visitor will see the rejection and any reason you provide.', icon: X, danger: true },
  cancelled: { label: 'Cancel request', title: 'Cancel this request?', success: 'Visit request cancelled.', description: 'The visit will stay in your history. Any approval and visitor pass will end.', icon: X, danger: true },
  checked_in: { label: 'Check In', title: 'Check in visitor?', success: 'Visitor checked in.', description: 'This records the current time as their arrival and adds them to on-site occupancy.', icon: ArrowDownToLine },
  checked_out: { label: 'Check Out', title: 'Check out visitor?', success: 'Visitor checked out.', description: 'This records the current time as their departure and removes them from on-site occupancy.', icon: ArrowUpFromLine },
  expired: { label: 'Mark expired', title: 'Mark the approval expired?', success: 'Approval marked expired.', description: 'The scheduled time and arrival grace period have passed. Mark this visit as a no-show.', icon: Clock3 },
};

function VisitDialog({ selection, onClose, onSuccess }) {
  const { user } = useContext(AuthContext);
  const { role, demo } = useOutletContext();
  const dialog = useRef(null);
  const dismiss = () => dismissDialog(dialog.current, onClose);
  const dismissButton = useRef(null);
  const submission = useRef(null);
  const completionTimer = useRef(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const { visit, status } = selection;
  const action = actions[status];
  const Icon = action.icon;
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    dismissButton.current?.focus();
    return () => { clearTimeout(completionTimer.current); if (element.open) element.close(); };
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (submission.current?.running) return;
    const trimmed = reason.trim();
    const operationId = submission.current?.reason === trimmed ? submission.current.id : crypto.randomUUID();
    submission.current = { id: operationId, reason: trimmed, running: true };
    setBusy(true);
    setError('');
    try {
      await changeVisitStatus(visit, status, user, role, reason, operationId, demo);
      if (status === 'approved') {
        setConfirmed(true);
        completionTimer.current = setTimeout(() => onSuccess(action.success), 550);
      } else onSuccess(action.success);
    } catch (failure) {
      setError(visitErrorMessage(failure));
      setBusy(false);
      submission.current.running = false;
    }
  }
  return <dialog ref={dialog} className="visit-dialog" onCancel={event => { event.preventDefault(); if (!busy) onClose(); }} aria-labelledby="action-title" aria-describedby="action-description">
    <form onSubmit={submit}>
      <div className={`tile-icon ${action.danger ? 'danger-icon' : ''}`}><Icon size={22} aria-hidden="true" /></div>
      <h2 id="action-title">{action.title}</h2>
      <p className="dialog-person">{visit.visitorName} <span>·</span> {visit.host}</p>
      <p id="action-description">{action.description}</p>
      {status === 'rejected' && <label>Rejection reason <span className="optional">(optional)</span>
        <textarea value={reason} onChange={event => setReason(event.target.value)} disabled={busy} maxLength={limits.rejectionReason} rows={3} />
      </label>}
      {error && <Feedback>{error}</Feedback>}
      <div className="dialog-actions">
        <button ref={dismissButton} type="button" className="button secondary" onClick={dismiss} disabled={busy}>Keep unchanged</button>
        <button type="submit" className={`button ${action.danger ? 'danger' : 'primary'}${confirmed ? ' success-button' : ''}`} disabled={busy}>
          {confirmed ? <><Check size={18} aria-hidden="true" />Approved</> : busy ? <><span className="button-spinner" aria-hidden="true" />Saving…</> : action.label}
        </button>
      </div>
    </form>
  </dialog>;
}

export function VisitTable({ visits, admin = false, emptyTitle, emptyText, emptyAction, allowActions = true }) {
  const { now, demo } = useOutletContext();
  const { user } = useContext(AuthContext);
  const { visits: authorizedVisits, loading, error, fromCache, retry } = useContext(VisitsContext);
  const [selection, setSelection] = useState(null);
  const [success, setSuccess] = useState('');
  const [passId, setPassId] = useState(null);
  const [journey, setJourney] = useState(null);
  const reduced = useReducedMotion();

  function renderActions(visit) {
    const options = admin
      ? managerActions(visit, user.uid, demo, now.getTime())
      : transitions.visitor[visit.status] ?? [];
    if (fromCache || visit.syncing || !options.length) {
      const needsReview = admin && transitions.admin[visit.status] && requiresAnotherManager(visit, user.uid, demo);
      return <span className="cell-detail">{needsReview ? 'Another manager must handle your visit.' : 'No actions'}</span>;
    }
    return options.map(status => {
      const { icon: ActionIcon, danger, label } = actions[status];
      return <button type="button" className={`button small ${danger ? 'danger-outline' : 'primary'}`} key={status} onClick={() => {
        setSuccess('');
        setSelection({ visit, status });
      }}><ActionIcon size={15} aria-hidden="true" />{label}</button>;
    });
  }

  if (loading) return <Loading>Loading visit records…</Loading>;
  if (error) return <div className="table-feedback"><Feedback>{error}</Feedback>
    <button className="button secondary" onClick={retry} type="button">Refresh records</button></div>;
  return <>
    {fromCache && <div className="table-feedback"><Feedback kind="info">Showing cached records. Live changes will appear once Firestore reconnects.</Feedback></div>}
    {success && <div className="table-feedback"><Feedback kind="success">{success}</Feedback></div>}
    {visits.length === 0 ? <EmptyState title={emptyTitle} text={emptyText} action={emptyAction} /> : (
      <div className="table-shell">
        <table className="visits-table" aria-label={admin ? 'Visitor records' : 'Your visits'} role="table">
          <thead role="rowgroup"><tr role="row">
            <th scope="col" role="columnheader">{admin ? 'Visitor' : 'Host'}</th>
            <th scope="col" role="columnheader">{admin ? 'Host & purpose' : 'Purpose'}</th>
            <th scope="col" role="columnheader">Scheduled (IST)</th>
            <th scope="col" role="columnheader">Status</th>
            {allowActions && <th scope="col" role="columnheader">Actions</th>}
          </tr></thead>
          <tbody role="rowgroup">
            <AnimatePresence initial={false}>{visits.map(visit => <motion.tr key={visit.id} role="row" layout="position"
              initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, pointerEvents: 'none' }} transition={{ duration: reduced ? 0 : .2 }}>
              <td role="cell" className="cell-identity">
                <span className="mobile-cell-label" aria-hidden="true">{admin ? 'Visitor' : 'Host'}</span>
                <strong>{admin ? visit.visitorName : visit.host}</strong>
                {admin && visit.organisation && <span className="cell-detail">{visit.organisation}</span>}
                {admin && visit.contactNumber && <span className="cell-detail">{visit.contactNumber}</span>}
              </td>
              <td role="cell" className="cell-purpose">
                <span className="mobile-cell-label" aria-hidden="true">{admin ? 'Host & purpose' : 'Purpose'}</span>
                {admin && <strong>{visit.host}</strong>}
                <span className={admin ? 'cell-detail' : ''}>{visit.purpose}</span>
              </td>
              <td role="cell" className="cell-time">
                <span className="mobile-cell-label" aria-hidden="true">Scheduled (IST)</span>
                <span className="visit-time"><CalendarCheck size={15} aria-hidden="true" />{formatStamp(visit.scheduledAt)}</span>
                {(visit.checkedInAt || visit.checkedOutAt) && <>
                  {visit.checkedInAt && <span className="cell-detail">In: {formatStamp(visit.checkedInAt)}</span>}
                  {visit.checkedOutAt && <span className="cell-detail">Out: {formatStamp(visit.checkedOutAt)}</span>}
                </>}
              </td>
              <td role="cell" className="cell-status">
                <span className="mobile-cell-label" aria-hidden="true">Status</span>
                <StatusBadge key={visit.status} status={visit.status} />
                <button type="button" className="button small secondary pass-link" onClick={() => setJourney(visit)}>View timeline</button>
                {!admin && canShowPass(visit, fromCache) && <button type="button" className="button small secondary pass-link" onClick={() => setPassId(visit.id)}>View pass</button>}
                {visit.syncing && <span className="cell-detail"><Clock3 size={13} aria-hidden="true" /> Syncing</span>}
                {visit.status === 'rejected' && visit.rejectionReason && <span className="cell-detail">Reason: {visit.rejectionReason}</span>}
              </td>
              {allowActions && <td role="cell" className="cell-actions">
                <span className="mobile-cell-label" aria-hidden="true">Actions</span>
                <div className="action-buttons">{renderActions(visit)}</div>
              </td>}
            </motion.tr>)}</AnimatePresence>
          </tbody>
        </table>
      </div>
    )}
    {selection && <VisitDialog selection={selection} onClose={() => setSelection(null)} onSuccess={message => {
      setSelection(null);
      setSuccess(message);
    }} />}
    {passId && <VisitorPass visit={authorizedVisits.find(visit => visit.id === passId)} fromCache={fromCache} demo={demo} onClose={() => setPassId(null)} />}
    {journey && <VisitJourney visit={authorizedVisits.find(visit => visit.id === journey.id) ?? journey}
      demo={demo} admin={admin} onClose={() => setJourney(null)} />}
  </>;
}
