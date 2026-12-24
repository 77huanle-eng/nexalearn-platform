import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';

export default function ProtectedRoute({ allowedRoles = [] }) {
  const { user, isAuthenticated, isAuthInitialized } = useAppStore();
  const location = useLocation();
  const hasStoredToken = Boolean(localStorage.getItem('access_token'));

  if ((!isAuthenticated || (allowedRoles.length > 0 && !user)) && hasStoredToken && !isAuthInitialized) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-[#FF6A00] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (allowedRoles.length > 0) {
    const normalizedRole = String(user?.role || '').toUpperCase();
    const normalizedAllowed = allowedRoles.map((r) => String(r).toUpperCase());
    if (!normalizedAllowed.includes(normalizedRole)) {
      return <Navigate to="/" replace />;
    }
  }

  return <Outlet />;
}

