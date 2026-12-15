import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Feedback } from './Common';
import { PasswordInput } from './PasswordInput';
import { authenticationMessage } from '../lib/errors';
import { maximumPasswordLength, minimumPasswordLength, passwordError } from '../lib/passwords';
import { changePassword, connectGoogle } from '../services/authentication';

export function AccountSecurity({ user }) {
  const [mode, setMode] = useState('');
  const [fields, setFields] = useState({ current: '', password: '', confirm: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const providers = user.providerData.map(provider => provider.providerId);
  const passwordAccount = providers.includes('password');
  const googleAccount = providers.includes('google.com');

  function select(mode) {
    setMode(mode);
    setFields({ current: '', password: '', confirm: '' });
    setError('');
    setMessage('');
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (mode === 'password') {
      const invalid = passwordError(fields.password, fields.confirm);
      if (invalid) { setError(invalid); return; }
    }
    setBusy(true);
    try {
      if (mode === 'password') await changePassword(user, fields.current, fields.password);
      else await connectGoogle(user, fields.current);
      const success = mode === 'password' ? 'Your AccessFlow password was updated.' : 'Google is connected to this AccessFlow account.';
      select('');
      setMessage(success);
    } catch (failure) { setError(authenticationMessage(failure, { google: mode === 'google' })); }
    finally { setBusy(false); }
  }

  const update = field => event => setFields(previous => ({ ...previous, [field]: event.target.value }));
  return <section className="form-panel" aria-labelledby="security-heading">
    <header className="record-header"><div><h2 id="security-heading">Sign-in methods</h2><p>Manage how you sign in to this account.</p></div></header>
    <div className="request-form">
      {message && <Feedback kind="success">{message}</Feedback>}
      <ul className="provider-list">
        {passwordAccount && <li>Email and AccessFlow password</li>}
        {googleAccount && <li>Google</li>}
      </ul>
      {passwordAccount && <div className="action-buttons">
        <button className="button secondary" type="button" disabled={busy} onClick={() => select('password')}>Change password</button>
        {!googleAccount && <button className="button secondary" type="button" disabled={busy} onClick={() => select('google')}>Connect Google</button>}
      </div>}
      {mode && <form className="auth-form" onSubmit={submit}>
        <p className="field-hint">Confirm your current AccessFlow password before making this change.</p>
        {error && <Feedback>{error}</Feedback>}
        <PasswordInput label="Current password" value={fields.current} onChange={update('current')} disabled={busy} autoComplete="current-password" />
        {mode === 'password' && <>
          <PasswordInput label="New password" value={fields.password} onChange={update('password')} disabled={busy} minLength={minimumPasswordLength} maxLength={maximumPasswordLength} autoComplete="new-password" />
          <PasswordInput label="Confirm new password" value={fields.confirm} onChange={update('confirm')} disabled={busy} maxLength={maximumPasswordLength} autoComplete="new-password" />
        </>}
        <div className="action-buttons">
          <button className="button primary" disabled={busy}>{busy ? 'Working…' : mode === 'password' ? 'Save new password' : 'Verify and connect Google'}</button>
          <button className="button secondary" type="button" disabled={busy} onClick={() => select('')}>Cancel</button>
        </div>
        <Link className="text-button" to="/forgot-password">Forgot your AccessFlow password?</Link>
      </form>}
    </div>
  </section>;
}
