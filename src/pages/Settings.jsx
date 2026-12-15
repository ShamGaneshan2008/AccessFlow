import { useContext, useRef, useState } from 'react';
import { Copy, ShieldCheck, UserRound } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { Feedback, PageHeader } from '../components/Common';
import { AccountSecurity } from '../components/AccountSecurity';
import { updateProfileName } from '../services/profiles';
import { limits } from '../services/visits';

export function Settings() {
  const { user, profile, role } = useContext(AuthContext);
  const [displayName, setDisplayName] = useState(profile.displayName ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const accountIdField = useRef(null);
  const photo = [user.photoURL, ...user.providerData.map(provider => provider.photoURL)].find(url => url?.startsWith('https://'));
  async function copyAccountId() {
    try {
      await navigator.clipboard.writeText(user.uid);
      setCopyStatus('Account ID copied.');
    } catch {
      accountIdField.current?.focus();
      accountIdField.current?.select();
      setCopyStatus('Account ID selected. Copy it manually.');
    }
  }
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setSaved(false);
    setError('');
    if (!displayName.trim()) { setError('Enter your full name.'); return; }
    setBusy(true);
    try { await updateProfileName(user.uid, displayName); setSaved(true); }
    catch { setError('Could not save your name. Check your connection and try again.'); }
    finally { setBusy(false); }
  }
  return <>
    <PageHeader eyebrow="YOUR ACCOUNT" title="Profile & settings" description="Keep your account details up to date." />
    <div className="request-layout">
      <section className="form-panel" aria-labelledby="profile-heading">
        <header className="record-header"><div><h2 id="profile-heading">Personal details</h2><p>Your name is used for new visit requests. Existing records keep their original details.</p></div></header>
        <form className="request-form" onSubmit={submit}>
          {error && <Feedback>{error}</Feedback>}
          {saved && <Feedback kind="success">Profile updated.</Feedback>}
          <label>Full name<input value={displayName} onChange={event => { setDisplayName(event.target.value); setSaved(false); }} maxLength={limits.displayName} autoComplete="name" required disabled={busy} /></label>
          <label>Verified email address<input value={user.email ?? ''} type="email" readOnly /></label>
          <p className="field-hint">To change your sign-in email or access role, contact the site owner.</p>
          <div className="form-actions"><button className="button primary" type="submit" disabled={busy}><UserRound size={17} aria-hidden />{busy ? 'Saving…' : 'Save profile'}</button></div>
        </form>
      </section>
      <aside className="request-aside">
        {photo ? <img className="profile-photo" src={photo} alt="Account profile" width="56" height="56" referrerPolicy="no-referrer" />
          : <div className="tile-icon"><ShieldCheck size={22} aria-hidden /></div>}
        <h2>Workspace settings</h2>
        <dl className="settings-details"><dt>Access role</dt><dd>{role === 'admin' ? 'Administrator' : 'Visitor'}</dd><dt>Time zone</dt><dd>Indian Standard Time (IST)</dd><dt>Account security</dt><dd>Use the Sign out button when you finish on a shared device.</dd></dl>
      </aside>
    </div>
    <section className="form-panel" aria-labelledby="account-id-heading">
      <header className="record-header"><div><h2 id="account-id-heading">Account identifier</h2><p>Share this only with your AccessFlow owner if they need to change your role.</p></div></header>
      <div className="request-form">
        <div className="account-id-share">
          <label>Account ID<input ref={accountIdField} value={user.uid} readOnly spellCheck={false} /></label>
          <button type="button" className="button secondary" onClick={copyAccountId}><Copy size={17} aria-hidden="true" />Copy account ID</button>
        </div>
        <p className="field-hint" role="status">{copyStatus}</p>
      </div>
    </section>
    <AccountSecurity user={user} />
  </>;
}
