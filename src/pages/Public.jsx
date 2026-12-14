import { useContext, useState } from 'react';
import {
  ArrowRight, CalendarPlus, CheckCheck, CircleAlert, ClipboardList, DoorOpen, KeyRound, ShieldCheck, Users,
} from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { authenticationMessage } from '../lib/errors';
import { AuthContext } from '../context/AuthContext';
import { Feedback, Loading, PublicFooter, PublicHeader } from '../components/Common';
import { limits } from '../services/visits';

export function dashboardPath(role) { return role === 'admin' ? '/admin' : '/visitor'; }

const process = [
  { title: 'Request a visit', text: 'Enter your host, purpose and a time that works for you.', icon: CalendarPlus },
  { title: 'Get a decision', text: 'Security reviews the request. You can check its status without calling ahead.', icon: ShieldCheck },
  { title: 'Arrive and depart', text: 'Security records your arrival and departure in the same visit record.', icon: DoorOpen },
];

export function Landing() {
  const { user, role, loading, error } = useContext(AuthContext);
  if (!loading && user && role && !error) return <Navigate replace to={dashboardPath(role)} />;
  return <>
    <PublicHeader>
      <Link to="/login" className="text-button">Sign in</Link>
      <Link to="/register" className="button primary nav-create">Create account <ArrowRight size={16} aria-hidden /></Link>
    </PublicHeader>
    <main id="main">
      {loading ? <Loading>Checking your session…</Loading> : <>
        <section className="hero">
          <div className="hero-copy">
            <div className="hero-kicker"><span aria-hidden /> VISITOR MANAGEMENT</div>
            <h1>Make every visit<br className="hero-break" /> <span>run smoothly.</span></h1>
            <p>Request, approve and track visits in one shared workspace. Know who’s expected and who’s on site, without the paper register.</p>
            <div className="hero-actions">
              <Link className="button primary" to="/register">Create visitor account <ArrowRight size={18} aria-hidden /></Link>
              <Link className="button secondary" to="/login">Sign in</Link>
            </div>
            <p className="hero-note"><ShieldCheck size={16} aria-hidden /> Role-based access for visitors and security teams</p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <div className="art-grid" />
            <div className="art-content">
              <div className="art-label"><span className="art-notch" /> HOW A VISIT WORKS</div>
              <div className="art-rows">
                {process.map(({ title, icon: Icon }, index) => <div key={title} className="art-row">
                  <div className="art-icon"><Icon size={21} /></div>
                  <span><small>STEP 0{index + 1}</small><strong>{title}</strong></span>
                  <CheckCheck size={19} className="art-check" />
                </div>)}
              </div>
            </div>
          </div>
        </section>
        <section className="steps-section" aria-labelledby="steps-title">
          <p className="eyebrow">THE VISIT WORKFLOW</p>
          <h2 id="steps-title">From request to check-out</h2>
          <div className="feature-grid">
            {process.map(({ title, text, icon: Icon }) => <article key={title} className="feature-card">
              <div className="tile-icon"><Icon size={21} aria-hidden="true" /></div>
              <h3>{title}</h3><p>{text}</p>
            </article>)}
          </div>
        </section>
      </>}
    </main>
    <PublicFooter />
  </>;
}

export function AuthPage({ registration = false }) {
  const { user, role, loading, error: sessionError, login, register } = useContext(AuthContext);
  const [fields, setFields] = useState({ displayName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const Icon = registration ? Users : KeyRound;
  if (loading && !busy) return <><PublicHeader /><main id="main"><Loading>Checking your session…</Loading></main></>;
  if (!loading && user) return <Navigate replace to={role ? dashboardPath(role) : '/visitor'} />;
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
    setBusy(true);
    try {
      if (registration) await register(fields.displayName, fields.email, fields.password);
      else await login(fields.email, fields.password);
    } catch (failure) {
      setError(authenticationMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return <>
    <PublicHeader>
      <Link to={registration ? '/login' : '/register'} className="button secondary">
        {registration ? 'Sign in' : 'Create account'}
      </Link>
    </PublicHeader>
    <main className="auth-main" id="main">
      <div className="auth-card">
        <div className="tile-icon"><Icon size={23} aria-hidden="true" /></div>
        <p className="eyebrow">{registration ? 'VISITOR REGISTRATION' : 'VISITOR & SECURITY ACCESS'}</p>
        <h1>{registration ? 'Create a visitor account' : 'Welcome back'}</h1>
        <p className="auth-description">{registration ? 'Set up your account to request and track your visits.' : 'Sign in to your AccessFlow workspace.'}</p>
        {(error || sessionError) && <Feedback>{error || sessionError}</Feedback>}
        <form onSubmit={handleSubmit} className="auth-form">
          {registration && <label>Full name <input name="displayName" type="text" value={fields.displayName} onChange={update} maxLength={limits.displayName} autoComplete="name" required /></label>}
          <label>Email address <input name="email" type="email" value={fields.email} onChange={update} maxLength={254} autoComplete="email" required /></label>
          <label>Password <input name="password" type="password" value={fields.password} onChange={update} minLength={registration ? 6 : undefined} autoComplete={registration ? 'new-password' : 'current-password'} aria-describedby={registration ? 'password-help' : undefined} required /></label>
          {registration && <p className="field-hint" id="password-help">Use at least six characters.</p>}
          <button className="button primary full-width" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : registration ? 'Create account' : 'Sign in'} <ArrowRight size={17} aria-hidden="true" />
          </button>
        </form>
        <p className="auth-switch">
          {registration ? 'Already registered?' : 'New to AccessFlow?'}{' '}
          <Link to={registration ? '/login' : '/register'}>{registration ? 'Sign in' : 'Create a visitor account'}</Link>
        </p>
      </div>
      <p className="auth-note"><ShieldCheck size={17} aria-hidden="true" /> Security team accounts are provisioned by the site owner.</p>
    </main>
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
