import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAppStore } from '../store/useAppStore';
import { authRouteState } from '../utils/authRouteState';

export default function ProtectedRoute({ allowedRoles = [] }) {
  const { user, isAuthenticated, isAuthInitialized, authInitializationError, initAuth } = useAppStore();
  const location = useLocation();
  const status = authRouteState({ user, isAuthenticated, isAuthInitialized, authInitializationError, allowedRoles });

  if (status === 'loading') {
    return <div className="min-h-[60vh] grid place-items-center" role="status">Đang khôi phục phiên đăng nhập…</div>;
  }

  if (status === 'retry') {
    return (
      <div className="min-h-[60vh] grid place-content-center gap-3 p-4 text-center" role="alert">
        <p>Không thể kiểm tra phiên đăng nhập. Hãy kiểm tra kết nối rồi thử lại.</p>
        <button type="button" className="underline" onClick={initAuth}>Thử lại</button>
      </div>
    );
  }

  if (status === 'login') {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (status === 'forbidden') return <Navigate to="/dashboard" replace />;

  return <Outlet />;
}

