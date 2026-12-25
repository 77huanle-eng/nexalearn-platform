export function authRouteState({ isAuthInitialized, authInitializationError, isAuthenticated, user, allowedRoles }) {
  if (!isAuthInitialized) return 'loading';
  if (authInitializationError && !user) return 'retry';
  if (!isAuthenticated || !user) return 'login';
  const role = String(user.role || '').toUpperCase();
  if (allowedRoles.length && !allowedRoles.some((allowed) => allowed.toUpperCase() === role)) {
    return 'forbidden';
  }
  return 'allowed';
}
