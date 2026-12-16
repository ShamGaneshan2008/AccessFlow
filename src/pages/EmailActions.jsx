import { useContext, useEffect, useState } from 'react';
import { KeyRound, MailCheck } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Feedback, Loading, PublicHeader } from '../components/Common';
import { PasswordInput } from '../components/PasswordInput';
import { AuthContext } from '../context/AuthContext';
import { authenticationMessage } from '../lib/errors';
import { isManagerContinuation, portalLogin, portalRecovery, portalVerification } from '../lib/authPortals';
import { maximumPasswordLength, minimumPasswordLength, passwordError } from '../lib/passwords';
import { checkResetAction, requestReset, resetPassword, verifyEmailAction } from '../services/authentication';

function EmailPanel({ title, description, icon: Icon = MailCheck, children }) {
  return <><PublicHeader /><main className="auth-main" id="main"><section className="auth-card">
    <div className="tile-icon"><Icon size={23} aria-hidden="true" /></div>
    <h1>{title}</h1><p className="auth-description">{description}</p>
    {children}
  </section></main></>;
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const manager = params.get('portal') === 'manager';
  const { user, verified, loading, resendVerification, refreshVerification, verificationSentAt, verificationDeliveryFailed, logout } = useContext(AuthContext);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const seconds = Math.min(60, Math.max(0, Math.ceil(((verificationSentAt ?? 0) + 60_000 - now) / 1000)));
  const coolingDown = seconds > 0;
  useEffect(() => {
    if (!coolingDown) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [coolingDown]);
  useEffect(() => {
    if (loading || !user || verified) return;
    const checkOnFocus = () => { refreshVerification().catch(() => {}); };
    checkOnFocus();
    window.addEventListener('focus', checkOnFocus);
    return () => window.removeEventListener('focus', checkOnFocus);
  }, [loading, user, verified, refreshVerification]);

  if (loading) return <EmailPanel title="Check your email" description="Checking your session."><Loading /></EmailPanel>;
  if (!user || verified) return <Navigate replace to={portalLogin(manager)} />;

  async function run(action) {
    setBusy(action);
    setError('');
    setMessage('');
    try {
      if (action === 'send') {
        await resendVerification(manager);
        setNow(Date.now());
        setMessage('Verification email sent. Check your inbox and spam folder.');
      } else if (action === 'refresh') {
        if (!await refreshVerification()) setMessage('Verification is still pending. Open the link in your email and check again.');
      } else await logout();
    } catch (failure) { setError(authenticationMessage(failure)); }
    finally { setBusy(''); }
  }

  const deliveryError = error || (verificationDeliveryFailed && 'AccessFlow could not send the verification email. Try resending it.');
  return <EmailPanel title="Verify your email" description={<>Confirm <strong>{user.email}</strong> using the link in your verification email. You can request a new link below.</>}>
    {deliveryError && <Feedback>{deliveryError}</Feedback>}
    {message && <Feedback kind="info">{message}</Feedback>}
    <div className="email-actions">
      <button className="button primary" type="button" disabled={Boolean(busy)} onClick={() => run('refresh')}>{busy === 'refresh' ? 'Checking…' : 'Check verification'}</button>
      <button className="button secondary" type="button" disabled={Boolean(busy) || seconds > 0} onClick={() => run('send')}>{seconds > 0 ? `Resend in ${seconds}s` : busy === 'send' ? 'Sending…' : 'Resend verification email'}</button>
      <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => run('signout')}>Sign out</button>
    </div>
  </EmailPanel>;
}

export function ForgotPassword() {
  const [params] = useSearchParams();
  const manager = params.get('portal') === 'manager';
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy || sent) return;
    setBusy(true);
    setError('');
    try { await requestReset(email, manager); setSent(true); }
    catch (failure) { setError(authenticationMessage(failure)); }
    finally { setBusy(false); }
  }

  return <EmailPanel title="Reset your password" icon={KeyRound} description="Enter the email address you use for AccessFlow.">
    {error && <Feedback>{error}</Feedback>}
    {sent ? <Feedback kind="success">If an account can receive a reset email at that address, a link will arrive shortly. Check your inbox and spam folder.</Feedback>
      : <form className="auth-form" onSubmit={submit}>
        <label>Email address<input type="email" required maxLength={254} autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
        <button className="button primary" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
      </form>}
    <Link className="text-button email-back" to={portalLogin(manager)}>Back to sign in</Link>
  </EmailPanel>;
}

export function EmailAction() {
  const [params] = useSearchParams();
  const code = params.get('oobCode');
  const mode = params.get('mode');
  const manager = isManagerContinuation(params.get('continueUrl'), window.location.origin);
  const { key } = useLocation();
  return <EmailActionForm key={key} code={code} mode={mode} manager={manager} />;
}

function EmailActionForm({ code, mode, manager }) {
  const navigate = useNavigate();
  const { user, logout, refreshVerification } = useContext(AuthContext);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const isReset = mode === 'resetPassword';
  useEffect(() => {
    if (!isReset || !code) return;
    let active = true;
    checkResetAction(code).then(() => { if (active) setReady(true); }, failure => {
      if (active) setError(authenticationMessage(failure));
    });
    return () => { active = false; };
  }, [isReset, code]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    if (isReset) {
      const invalid = passwordError(password, confirmation);
      if (invalid) { setError(invalid); return; }
    }
    setError('');
    setBusy(true);
    try {
      if (isReset) {
        await resetPassword(code, password);
        if (user) await logout();
      } else {
        await verifyEmailAction(code);
        if (user) await refreshVerification().catch(() => false);
      }
      navigate(!isReset && user ? portalVerification(manager) : portalLogin(manager), { replace: true, state: { action: isReset ? 'reset' : 'verified' } });
    } catch (failure) { setError(authenticationMessage(failure)); }
    finally { setBusy(false); }
  }

  if (!code || (!isReset && mode !== 'verifyEmail')) return <EmailPanel title="Invalid email link" description="Request a fresh link from AccessFlow."><Link className="button primary" to="/login">Go to sign in</Link></EmailPanel>;

  return <EmailPanel title={isReset ? 'Choose a new password' : 'Confirm your email address'} description={isReset ? 'Create a new AccessFlow password with at least 12 characters.' : 'Confirm the email address associated with this verification link.'}>
    {error && <Feedback>{error}</Feedback>}
    {isReset && !ready && !error && <Loading>Checking the link…</Loading>}
    {(!isReset || ready) && <form className="auth-form" onSubmit={submit}>
      {isReset && <>
        <PasswordInput label="New password" value={password} onChange={event => setPassword(event.target.value)} minLength={minimumPasswordLength} maxLength={maximumPasswordLength} autoComplete="new-password" />
        <PasswordInput label="Confirm password" value={confirmation} onChange={event => setConfirmation(event.target.value)} maxLength={maximumPasswordLength} autoComplete="new-password" />
      </>}
      <button className="button primary" disabled={busy}>{busy ? 'Confirming…' : isReset ? 'Save new password' : 'Confirm email'}</button>
    </form>}
    <Link className="text-button email-back" to={isReset ? portalRecovery(manager) : portalVerification(manager)}>Request a fresh link</Link>
  </EmailPanel>;
}
