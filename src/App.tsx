import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { ClaimRegisterPage } from './pages/ClaimRegisterPage';
import { ClaimFormPage } from './pages/ClaimFormPage';
import { MastersPage } from './pages/MastersPage';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { ReportsPage } from './pages/ReportsPage';
import { AdminPage } from './pages/AdminPage';
import { ProfilePage } from './pages/ProfilePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { UserRole } from './types';

const LoadingScreen: React.FC = () => (
  <div className="min-h-screen flex items-center justify-center bg-[#F3F5F8] dark:bg-[#0B1120]">
    <div className="space-y-3 text-center">
      <div className="w-10 h-10 rounded bg-[#E4002B] text-white font-bold flex items-center justify-center mx-auto text-lg">
        F
      </div>
      <div className="text-xs font-medium text-slate-500">Loading Fujitec Claims...</div>
    </div>
  </div>
);

const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}> = ({ children, allowedRoles }) => {
  const { isReady, currentUser } = useApp();
  if (!isReady) return <LoadingScreen />;
  if (!currentUser) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(currentUser.role)) {
    return <Navigate to="/claims" replace />;
  }
  return <>{children}</>;
};

const PublicOnlyRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isReady, currentUser } = useApp();
  if (!isReady) return <LoadingScreen />;
  if (currentUser) return <Navigate to="/claims" replace />;
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
      />

      <Route
        path="/"
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/claims" replace />} />
        <Route path="claims" element={<ClaimRegisterPage />} />
        <Route path="claims/new" element={<ClaimFormPage />} />
        <Route path="claims/:id/edit" element={<ClaimFormPage />} />
        <Route path="masters" element={<MastersPage />} />
        <Route
          path="approvals"
          element={
            <ProtectedRoute allowedRoles={['Checker', 'Approver', 'Admin']}>
              <ApprovalsPage />
            </ProtectedRoute>
          }
        />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route
          path="admin"
          element={
            <ProtectedRoute allowedRoles={['Admin']}>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route path="profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<Navigate to="/claims" replace />} />
    </Routes>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <AppRoutes />
          <ToastContainer />
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
