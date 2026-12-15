import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../services/auth.api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mfaChallenge, setMfaChallenge] = useState(null);

  const loadUser = useCallback(async () => {
    try {
      const me = await authApi.me();
      setUser(me);
    } catch (err) {
      // 401 Unauthorized is the expected unauthenticated state; only surface diagnostics on true network failures
      if (!err?.response) {
        console.warn('[Auth] Initial session check could not reach server');
      }
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUser();
    const handleExpired = () => setUser(null);
    window.addEventListener('rprg:session-expired', handleExpired);
    return () => window.removeEventListener('rprg:session-expired', handleExpired);
  }, [loadUser]);

  const hasPermission = useCallback(
    (perm) => {
      if (!user || !Array.isArray(user.permissions)) return false;
      return user.permissions.includes(perm);
    },
    [user]
  );

  const hasAnyPermission = useCallback(
    (perms = []) => perms.some((p) => hasPermission(p)),
    [hasPermission]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // ignore network error on logout
    } finally {
      setUser(null);
      setMfaChallenge(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        isAuthenticated: Boolean(user),
        isLoading,
        mfaChallenge,
        setMfaChallenge,
        hasPermission,
        hasAnyPermission,
        refreshUser: loadUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
