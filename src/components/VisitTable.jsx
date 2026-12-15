import { useContext, useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, CalendarCheck, Check, Clock3, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { VisitsContext } from '../context/VisitsContext';
import { visitErrorMessage } from '../lib/errors';
import { formatStamp } from '../lib/time';
import { canShowPass } from '../lib/visitViews';
import { changeVisitStatus, limits } from '../services/visits';
import { EmptyState, Feedback, Loading, StatusBadge } from './Common';
import { VisitorPass } from './VisitorPass';

const actions = {
  approved: { label: 'Approve', title: 'Approve visit?', success: 'Visit approved.', description: 'The visitor will be able to see the approval in their dashboard.', icon: Check },
  rejected: { label: 'Reject', title: 'Reject visit?', success: 'Visit rejected.', description: 'The visitor will see the rejection and any reason you provide.', icon: X, danger: true },
  cancelled: { label: 'Cancel request', title: 'Cancel this request?', success: 'Visit request cancelled.', description: 'The request will remain in your history but can no longer be approved.', icon: X, danger: true },
  checked_in: { label: 'Check in', title: 'Check in visitor?', success: 'Visitor checked in.', description: 'This records the current time as their arrival and adds them to on-site occupancy.', icon: ArrowDownToLine },
  checked_out: { label: 'Check out', title: 'Check out visitor?', success: 'Visitor checked out.', description: 'This records the current time as their departure and removes them from on-site occupancy.', icon: ArrowUpFromLine },
};

function availableActions(visit, admin) {
  if (visit.syncing) return [];
  if (!admin) return visit.status === 'pending' ? ['cancelled'] : [];
  if (visit.status === 'pending') return ['approved', 'rejected'];
  if (visit.status === 'approved') return ['checked_in'];
  if (visit.status === 'checked_in') return ['checked_out'];
  return [];
}

function VisitDialog({ selection, onClose, onSuccess }) {
  const { user } = useContext(AuthContext);
  const dialog = useRef(null);
  const dismissButton = useRef(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { visit, status } = selection;
  const action = actions[status];
  const Icon = action.icon;
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    dismissButton.current?.focus();
    return () => { if (element.open) element.close(); };
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await changeVisitStatus(visit.id, status, user, reason);
      onSuccess(action.success);
    } catch (failure) {
      setError(visitErrorMessage(failure));
      setBusy(false);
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
        <button ref={dismissButton} type="button" className="button secondary" onClick={onClose} disabled={busy}>Keep unchanged</button>
        <button type="submit" className={`button ${action.danger ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Saving…' : action.label}</button>
      </div>
    </form>
  </dialog>;
}

export function VisitTable({ visits, admin = false, emptyTitle, emptyText, emptyAction, allowActions = true }) {
  const { visits: authorizedVisits, loading, error, fromCache, retry } = useContext(VisitsContext);
  const [selection, setSelection] = useState(null);
  const [success, setSuccess] = useState('');
  const [passId, setPassId] = useState(null);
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
            {visits.map(visit => <tr key={visit.id} role="row">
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
                <StatusBadge status={visit.status} />
                {!admin && canShowPass(visit, fromCache) && <button type="button" className="button small secondary pass-link" onClick={() => setPassId(visit.id)}>View pass</button>}
                {visit.syncing && <span className="cell-detail"><Clock3 size={13} aria-hidden="true" /> Syncing</span>}
                {visit.status === 'rejected' && visit.rejectionReason && <span className="cell-detail">Reason: {visit.rejectionReason}</span>}
              </td>
              {allowActions && <td role="cell" className="cell-actions">
                <span className="mobile-cell-label" aria-hidden="true">Actions</span>
                <div className="action-buttons">
                  {availableActions(visit, admin).map(status => {
                    const ActionIcon = actions[status].icon;
                    return <button type="button" className={`button small ${actions[status].danger ? 'danger-outline' : 'secondary'}`} key={status} onClick={() => {
                      setSuccess('');
                      setSelection({ visit, status });
                    }}><ActionIcon size={15} aria-hidden="true" />{actions[status].label}</button>;
                  })}
                  {availableActions(visit, admin).length === 0 && <span className="cell-detail">No actions</span>}
                </div>
              </td>}
            </tr>)}
          </tbody>
        </table>
      </div>
    )}
    {selection && <VisitDialog selection={selection} onClose={() => setSelection(null)} onSuccess={message => {
      setSelection(null);
      setSuccess(message);
    }} />}
    {passId && <VisitorPass visit={authorizedVisits.find(visit => visit.id === passId)} fromCache={fromCache} onClose={() => setPassId(null)} />}
  </>;
}
