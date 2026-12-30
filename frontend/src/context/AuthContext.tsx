import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, getStoredToken, setStoredToken } from '../api/client';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  workspaceUsers: User[];
  isLoading: boolean;
  isSwitching: boolean;
  authError: string | null;
  login: (email: string, name?: string) => Promise<User>;
  switchUser: (email: string) => Promise<User>;
  logout: () => void;
  refreshUsers: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspaceUsers, setWorkspaceUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSwitching, setIsSwitching] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshUsers = useCallback(async () => {
    try {
      const users = await apiClient.getUsers();
      setWorkspaceUsers(users);
    } catch (err) {
      console.warn('Unable to load workspace users:', err);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function initializeAuth() {
      setIsLoading(true);
      try {
        await refreshUsers();
        const existingToken = getStoredToken();
        if (existingToken) {
          try {
            const me = await apiClient.getMe();
            if (active) {
              setUser(me);
              setAuthError(null);
            }
          } catch {
            setStoredToken(null);
            if (active) {
              setUser(null);
            }
          }
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    initializeAuth();
    return () => {
      active = false;
    };
  }, [refreshUsers]);

  const login = useCallback(
    async (email: string, name?: string): Promise<User> => {
      setAuthError(null);
      setIsSwitching(true);
      try {
        const res = await apiClient.login(email.trim(), name?.trim() || undefined);
        setStoredToken(res.access_token);
        setUser(res.user);
        await refreshUsers();
        return res.user;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to sign in';
        setAuthError(message);
        throw err;
      } finally {
        setIsSwitching(false);
      }
    },
    [refreshUsers]
  );

  const switchUser = useCallback(
    async (email: string): Promise<User> => {
      return login(email);
    },
    [login]
  );

  const logout = useCallback(() => {
    setStoredToken(null);
    setUser(null);
    setAuthError(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaceUsers,
        isLoading,
        isSwitching,
        authError,
        login,
        switchUser,
        logout,
        refreshUsers,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
