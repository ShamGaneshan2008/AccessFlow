import { useContext, useEffect, useRef, useState } from 'react';
import { Search, ShieldCheck, UserRoundCog } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { Feedback, PageHeader } from '../components/Common';
import { findStaffAccount, setManagerAccess } from '../services/staffAccess';

const labelFor = role => role === 'admin' ? 'Manager' : 'Visitor';
const actionFor = role => role === 'admin' ? 'Revoke manager access' : 'Grant manager access';

function describeError(failure) {
  if (failure?.code === 'permission-denied') return 'AccessFlow did not allow the change. Confirm that you are the owner and the target is not another owner.';
  if (failure?.code === 'unavailable' || failure?.code === 'deadline-exceeded') return 'Could not reach Firestore. Reconnect and try again.';
  if (!failure?.code && failure instanceof Error) return failure.message;
  return 'Could not complete this request. Try again in a moment.';
}

function ChangeRoleDialog({ account, uid, onClose, onSaved }) {
  const dialog = useRef(null);
  const cancelButton = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const action = actionFor(account.role);
  const isRevoke = account.role === 'admin';
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    cancelButton.current?.focus();
    return () => { if (element.open) element.close(); };
  }, []);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const role = await setManagerAccess(account, uid);
      onSaved(role);
    } catch (failure) {
      setError(describeError(failure));
      setBusy(false);
    }
  }
  return <dialog ref={dialog} className="visit-dialog" aria-labelledby="staff-action-title" aria-describedby="staff-action-description"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <form onSubmit={submit}>
      <div className={`tile-icon ${isRevoke ? 'danger-icon' : ''}`}><UserRoundCog size={22} aria-hidden="true" /></div>
      <h2 id="staff-action-title">{action}?</h2>
      <p className="dialog-person">{account.displayName} <span>·</span> {account.email}</p>
      <p id="staff-action-description">{isRevoke
        ? 'This returns the account to Visitor access. They will lose the ability to access and manage other people’s visits.'
        : 'This account will be able to view visitor records, approve requests, and record check-ins and check-outs. They will not be able to grant staff access.'}</p>
      {error && <Feedback>{error}</Feedback>}
      <div className="dialog-actions">
        <button ref={cancelButton} type="button" className="button secondary" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="submit" className={`button ${isRevoke ? 'danger' : 'primary'}`} disabled={busy}>{busy ? 'Saving…' : action}</button>
      </div>
    </form>
  </dialog>;
}

export default function StaffAccess() {
  const { user } = useContext(AuthContext);
  const [accountId, setAccountId] = useState('');
  const [preview, setPreview] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function lookup(event) {
    event.preventDefault();
    if (loading || confirming) return;
    setLoading(true);
    setPreview(null);
    setError('');
    setSuccess('');
    try {
      const match = await findStaffAccount(accountId, user.uid);
      if (match) setPreview(match);
      else setError('No eligible AccessFlow profile was found for that Account ID. Ask the person to finish registration and verify their account before trying again.');
    } catch (failure) {
      setError(failure?.code === 'permission-denied' ? 'Could not look up this account. Confirm that you still have owner access.' : describeError(failure));
    } finally {
      setLoading(false);
    }
  }
  return <>
    <PageHeader eyebrow="OWNER WORKSPACE" title="Staff access" description="Grant or revoke manager access for a specific AccessFlow account." />
    <div className="request-layout">
      <section className="form-panel" aria-labelledby="staff-account-heading">
        <header className="record-header"><div><h2 id="staff-account-heading">Find an account</h2><p>Use the Account ID the person copied from Profile & settings.</p></div></header>
        <form className="request-form" onSubmit={lookup}>
          <label>Account ID<input name="accountId" value={accountId} onChange={event => {
            setAccountId(event.target.value);
            setPreview(null);
            setError('');
            setSuccess('');
          }} maxLength={132} disabled={loading} autoComplete="off" spellCheck={false} required /></label>
          <div className="form-actions"><button className="button primary" type="submit" disabled={!accountId.trim() || loading}>
            <Search size={17} aria-hidden="true" />{loading ? 'Finding account…' : 'Find account'}
          </button></div>
          {error && <Feedback>{error}</Feedback>}
          {success && <Feedback kind="success">{success}</Feedback>}
        </form>
        {preview && <section className="staff-preview" aria-labelledby="staff-preview-heading">
          <h3 id="staff-preview-heading">Matching account</h3>
          <dl className="settings-details">
            <dt>Full name</dt><dd>{preview.displayName}</dd>
            <dt>Email address</dt><dd>{preview.email}</dd>
            <dt>Current role</dt><dd>{labelFor(preview.role)}</dd>
          </dl>
          <button type="button" className={`button ${preview.role === 'admin' ? 'danger-outline' : 'primary'}`} onClick={() => setConfirming(true)}>
            {actionFor(preview.role)}
          </button>
        </section>}
      </section>
      <aside className="request-aside">
        <div className="tile-icon"><ShieldCheck size={22} aria-hidden="true" /></div>
        <h2>Choose staff carefully</h2>
        <ol>
          <li><strong>Get the Account ID</strong><span>Ask the person to finish registration and share their ID from Profile & settings.</span></li>
          <li><strong>Confirm the person</strong><span>Review their name, email address, and current role before making a change.</span></li>
          <li><strong>Grant only to trusted staff</strong><span>Managers can see visitor records and run the visit workflow but cannot manage other staff.</span></li>
        </ol>
      </aside>
    </div>
    {confirming && preview && <ChangeRoleDialog uid={user.uid} account={preview}
      onClose={() => setConfirming(false)} onSaved={role => {
        setConfirming(false);
        setPreview({ ...preview, role });
        setSuccess(role === 'admin' ? 'Manager access granted.' : 'Manager access revoked.');
      }} />}
  </>;
}
