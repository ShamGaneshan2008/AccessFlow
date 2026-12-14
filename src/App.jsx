import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Guard, Workspace } from './components/Workspace';
import { AdminDashboard, ManageVisits, NewVisit, VisitHistory, VisitorDashboard } from './pages/Dashboards';
import { AuthPage, Landing, MissingPage, SetupRequired } from './pages/Public';
import { firebaseSetupError, usingEmulators } from './lib/firebase';
import { Settings } from './pages/Settings';

export default function App() {
  return <BrowserRouter>
    <a className="skip-link" href="#main">Skip to content</a>
    {usingEmulators && <div className="emulator-banner">Local Firebase emulators · not connected to production</div>}
    {firebaseSetupError ? <SetupRequired message={firebaseSetupError} /> : <AuthProvider>
      <Routes>
        <Route index element={<Landing />} />
        <Route path="login" element={<AuthPage key="login" />} />
        <Route path="register" element={<AuthPage key="register" registration />} />
        <Route path="visitor" element={<Guard role="visitor" />}>
          <Route element={<Workspace />}>
            <Route index element={<VisitorDashboard />} />
            <Route path="new" element={<NewVisit />} />
            <Route path="history" element={<VisitHistory />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>
        <Route path="admin" element={<Guard role="admin" />}>
          <Route element={<Workspace />}>
            <Route index element={<AdminDashboard />} />
            <Route path="visits" element={<ManageVisits />} />
            <Route path="settings" element={<Settings />} />
          </Route>
        </Route>
        <Route path="*" element={<MissingPage />} />
      </Routes>
    </AuthProvider>}
  </BrowserRouter>;
}
