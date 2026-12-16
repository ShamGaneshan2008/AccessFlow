import { lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Guard, Workspace } from './components/Workspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthPage, Landing, MissingPage, PortalSelection, SetupRequired } from './pages/Public';
import { firebaseSetupError, usingEmulators } from './lib/firebase';
import { Settings } from './pages/Settings';
import { EmailAction, ForgotPassword, VerifyEmail } from './pages/EmailActions';
import { ManagerAccessReview, RequestManagerAccess } from './pages/ManagerAccess';

const Notifications = lazy(() => import('./pages/Notifications'));
const Operations = lazy(() => import('./pages/Operations'));
const VisitArchive = lazy(() => import('./pages/VisitArchive'));
const PassScanner = lazy(() => import('./pages/PassScanner'));
const AdminDashboard = lazy(() => import('./pages/Dashboards').then(module => ({ default: module.AdminDashboard })));
const ManageVisits = lazy(() => import('./pages/Dashboards').then(module => ({ default: module.ManageVisits })));
const NewVisit = lazy(() => import('./pages/Dashboards').then(module => ({ default: module.NewVisit })));
const VisitHistory = lazy(() => import('./pages/Dashboards').then(module => ({ default: module.VisitHistory })));
const VisitorDashboard = lazy(() => import('./pages/Dashboards').then(module => ({ default: module.VisitorDashboard })));

function LoginEntry() {
  const [params] = useSearchParams();
  return params.get('mode') === 'register'
    ? <Navigate to="/visitor/login?mode=register" replace />
    : <PortalSelection />;
}

function workspaceRoutes(role, demo = false) {
  const admin = role === 'admin';
  return <Route key={`${demo}:${role}`} path={demo ? `demo/${role}` : role} element={<Guard role={role} demo={demo} />}>
    <Route element={<Workspace key={`${demo}:${role}`} role={role} demo={demo} />}>
      <Route index element={admin ? <AdminDashboard /> : <VisitorDashboard />} />
      {admin ? <>
        <Route path="visits" element={<ManageVisits />} />
        {!demo && <>
          <Route path="pending" element={<ManageVisits key="pending" queue="pending" />} />
          <Route path="approved" element={<ManageVisits key="approved" queue="approved" />} />
          <Route path="inside" element={<ManageVisits key="inside" queue="checked_in" />} />
          <Route path="history" element={<ManageVisits key="history" queue="history" />} />
          <Route path="manager-access" element={<ManagerAccessReview />} />
        </>}
        <Route path="passes" element={<PassScanner />} />
        <Route path="insights" element={<Operations />} />
      </> : <>
        <Route path="new" element={<NewVisit />} />
        <Route path="history" element={<VisitHistory />} />
      </>}
      <Route path="archive" element={<VisitArchive />} />
      <Route path="notifications" element={<Notifications />} />
      {!demo && <Route path="settings" element={<Settings />} />}
    </Route>
  </Route>;
}

export default function App() {
  return <ErrorBoundary><BrowserRouter>
    <a className="skip-link" href="#main">Skip to content</a>
    {usingEmulators && <div className="emulator-banner">Local Firebase emulators · not connected to production</div>}
    {firebaseSetupError ? <SetupRequired message={firebaseSetupError} /> : <AuthProvider>
      <Routes>
        <Route index element={<Landing />} />
        <Route path="login" element={<LoginEntry />} />
        <Route path="visitor/login" element={<AuthPage key="visitor" />} />
        <Route path="manager/login" element={<AuthPage key="manager" manager />} />
        <Route path="manager/access" element={<RequestManagerAccess />} />
        <Route path="register" element={<Navigate to="/visitor/login?mode=register" replace />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="auth/action" element={<EmailAction />} />
        {workspaceRoutes('visitor')}
        {workspaceRoutes('admin')}
        {workspaceRoutes('visitor', true)}
        {workspaceRoutes('admin', true)}
        <Route path="*" element={<MissingPage />} />
      </Routes>
    </AuthProvider>}
  </BrowserRouter></ErrorBoundary>;
}
