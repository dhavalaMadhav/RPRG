import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { LoadingSkeleton } from '../components/ui/FeedbackStates.jsx';

export function RequireAuth() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="min-h-screen bg-canvas p-8 max-w-4xl mx-auto">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}

export function RequirePermission({ permission = null, anyOf = null, children }) {
  const { hasPermission, hasAnyPermission } = useAuth();
  const allowed = anyOf ? hasAnyPermission(anyOf) : permission ? hasPermission(permission) : true;
  if (!allowed) {
    return <Navigate to="/403" replace />;
  }
  return children;
}
