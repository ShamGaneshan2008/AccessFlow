import { lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Guard, StaffOwnerGuard, Workspace } from './components/Workspace';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AdminDashboard, ManageVisits, NewVisit, VisitHistory, VisitorDashboard } from './pages/Dashboards';
import { AuthPage, Landing, MissingPage, SetupRequired } from './pages/Public';
import { firebaseSetupError, usingEmulators } from './lib/firebase';
import { Settings } from './pages/Settings';
import { EmailAction, ForgotPassword, VerifyEmail } from './pages/EmailActions';

const Notifications = lazy(() => import('./pages/Notifications'));
const Operations = lazy(() => import('./pages/Operations'));
const VisitArchive = lazy(() => import('./pages/VisitArchive'));
const StaffAccess = lazy(() => import('./pages/StaffAccess'));

export default function App() {
  return <ErrorBoundary><BrowserRouter>
    <a className="skip-link" href="#main">Skip to content</a>
    {usingEmulators && <div className="emulator-banner">Local Firebase emulators · not connected to production</div>}
    {firebaseSetupError ? <SetupRequired message={firebaseSetupError} /> : <AuthProvider>
      <Routes>
        <Route index element={<Landing />} />
        <Route path="login" element={<AuthPage key="login" />} />
        <Route path="register" element={<AuthPage key="register" registration />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="verify-email" element={<VerifyEmail />} />
        <Route path="auth/action" element={<EmailAction />} />
        <Route path="visitor" element={<Guard role="visitor" />}>
          <Route element={<Workspace />}>
            <Route index element={<VisitorDashboard />} />
            <Route path="new" element={<NewVisit />} />
            <Route path="history" element={<VisitHistory />} />
            <Route path="archive" element={<VisitArchive />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>
        <Route path="admin" element={<Guard role="admin" />}>
          <Route element={<Workspace />}>
            <Route index element={<AdminDashboard />} />
            <Route path="visits" element={<ManageVisits />} />
            <Route path="insights" element={<Operations />} />
            <Route path="archive" element={<VisitArchive />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="settings" element={<Settings />} />
            <Route element={<StaffOwnerGuard />}>
              <Route path="staff" element={<StaffAccess />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<MissingPage />} />
      </Routes>
    </AuthProvider>}
  </BrowserRouter></ErrorBoundary>;
}
