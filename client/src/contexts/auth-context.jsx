import { createContext, useCallback, useEffect, useState } from "react";
import { getCurrentUser, login, logout, register } from "../api/auth";

const AUTHENTICATION_REQUIRED_CODES = new Set(["AUTHENTICATION_REQUIRED"]);

const AUTH_ERROR_MESSAGE =
  "Unable to restore your session. Please sign in again.";

const LOGOUT_ERROR_MESSAGE =
  "Unable to confirm logout on the server. Your local session was cleared. Please sign in again.";

const AuthContext = createContext(null);

export { AuthContext };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function restoreSession() {
    setError(null);
    try {
      const data = await getCurrentUser();
      setUser(data.data ?? null);
    } catch (err) {
      setUser(null);
      if (
        err.code === "AUTHENTICATION_REQUIRED" ||
        AUTHENTICATION_REQUIRED_CODES.has(err.code) ||
        err.status === 401
      ) {
        setError(null);
      } else {
        setError(AUTH_ERROR_MESSAGE);
      }
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function init() {
      await restoreSession();
      if (!cancelled) {
        setLoading(false);
      }
    }

    init();

    return () => {
      cancelled = true;
    };
  }, []);

  const retry = useCallback(() => {
    setError(null);
    setLoading(true);
    restoreSession().then(() => {
      setLoading(false);
    });
  }, []);

  async function handleLogin(input) {
    setError(null);
    const data = await login(input);
    setUser(data.data ?? null);
    return data;
  }

  async function handleRegister(input) {
    setError(null);
    await register(input);
  }

  async function handleLogout() {
    setError(null);
    let logoutFailed = false;
    try {
      await logout();
    } catch {
      logoutFailed = true;
    } finally {
      setUser(null);
    }
    if (logoutFailed) {
      setError(LOGOUT_ERROR_MESSAGE);
    }
  }

  function updateUser(profile) {
    setUser(profile);
  }

  const value = {
    isAuthenticated: !!user,
    loading,
    user,
    error,
    login: handleLogin,
    register: handleRegister,
    logout: handleLogout,
    updateUser,
    retry,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
