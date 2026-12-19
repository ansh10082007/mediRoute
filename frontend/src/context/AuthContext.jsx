import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authAPI } from '../services/api.js';

const AuthContext = createContext(null);

export const ROLE_HOME_PATH = {
  dispatcher: '/dispatcher',
  ambulance: '/ambulance',
  hospital: '/hospital',
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState(null);

  const checkSession = useCallback(async () => {
    setLoading(true);
    try {
      const data = await authAPI.me();
      setUser(data.user);
      setAuthNotice(null);
    } catch (err) {
      setUser(null);
      if (err.status === 503 || err.status === 0) {
        setAuthNotice(err.message);
      } else {
        setAuthNotice(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const login = useCallback(async (email, password) => {
    const data = await authAPI.login(email, password);
    setUser(data.user);
    setAuthNotice(null);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authAPI.logout();
    } finally {
      setUser(null);
    }
  }, []);

  const roleHomePath = user ? ROLE_HOME_PATH[user.role] || '/login' : '/login';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authNotice,
        roleHomePath,
        login,
        logout,
        checkSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
