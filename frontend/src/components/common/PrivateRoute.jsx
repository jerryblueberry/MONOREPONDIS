import { Suspense } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';

const LoadingFallback = () => (
  <LoadingSpinner
    size="lg"
    showLogo
    logoSize="md"
    text="Loading…"
    fullPage
  />
);

/**
 * Protects routes from unauthenticated access.
 * Redirects to home when the user is not signed in.
 */
const PrivateRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingFallback />;
  }

  if (isAuthenticated && user?.role === 'admin') {
    return <Navigate to="/admin-dashboard" replace />;
  }

  if (!isAuthenticated && !loading) {
    return <Navigate to="/" state={{ from: location, requiresAuth: true }} replace />;
  }

  return (
    <Suspense fallback={<LoadingFallback />}>
      {children}
    </Suspense>
  );
};

export default PrivateRoute;
