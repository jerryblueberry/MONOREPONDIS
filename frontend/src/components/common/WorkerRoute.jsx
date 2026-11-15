import { Suspense } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';

const LoadingFallback = () => (
  <LoadingSpinner size="lg" showLogo logoSize="md" text="Loading…" fullPage />
);

/**
 * Worker-only portal routes (timesheets, notes authoring, etc.).
 * Clients and admins are redirected to their own portals.
 */
const WorkerRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingFallback />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" state={{ from: location, requiresAuth: true }} replace />;
  }

  if (user?.role === 'admin') {
    return <Navigate to="/time-sheets" replace />;
  }

  if (user?.role === 'client') {
    return <Navigate to="/client/workforce/sessions" replace />;
  }

  if (user?.role !== 'worker') {
    return <Navigate to="/" replace />;
  }

  return (
    <Suspense fallback={<LoadingFallback />}>
      {children}
    </Suspense>
  );
};

export default WorkerRoute;
