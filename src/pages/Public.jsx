import { useContext, useState } from 'react';
import {
  ArrowRight, CalendarPlus, CircleAlert, ClipboardList, DoorOpen, KeyRound, ShieldCheck, Users,
} from 'lucide-react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { authenticationMessage } from '../lib/errors';
import { portalLogin, portalRecovery, portalVerification } from '../lib/authPortals';
import { AuthContext } from '../context/AuthContext';
import { Feedback, Loading, PublicFooter, PublicHeader } from '../components/Common';
import { PasswordInput } from '../components/PasswordInput';
import { maximumPasswordLength, minimumPasswordLength, passwordError, passwordStrength } from '../lib/passwords';
import { limits } from '../services/visits';
import { ProductPreview } from '../components/ProductPreview';
import { Reveal } from '../components/Motion';

export function dashboardPath(role) { return role === 'admin' ? '/admin' : '/visitor'; }

const process = [
  { title: 'Request a visit', text: 'Enter your host, purpose and a time that works for you.', icon: CalendarPlus },
  { title: 'Get a decision', text: 'Security reviews the request. You can check its status without calling ahead.', icon: ShieldCheck },
  { title: 'Arrive and depart', text: 'Security records your arrival and departure in the same visit record.', icon: DoorOpen },
];

export function Landing() {
  const { user, verified, role, loading, error } = useContext(AuthContext);
  if (!loading && user && !verified) return <Navigate replace to="/verify-email" />;
  if (!loading && user && role && !error) return <Navigate replace to={dashboardPath(role)} />;
  return <>
    <PublicHeader>
      <a href="#experience" className="text-button landing-nav">The experience</a>
      <Link to="/login" className="text-button">Sign in</Link>
      <Link to="/register" className="button primary nav-create">Create account <ArrowRight size={16} aria-hidden /></Link>
    </PublicHeader>
    <main id="main" className="landing-main">
      {loading ? <Loading>Checking your session…</Loading> : <>
        <section className="hero">
          <Reveal className="hero-copy">
            <div className="hero-kicker"><span />A BETTER WAY TO WELCOME</div>
            <h1>Every arrival.<br /><span>Considered.</span></h1>
            <p>From the first request to the final goodbye. A composed, connected workspace for visitors and the people who welcome them.</p>
            <div className="hero-actions">
              <Link className="button primary" to={portalLogin(false)}><Users size={17} aria-hidden />Visitor login</Link>
              <Link className="button secondary" to={portalLogin(true)}><ShieldCheck size={17} aria-hidden />Visitor Manager login</Link>
            </div>
            <div className="hero-assurance"><ShieldCheck size={16} aria-hidden />Verified accounts. Clear permissions. Confident arrivals.</div>
          </Reveal>
          <Reveal delay={.08}><ProductPreview /></Reveal>
        </section>
        <section className="principles-strip" aria-label="Product capabilities"><span>BUILT AROUND YOUR FRONT DESK</span><span><ShieldCheck size={17} />Role-based access</span><span><ClipboardList size={17} />A traceable visit history</span><span><DoorOpen size={17} />Real-time visit status</span></section>
        <section className="steps-section" id="experience" aria-labelledby="steps-title">
          <Reveal className="section-intro"><div><p className="eyebrow">A SINGLE, CONNECTED JOURNEY</p><h2 id="steps-title">Good visits start<br />before the door.</h2></div><p>Less uncertainty for your visitors.<br />More clarity for your reception team.</p></Reveal>
          <div className="feature-grid">
            {process.map(({ title, text, icon: Icon }, index) => <Reveal key={title} delay={index * .06}><article className="feature-card">
              <div className="feature-topline"><div className="tile-icon"><Icon size={21} aria-hidden="true" /></div><span>0{index + 1}</span></div>
              <h3>{title}</h3><p>{text}</p>
            </article></Reveal>)}
          </div>
        </section>
        <section className="landing-close"><div><p className="eyebrow">WELCOME TO ACCESSFLOW</p><h2>A thoughtful first impression.<br />An effortless next visit.</h2></div><Link to="/login" className="button primary">Find your workspace<ArrowRight size={17} /></Link></section>
      </>}
    </main>
    <PublicFooter />
  </>;
}

export function PortalSelection() {
  const portals = [
    { manager: false, title: 'Visitor Login', description: 'Request a visit, track its status, and open your visitor pass.', icon: Users },
    { manager: true, title: 'Visitor Manager Login', description: 'Review visit requests and record arrivals and departures.', icon: ShieldCheck },
  ];
  return <>
    <PublicHeader />
    <main id="main" className="portal-selection">
      <header>
        <h1>Sign in to AccessFlow</h1>
        <p>Choose the portal for your account.</p>
      </header>
      <div className="portal-options">
        {portals.map(({ manager, title, description, icon: Icon }) => <article className="portal-option" key={title}>
          <div className="tile-icon"><Icon size={24} aria-hidden="true" /></div>
          <h2>{title}</h2>
          <p>{description}</p>
          <Link className="button primary" to={portalLogin(manager)}>{title}<ArrowRight size={17} aria-hidden="true" /></Link>
        </article>)}
      </div>
    </main>
    <PublicFooter />
  </>;
}

export function AuthPage({ manager = false }) {
  const [params] = useSearchParams();
  const registration = !manager && params.get('mode') === 'register';
  return <AuthForm key={String(registration)} registration={registration} manager={manager} requesting={manager && params.get('request') === '1'} />;
}

function AuthForm({ registration, manager, requesting }) {
  const { user, verified, role, loading, error: sessionError, login, loginWithGoogle, register } = useContext(AuthContext);
  const { state } = useLocation();
  const [fields, setFields] = useState({ displayName: '', email: '', password: '', confirmPassword: '' });
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const Icon = manager ? ShieldCheck : registration ? Users : KeyRound;
  const otherMode = registration ? portalLogin(false) : '/visitor/login?mode=register';
  if (loading && !busy) return <><PublicHeader /><main id="main"><Loading>Checking your session…</Loading></main></>;
  if (!loading && user) {
    if (!verified) return <Navigate replace to={portalVerification(manager)} />;
    if (requesting) return <Navigate replace to="/manager/access" />;
    if (role === (manager ? 'admin' : 'visitor')) return <Navigate replace to={dashboardPath(role)} />;
    if (!manager && !role) return <Navigate replace to="/visitor" />;
    return <PortalAccess manager={manager} role={role} error={sessionError} />;
  }
  function update(event) {
    const { name, value } = event.target;
    setFields(previous => ({ ...previous, [name]: value }));
  }
  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (registration && !fields.displayName.trim()) {
      setError('Enter your full name.');
      return;
    }
    const invalid = registration && passwordError(fields.password, fields.confirmPassword);
    if (invalid) { setError(invalid); return; }
    setBusy('email');
    try {
      if (registration) await register(fields.displayName, fields.email, fields.password);
      else await login(fields.email, fields.password, remember);
    } catch (failure) {
      setError(authenticationMessage(failure));
    } finally {
      setBusy('');
    }
  }
  async function useGoogle() {
    if (busy) return;
    setBusy('google');
    setError('');
    try { await loginWithGoogle(remember); }
    catch (failure) { setError(authenticationMessage(failure, { google: true })); }
    finally { setBusy(''); }
  }
  return <>
    <PublicHeader>
      <Link to="/login" className="button secondary">Choose a portal</Link>
    </PublicHeader>
    <main className="auth-main auth-entry" id="main">
      <aside className={`auth-sidebar ${manager ? 'manager-portal' : 'visitor-portal'}`}>
        <p className="eyebrow">{manager ? 'THE RECEPTION WORKSPACE' : 'THE VISITOR WORKSPACE'}</p>
        <div className="tile-icon"><Icon size={24} aria-hidden="true" /></div>
        <h2>{manager ? 'A warm welcome. A clear overview.' : 'Your next visit starts here.'}</h2>
        <p>{manager ? 'Review pending requests, then check visitors in and out as they arrive and leave.' : 'Request a visit, follow its status, and show your pass at reception.'}</p>
        <ol className="portal-path">
          {(manager ? ['Review incoming requests', 'Check visitors in', 'Record departures'] : ['Send a request', 'Receive your pass', 'Check in at reception']).map(step => <li key={step}>{step}</li>)}
        </ol>
        <div className="auth-seal"><ShieldCheck size={19} aria-hidden /><span>Verified identity.<br />Access with intention.</span></div>
      </aside>
      <div className="auth-card">
        <h1>{manager ? 'Visitor Manager Login' : registration ? 'Create a visitor account' : 'Visitor Login'}</h1>
        <p className="auth-description">{manager ? 'Sign in with your authorized Visitor Manager account.' : registration ? 'Create an account to request and track visits.' : 'Continue with Google or enter your AccessFlow email and password.'}</p>
        {(error || sessionError) && <Feedback>{error || sessionError}</Feedback>}
        {!registration && state?.action === 'reset' && <Feedback kind="success">Password updated. Sign in with your new AccessFlow password.</Feedback>}
        {!registration && state?.action === 'verified' && <Feedback kind="success">Email verified. Sign in to open your workspace.</Feedback>}
        <button className="button secondary full-width google-button" type="button" disabled={Boolean(busy)} onClick={useGoogle}><span className="google-initial" aria-hidden="true">G</span>{busy === 'google' ? 'Opening Google…' : 'Continue with Google'}</button>
        <div className="auth-divider">or continue with email</div>
        <form onSubmit={handleSubmit} className="auth-form" aria-busy={Boolean(busy)}>
          {registration && <label>Full name <input name="displayName" type="text" value={fields.displayName} onChange={update} maxLength={limits.displayName} autoComplete="name" required /></label>}
          <label>Email address <input name="email" type="email" value={fields.email} onChange={update} maxLength={254} autoComplete="email" required /></label>
          <PasswordInput label="Password" name="password" value={fields.password} onChange={update} minLength={registration ? minimumPasswordLength : undefined} maxLength={registration ? maximumPasswordLength : undefined} autoComplete={registration ? 'new-password' : 'current-password'} aria-describedby={registration ? 'password-help' : undefined} />
          {registration && <><p className="field-hint" id="password-help">Create a separate AccessFlow password with at least 12 characters.{fields.password && <span className="password-strength" role="status"> Password strength {passwordStrength(fields.password)}</span>}</p>
            <PasswordInput label="Confirm password" name="confirmPassword" value={fields.confirmPassword} onChange={update} autoComplete="new-password" maxLength={maximumPasswordLength} /></>}
          {!registration && <div className="auth-options">
            <label className="remember-option"><input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} />Remember me</label>
            <Link to={portalRecovery(manager)}>Forgot password?</Link>
          </div>}
          <button className="button primary full-width" type="submit" disabled={Boolean(busy)}>
            {busy === 'email' ? 'Please wait…' : registration ? 'Create account' : 'Sign in'} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
        {!manager && <p className="auth-switch">
          {registration ? 'Already registered?' : 'New to AccessFlow?'}{' '}
          <Link to={otherMode}>{registration ? 'Sign in' : 'Create a visitor account'}</Link>
        </p>}
        {manager && !requesting && <p className="auth-switch"><Link to="/manager/access">Request Manager Access</Link></p>}
      </div>
    </main>
  </>;
}

function PortalAccess({ manager, role, error }) {
  const { logout, retryProfile } = useContext(AuthContext);
  const [signOutError, setSignOutError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const managerMessage = role === 'visitor'
    ? 'This account has Visitor access. Ask your organization’s AccessFlow administrator to approve it for Visitor Manager access, or sign out to use a different account.'
    : 'This account does not have Visitor Manager access. Finish setting up your verified Visitor account or sign out to use a different account.';
  async function signOut() {
    setSignOutError('');
    setSigningOut(true);
    try { await logout(); }
    catch (failure) { setSignOutError(authenticationMessage(failure)); }
    finally { setSigningOut(false); }
  }
  return <><PublicHeader><Link to="/login" className="button secondary">Choose a portal</Link></PublicHeader>
    <main id="main" className="center-main"><section className="state-panel">
      <div className="tile-icon"><ShieldCheck size={23} aria-hidden="true" /></div>
      <h1>{error ? 'Could not check access' : manager ? 'Visitor Manager access denied' : 'Use the Visitor Manager portal'}</h1>
      <p>{error || (manager ? managerMessage : 'Your account is a Visitor Manager account.')}</p>
      {signOutError && <Feedback>{signOutError}</Feedback>}
      <div className="state-actions">
        {error ? <button className="button primary" type="button" onClick={retryProfile}>Try again</button>
          : <Link className="button primary" to={portalLogin(role === 'admin')}>{role === 'admin' ? 'Visitor Manager Login' : 'Visitor Login'}</Link>}
        {manager && !error && role === 'visitor' && <Link className="button secondary" to="/manager/access">Request Manager Access</Link>}
        <button className="button secondary" type="button" onClick={signOut} disabled={signingOut}>Sign out</button>
      </div>
    </section></main>
  </>;
}

export function MissingPage() {
  const { role } = useContext(AuthContext);
  return <><PublicHeader /><main className="center-main" id="main"><section className="state-panel">
    <div className="tile-icon"><ClipboardList size={22} aria-hidden="true" /></div>
    <p className="eyebrow">404 · PAGE NOT FOUND</p>
    <h1>This page isn’t here</h1><p>Check the address or head back to a page you know.</p>
    <Link className="button primary" to={role ? dashboardPath(role) : '/'}>{role ? 'Open dashboard' : 'Back to home'} <ArrowRight size={17} aria-hidden="true" /></Link>
  </section></main></>;
}

export function SetupRequired({ message }) {
  return <><PublicHeader /><main className="center-main" id="main"><section className="state-panel">
    <div className="tile-icon"><CircleAlert size={23} aria-hidden="true" /></div>
    <p className="eyebrow">WORKSPACE SETUP</p><h1>Connect Firebase</h1><Feedback>{message}</Feedback>
  </section></main></>;
}
