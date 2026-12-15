import { Suspense, useContext, useEffect, useState } from 'react';
import {
  Bell, CalendarClock, ClipboardList, LayoutDashboard, LogOut, Plus, Settings, ShieldAlert, ShieldCheck, UserRound, UserRoundCog,
} from 'lucide-react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { VisitsProvider } from '../context/VisitsContext';
import { authenticationMessage } from '../lib/errors';
import { formatDashboardDate } from '../lib/time';
import { limits } from '../services/visits';
import { Brand, Feedback, Loading, PublicHeader } from './Common';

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

export function Guard({ role }) {
  const auth = useContext(AuthContext);
  if (auth.loading) return <><PublicHeader /><main id="main"><Loading>Checking your session…</Loading></main></>;
  if (auth.user && !auth.verified) return <Navigate replace to="/verify-email" />;
  if (auth.error || (auth.user && !auth.role)) return <ProfileRecovery />;
  if (!auth.user) return <Navigate replace to="/login" />;
  if (auth.role !== role) return <Navigate replace to={auth.role === 'admin' ? '/admin' : '/visitor'} />;
  return <Outlet />;
}

export function StaffOwnerGuard() {
  const { staffOwner, staffOwnerPending, staffOwnerUnavailable, retryStaffOwner } = useContext(AuthContext);
  if (staffOwnerPending) return <Loading>Checking staff administration access…</Loading>;
  if (staffOwnerUnavailable) return <section className="state-panel">
    <h1>Could not confirm owner access</h1>
    <Feedback>Staff access is unavailable until your owner permission can be checked.</Feedback>
    <button type="button" className="button secondary" onClick={retryStaffOwner}>Try again</button>
  </section>;
  if (!staffOwner) return <Navigate replace to="/admin" />;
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

const visitorNav = [
  { to: '/visitor', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/visitor/new', label: 'New request', icon: Plus },
  { to: '/visitor/history', label: 'My visits', icon: ClipboardList },
  { to: '/visitor/notifications', label: 'Notifications', icon: Bell },
  { to: '/visitor/settings', label: 'Profile & settings', icon: Settings },
];
const adminNav = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/visits', label: 'Visitor management', icon: ClipboardList },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/settings', label: 'Profile & settings', icon: Settings },
];

export function Workspace() {
  const { user, role, profile, logout, staffOwner } = useContext(AuthContext);
  const { pathname } = useLocation();
  const [logoutError, setLogoutError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const now = useClock();
  const admin = role === 'admin';
  const base = admin ? '/admin' : '/visitor';
  const nav = admin ? (staffOwner ? [...adminNav, { to: '/admin/staff', label: 'Staff access', icon: UserRoundCog }] : adminNav) : visitorNav;
  const RoleIcon = admin ? ShieldCheck : UserRound;
  const needsVisits = !/\/(new|settings|archive|staff)\/?$/i.test(pathname);
  async function handleLogout() {
    setSigningOut(true);
    setLogoutError('');
    try { await logout(); }
    catch (error) { setLogoutError(authenticationMessage(error)); }
    finally { setSigningOut(false); }
  }
  return <VisitsProvider key={`${user.uid}:${role}:${needsVisits}`} uid={user.uid} role={role} enabled={needsVisits}>
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-brand"><Brand to={base} /></div>
        <div className="workspace-role"><div className="role-icon"><RoleIcon aria-hidden="true" size={19} /></div><div>
          <strong>{admin ? 'Security workspace' : 'Visitor workspace'}</strong><span>Visitor management</span>
        </div></div>
        <p className="nav-title">WORKSPACE</p>
        <nav className="side-nav" aria-label="Workspace">
          {nav.map(({ to, icon: Icon, label, end }) => <NavLink key={to} to={to} end={end}>
            <Icon size={20} aria-hidden="true" />{label}
          </NavLink>)}
        </nav>
        <div className="sidebar-footer"><span className="sidebar-version">ACCESSFLOW</span><span>Visitor operations</span></div>
      </aside>
      <section className="workspace-body">
        <header className="topbar">
          <div className="topbar-brand"><Brand to={base} /></div>
          <span className="topbar-date"><CalendarClock size={17} aria-hidden="true" />{formatDashboardDate(now)} <span className="timezone-pill">IST</span></span>
          <div className="account">
            <span className="account-avatar" aria-hidden="true">{profile.displayName?.trim().charAt(0).toUpperCase() || 'A'}</span>
            <div className="account-label"><strong>{profile.displayName || 'Account'}</strong><span>{admin ? 'Administrator' : 'Visitor'}</span></div>
            <button type="button" className="button secondary signout-button" onClick={handleLogout} disabled={signingOut}>
              <LogOut size={16} aria-hidden="true" /><span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
            </button>
          </div>
        </header>
        <main id="main" className="dashboard-main">
          {logoutError && <Feedback>{logoutError}</Feedback>}
          <Suspense fallback={<Loading>Loading workspace…</Loading>}><Outlet context={{ now }} /></Suspense>
        </main>
      </section>
    </div>
  </VisitsProvider>;
}
