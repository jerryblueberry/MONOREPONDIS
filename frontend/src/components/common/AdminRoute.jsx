import { Suspense } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';

const LoadingFallback = () => (
  <LoadingSpinner size="lg" showLogo logoSize="md" text="Loading…" fullPage />
);

const AdminRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingFallback />;
  }

  if (!isAuthenticated && !loading) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (isAuthenticated && user?.role !== 'admin') {
    if (user?.role === 'worker') return <Navigate to="/overview" replace />;
    if (user?.role === 'client') return <Navigate to="/client-dashboard" replace />;
    return <Navigate to="/" replace />;
  }

  return (
    <Suspense fallback={<LoadingFallback />}>
      {children}
    </Suspense>
  );
};

export default AdminRoute;
