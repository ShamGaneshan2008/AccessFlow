import { Suspense, useContext, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight, BarChart3, Bell, CalendarCheck, CalendarClock, ChevronDown, ClipboardList, Clock3, DoorOpen, History,
  LayoutDashboard, LogOut, Plus, ScanQrCode, Settings, ShieldAlert, ShieldCheck, UserRound,
} from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { VisitsContext, VisitsProvider } from '../context/VisitsContext';
import { authenticationMessage } from '../lib/errors';
import { portalLogin, portalVerification } from '../lib/authPortals';
import { formatDashboardDate } from '../lib/time';
import { limits, subscribePendingCount } from '../services/visits';
import { Brand, Feedback, Loading, PublicHeader } from './Common';
import { ThemeToggle } from './ThemeToggle';

export function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const interval = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return now;
}

export function Guard({ role, demo }) {
  const auth = useContext(AuthContext);
  if (auth.loading) return <><PublicHeader /><main id="main"><Loading>Checking your session…</Loading></main></>;
  if (auth.user && !auth.verified) return <Navigate replace to={portalVerification(!demo && role === 'admin')} />;
  if (auth.error || (auth.user && !auth.role)) return <ProfileRecovery />;
  if (!auth.user) return <Navigate replace to={demo ? '/login' : portalLogin(role === 'admin')} />;
  if (demo) {
    if (auth.demoPending) return <><PublicHeader /><main id="main"><Loading>Checking demo access…</Loading></main></>;
    return auth.demoAllowed ? <Outlet /> : <Navigate replace to={`/${auth.role}`} />;
  }
  if (auth.role !== role) return <Navigate replace to={auth.role === 'admin' ? '/admin' : '/visitor'} />;
  return <Outlet />;
}

function ProfileRecovery() {
  const { user, error, logout, retryProfile, missingProfile, completeProfile } = useContext(AuthContext);
  const [signOutError, setSignOutError] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  async function finishRegistration(event) {
    event.preventDefault();
    if (saving) return;
    if (!displayName.trim()) {
      setSaveError('Enter your full name.');
      return;
    }
    setSaving(true);
    setSaveError('');
    try { await completeProfile(displayName); }
    catch { setSaveError('Could not save your profile. Check your connection and try again.'); }
    finally { setSaving(false); }
  }
  return <><PublicHeader /><main className="center-main" id="main"><section className="state-panel">
    <div className="tile-icon"><ShieldAlert size={25} aria-hidden="true" /></div>
    <p className="eyebrow">ACCESSFLOW ACCOUNT</p>
    <h1>{error ? 'Could not load access' : 'Your profile isn’t ready'}</h1>
    <Feedback>{error || (missingProfile
      ? 'Your sign-in account is ready. Enter your name to finish creating your visitor profile.'
      : 'Your account is signed in, but it has no valid AccessFlow role. Ask the site owner to finish creating your profile.')}</Feedback>
    {user && <p>Signed in as <strong>{user.email}</strong></p>}
    {missingProfile && <form onSubmit={finishRegistration} className="auth-form">
      <label>Full name<input value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={limits.displayName} autoComplete="name" required disabled={saving} /></label>
      {saveError && <Feedback>{saveError}</Feedback>}
      <button type="submit" className="button primary" disabled={saving}>{saving ? 'Saving…' : 'Finish registration'}</button>
    </form>}
    {signOutError && <Feedback>{signOutError}</Feedback>}
    <div className="state-actions">
      <button type="button" className="button primary" disabled={saving} onClick={user ? retryProfile : () => window.location.reload()}>Try again</button>
      {user && <button type="button" className="button secondary" disabled={saving} onClick={() => logout().catch(failure => setSignOutError(authenticationMessage(failure)))}>Sign out</button>}
    </div>
  </section></main></>;
}

const overview = { path: '', label: 'Overview', icon: LayoutDashboard, end: true };
const notifications = { path: '/notifications', label: 'Notifications', icon: Bell };
const visitorNav = [
  overview,
  { path: '/new', label: 'New visit request', icon: Plus },
  { path: '/history', label: 'My visits', icon: ClipboardList },
];
const adminNav = [
  overview,
  { path: '/pending', label: 'Pending requests', icon: Clock3 },
  { path: '/approved', label: 'Approved visits', icon: CalendarCheck },
  { path: '/inside', label: 'Visitors currently inside', icon: DoorOpen },
  { path: '/history', label: 'Visit history', icon: History },
  { path: '/insights', label: 'Analytics', icon: BarChart3 },
  { path: '/manager-access', label: 'Manager access requests', icon: ShieldCheck },
];
const demoAdminNav = [
  overview,
  { path: '/visits', label: 'Visitor management', icon: ClipboardList },
  { path: '/passes', label: 'Validate pass', icon: ScanQrCode },
  notifications,
];

function PendingCount({ separate }) {
  const { visits, loading, error, fromCache } = useContext(VisitsContext);
  const [count, setCount] = useState(null);
  useEffect(() => {
    if (separate) return subscribePendingCount(setCount);
  }, [separate]);
  const pending = separate ? count : loading || error || fromCache
    ? null : visits.filter(visit => visit.status === 'pending' && !visit.syncing).length;
  return <span className="nav-count" role="status" aria-label="Pending request count">{pending ?? '—'}</span>;
}

function WorkspaceSwitcher({ demo, accountRole }) {
  const dialog = useRef(null);
  const close = () => dialog.current.close();
  return <>
    <button className="button secondary switch-workspace" type="button" aria-haspopup="dialog" onClick={() => dialog.current.showModal()}>
      <ArrowLeftRight size={16} aria-hidden="true" />Switch workspace
    </button>
    <dialog ref={dialog} className="visit-dialog" aria-labelledby="workspace-switch-title">
      <section className="insight-content">
        <h2 id="workspace-switch-title">Switch workspace</h2>
        <p>Both demo workspaces use the same demo visit records.</p>
        <div className="action-buttons">
          <Link className="button secondary" to="/demo/visitor" onClick={close}>Demo Visitor</Link>
          <Link className="button primary" to="/demo/admin" onClick={close}>Demo Visitor Manager</Link>
          {demo && <Link className="button secondary" to={`/${accountRole}`} onClick={close}>Return to your dashboard</Link>}
        </div>
        <div className="dialog-actions"><button className="button secondary" type="button" onClick={close}>Close</button></div>
      </section>
    </dialog>
  </>;
}

export function Workspace({ role, demo }) {
  const { user, role: accountRole, profile, demoAllowed, logout } = useContext(AuthContext);
  const { pathname, search } = useLocation();
  const [logoutError, setLogoutError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const now = useClock();
  const admin = role === 'admin';
  const base = `${demo ? '/demo' : ''}/${role}`;
  const nav = admin ? (demo ? demoAdminNav : adminNav) : demo ? [...visitorNav, notifications] : visitorNav;
  const roleLabel = admin ? 'Visitor Manager' : 'Visitor';
  const accountLabel = accountRole === 'admin' ? 'Visitor Manager' : 'Visitor';
  const RoleIcon = admin ? ShieldCheck : UserRound;
  const needsVisits = !/\/(new|settings|archive|passes|manager-access)\/?$/i.test(pathname);
  const requestedReference = pathname.replace(/\/$/, '') === base + '/visits'
    ? new URLSearchParams(search).get('reference') : null;
  const reference = /^[A-Za-z0-9_-]{1,100}$/.test(requestedReference ?? '') ? requestedReference : null;
  async function handleLogout() {
    setSigningOut(true);
    setLogoutError('');
    try { await logout(); }
    catch (error) { setLogoutError(authenticationMessage(error)); }
    finally { setSigningOut(false); }
  }
  return <VisitsProvider key={`${user.uid}:${base}:${needsVisits}`} uid={user.uid} role={role} demo={demo} reference={reference} enabled={needsVisits}>
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-brand"><Brand to={base} /></div>
        <div className="workspace-role"><div className="role-icon"><RoleIcon aria-hidden="true" size={19} /></div><div>
          <strong>{demo ? 'Demo Workspace' : roleLabel}</strong>{demo && <span>{roleLabel}</span>}
        </div></div>
        <nav className="side-nav" aria-label="Workspace">
          {nav.map(({ path, icon: Icon, label, end }) => <NavLink key={path} to={base + path} end={end} aria-label={path === '/pending' ? label : undefined}>
            <Icon size={20} aria-hidden="true" />{label}
            {path === '/pending' && <PendingCount key={String(!needsVisits || Boolean(reference))} separate={!needsVisits || Boolean(reference)} />}
          </NavLink>)}
          {!demo && <NavLink to={base + '/settings'}><Settings size={20} aria-hidden="true" />Profile and settings</NavLink>}
        </nav>
        {demoAllowed && <nav className="side-nav demo-nav" aria-label="Demo Workspace">
          {demo ? <>
            <NavLink to="/demo/visitor">Demo Visitor</NavLink>
            <NavLink to="/demo/admin">Demo Visitor Manager</NavLink>
            <Link to={`/${accountRole}`}>Exit Demo Workspace</Link>
          </> : <Link to="/demo/visitor">Open Demo Workspace</Link>}
        </nav>}
        <div className="sidebar-footer"><span className="sidebar-version">ACCESSFLOW</span><span>Visitor operations</span></div>
      </aside>
      <section className="workspace-body">
        <header className="topbar">
          <div className="topbar-brand"><Brand to={base} /></div>
          <span className="topbar-date"><CalendarClock size={17} aria-hidden="true" />{formatDashboardDate(now)} <span className="timezone-pill">IST</span></span>
          <div className="account">
            {demoAllowed && demo && <WorkspaceSwitcher demo={demo} accountRole={accountRole} />}
            <ThemeToggle />
            <details className="account-menu">
              <summary aria-label={`${accountLabel} account menu`}>
                <span className="account-avatar" aria-hidden="true">{profile.displayName?.trim().charAt(0).toUpperCase() || 'A'}</span>
                <span>{accountLabel}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <div className="account-menu-panel" onClick={event => {
                if (event.target.closest('a')) event.currentTarget.closest('details').open = false;
              }}>
                <strong>{profile.displayName || 'Account'}</strong>
                <span>{user.email}</span>
                <span>{accountLabel}</span>
                <Link to={`/${accountRole}/settings`}>Profile and settings</Link>
                <Link to={base + '/notifications'}>Notifications</Link>
              </div>
            </details>
            <button type="button" className="button secondary signout-button" onClick={handleLogout} disabled={signingOut}>
              <LogOut size={16} aria-hidden="true" /><span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </header>
        <main id="main" className="dashboard-main">
          {demo && <Feedback kind="info">Demo Workspace · {admin ? 'Visitor Manager' : 'Visitor'}</Feedback>}
          {logoutError && <Feedback>{logoutError}</Feedback>}
          <Suspense fallback={<Loading>Loading workspace…</Loading>}><Outlet context={{ now, role, demo, base }} /></Suspense>
        </main>
      </section>
    </div>
  </VisitsProvider>;
}
