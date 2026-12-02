import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';

const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  // Only block on session bootstrap — not sign-in `busy` (that used to replace the form forever).
  if (loading) {
    return (
      <LoadingSpinner
        fullPage
        size="lg"
        showLogo
        logoSize="md"
        text="Checking authentication…"
      />
    );
  }

  const stayingOnVerification = location.pathname.startsWith('/verify-email');

  if (isAuthenticated && !loading && !stayingOnVerification) {
    if (user?.role === 'client') return <Navigate to="/client-dashboard" replace />;
    if (user?.role === 'admin') return <Navigate to="/admin-dashboard" replace />;
    return <Navigate to="/overview" replace />;
  }

  return children;
};

export default PublicRoute;
