import { useContext, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { Feedback, Loading, PageHeader, PublicHeader } from '../components/Common';
import { AuthContext } from '../context/AuthContext';
import { formatStamp } from '../lib/time';
import { requestManagerAccess, reviewManagerAccess, watchManagerRequest, watchManagerRequests } from '../services/managerRequests';

const labels = { pending: 'Pending Approval', approved: 'Approved', rejected: 'Rejected' };

function AccessPanel({ children }) {
  return <><PublicHeader><Link className="button secondary" to="/manager/login">Visitor Manager Login</Link></PublicHeader>
    <main className="center-main" id="main"><section className="state-panel">
      <h1>Request Manager Access</h1>
      {children}
    </section></main>
  </>;
}

export function RequestManagerAccess() {
  const { user, verified, role, loading, error } = useContext(AuthContext);
  if (loading) return <AccessPanel><Loading>Checking your account…</Loading></AccessPanel>;
  if (error) return <AccessPanel><Feedback>{error}</Feedback></AccessPanel>;
  if (!user) return <AccessPanel>
    <p>Sign in with a verified AccessFlow account to submit a request or see its status.</p>
    <Link className="button primary" to="/manager/login?request=1">Sign in to request access</Link>
    <Link className="text-button" to="/visitor/login?mode=register">Create a Visitor account</Link>
  </AccessPanel>;
  if (!verified) return <Navigate to="/verify-email?portal=manager" replace />;
  if (!role) return <Navigate to="/visitor" replace />;
  if (role === 'admin') return <AccessPanel>
    <Feedback kind="success">Approved</Feedback>
    <p>You have Visitor Manager access.</p>
    <Link className="button primary" to="/admin">Open Visitor Manager dashboard</Link>
  </AccessPanel>;
  return <AccessPanel><RequestForm key={user.uid} user={user} /></AccessPanel>;
}

function RequestForm({ user }) {
  const [record, setRecord] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => watchManagerRequest(user.uid, request => setRecord({ request }),
    () => setRecord({ error: 'Could not load your access request. Refresh the page and try again.' })), [user.uid]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try { await requestManagerAccess(user, note); }
    catch { setError('Could not submit your access request. Try again.'); }
    finally { setBusy(false); }
  }

  if (!record) return <Loading>Checking your access request…</Loading>;
  if (record.error) return <Feedback>{record.error}</Feedback>;
  if (record.request) {
    const { status } = record.request;
    // The current role controls access even when an earlier approval is still on file.
    if (status === 'approved') return <>
      <Feedback kind="info">Manager access is inactive</Feedback>
      <p>Your request was approved, but your account currently has Visitor access. Contact a manager for help.</p>
      <Link className="button secondary" to="/visitor">Open Visitor dashboard</Link>
    </>;
    return <>
      <Feedback kind="info">{labels[status]}</Feedback>
      <p>{status === 'pending' ? 'An administrator will review your request.'
        : 'An administrator declined your request. Contact them if you have questions.'}</p>
      <Link className="button secondary" to="/visitor">Open Visitor dashboard</Link>
    </>;
  }
  return <form className="auth-form" onSubmit={submit}>
    <p>Request Visitor Manager access for <strong>{user.email}</strong>.</p>
    <label>Why do you need access? <span className="optional">(optional)</span>
      <textarea rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)} disabled={busy} />
    </label>
    {error && <Feedback>{error}</Feedback>}
    <button className="button primary" disabled={busy}>{busy ? 'Submitting…' : 'Submit access request'}</button>
  </form>;
}

export function ManagerAccessReview() {
  const { user } = useContext(AuthContext);
  const [records, setRecords] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => watchManagerRequests(setRecords,
    () => setError('Could not load manager access requests. Refresh the page and try again.')), []);

  return <>
    <PageHeader title="Manager access requests" description="Review requests from verified AccessFlow accounts." />
    {error && <Feedback>{error}</Feedback>}
    {!records && !error && <Loading>Loading access requests…</Loading>}
    {records && <section className="record-panel insight-content" aria-label="Access requests">
      {records.length === 0 ? <p>No manager access requests yet.</p> : <ul className="activity-list">
        {[...records.filter(item => item.status === 'pending'), ...records.filter(item => item.status !== 'pending')]
          .map(item => <ReviewRow key={item.uid} item={item} user={user} />)}
      </ul>}
    </section>}
  </>;
}

function ReviewRow({ item, user }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function review(decision) {
    setSaving(true);
    setError('');
    try { await reviewManagerAccess(item.uid, user, decision); }
    catch (failure) {
      setError(failure.message === 'This request has already been reviewed.' ? failure.message : 'Could not save the decision. Check the current request and try again.');
    }
    finally { setSaving(false); }
  }
  return <li className="manager-request-row">
    <div>
      <strong>{item.displayName}</strong>
      <p>{item.email}</p>
      {item.note && <p>{item.note}</p>}
      <p>{labels[item.status]} · {formatStamp(item.reviewedAt || item.createdAt)} IST</p>
      {error && <Feedback>{error}</Feedback>}
    </div>
    {item.status === 'pending' && item.uid !== user.uid && <div className="action-buttons">
      <button type="button" className="button primary" disabled={saving} onClick={() => review('approved')}>Approve access</button>
      <button type="button" className="button danger-outline" disabled={saving} onClick={() => review('rejected')}>Reject access</button>
    </div>}
  </li>;
}
