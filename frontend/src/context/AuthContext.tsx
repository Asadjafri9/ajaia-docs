import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiClient, getStoredToken, setStoredToken } from '../api/client';
import type { AuthProvidersResponse, LoginResponse, User } from '../types';

interface AuthContextValue {
  user: User | null;
  workspaceUsers: User[];
  authProviders: AuthProvidersResponse;
  isLoading: boolean;
  isSwitching: boolean;
  authError: string | null;
  login: (email: string, name?: string) => Promise<User>;
  signUp: (email: string, name: string, password: string) => Promise<User>;
  signIn: (email: string, password: string) => Promise<User>;
  googleAuth: (payload: {
    supabase_access_token?: string;
    google_credential?: string;
  }) => Promise<User>;
  switchUser: (email: string) => Promise<User>;
  logout: () => void;
  refreshUsers: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEFAULT_PROVIDERS: AuthProvidersResponse = {
  google_enabled: false,
  supabase_url: null,
  google_client_id: null,
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [workspaceUsers, setWorkspaceUsers] = useState<User[]>([]);
  const [authProviders, setAuthProviders] =
    useState<AuthProvidersResponse>(DEFAULT_PROVIDERS);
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

  const applySession = useCallback(
    async (res: LoginResponse): Promise<User> => {
      setStoredToken(res.access_token);
      setUser(res.user);
      setAuthError(null);
      await refreshUsers();
      return res.user;
    },
    [refreshUsers]
  );

  useEffect(() => {
    let active = true;

    async function initializeAuth() {
      setIsLoading(true);
      try {
        // Check for Supabase OAuth redirect callback hash (#access_token=...)
        const hash = window.location.hash;
        if (hash && hash.includes('access_token=')) {
          const params = new URLSearchParams(hash.slice(1));
          const oauthToken = params.get('access_token');
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
          );
          if (oauthToken) {
            try {
              const res = await apiClient.googleAuth({
                supabase_access_token: oauthToken,
              });
              if (active) {
                setStoredToken(res.access_token);
                setUser(res.user);
                setAuthError(null);
              }
            } catch (err) {
              if (active) {
                setAuthError(
                  err instanceof Error
                    ? err.message
                    : 'Google sign-in failed.'
                );
              }
            }
          }
        } else if (hash && hash.includes('error_description=')) {
          const params = new URLSearchParams(hash.slice(1));
          const errDesc = params.get('error_description');
          window.history.replaceState(
            null,
            '',
            window.location.pathname + window.location.search
          );
          if (active && errDesc) {
            setAuthError(errDesc);
          }
        }

        await Promise.all([
          refreshUsers(),
          apiClient
            .getAuthProviders()
            .then((prov) => {
              if (active && prov) setAuthProviders(prov);
            })
            .catch(() => {
              // Non-fatal if providers check is unmocked or offline
            }),
        ]);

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

    void initializeAuth();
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
        return await applySession(res);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to sign in';
        setAuthError(message);
        throw err;
      } finally {
        setIsSwitching(false);
      }
    },
    [applySession]
  );

  const signUp = useCallback(
    async (email: string, name: string, password: string): Promise<User> => {
      setAuthError(null);
      setIsSwitching(true);
      try {
        const res = await apiClient.signUp(email.trim(), name.trim(), password);
        return await applySession(res);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Unable to create account';
        setAuthError(message);
        throw err;
      } finally {
        setIsSwitching(false);
      }
    },
    [applySession]
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<User> => {
      setAuthError(null);
      setIsSwitching(true);
      try {
        const res = await apiClient.signIn(email.trim(), password);
        return await applySession(res);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Invalid email or password';
        setAuthError(message);
        throw err;
      } finally {
        setIsSwitching(false);
      }
    },
    [applySession]
  );

  const googleAuth = useCallback(
    async (payload: {
      supabase_access_token?: string;
      google_credential?: string;
    }): Promise<User> => {
      setAuthError(null);
      setIsSwitching(true);
      try {
        const res = await apiClient.googleAuth(payload);
        return await applySession(res);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Google sign-in failed';
        setAuthError(message);
        throw err;
      } finally {
        setIsSwitching(false);
      }
    },
    [applySession]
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
        authProviders,
        isLoading,
        isSwitching,
        authError,
        login,
        signUp,
        signIn,
        googleAuth,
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
