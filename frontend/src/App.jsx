import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import DispatcherDashboard from './pages/DispatcherDashboard.jsx';
import AmbulanceDashboard from './pages/AmbulanceDashboard.jsx';
import HospitalDashboard from './pages/HospitalDashboard.jsx';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />

          <Route
            path="/dispatcher"
            element={
              <ProtectedRoute allowedRoles={['dispatcher']}>
                <DispatcherDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/ambulance"
            element={
              <ProtectedRoute allowedRoles={['ambulance']}>
                <AmbulanceDashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/hospital"
            element={
              <ProtectedRoute allowedRoles={['hospital']}>
                <HospitalDashboard />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </ToastProvider>
  );
}
