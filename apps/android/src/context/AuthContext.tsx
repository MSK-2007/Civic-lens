import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { Permission, User, UserDepartmentMembership, UserRole } from '@civiclens/types';
import { CivicLensApiClientError } from '@civiclens/api-client';
import { getAndroidEnv } from '../config/env';
import { getAndroidApiClient } from '../lib/api';
import { getAndroidSupabaseClient } from '../lib/supabase';

export interface AuthState {
  initializing: boolean;
  envConfigured: boolean;
  session: Session | null;
  user: User | null;
  role: UserRole | null;
  permissions: Permission[];
  departmentMemberships: UserDepartmentMembership[];
  authNotice: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  clearAuthNotice: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const envStatus = getAndroidEnv();
  const [initializing, setInitializing] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [departmentMemberships, setDepartmentMemberships] = useState<UserDepartmentMembership[]>(
    [],
  );
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const resetAuthState = useCallback(() => {
    setSession(null);
    setUser(null);
    setRole(null);
    setPermissions([]);
    setDepartmentMemberships([]);
  }, []);

  const syncAuthoritativeProfile = useCallback(
    async (activeSession: Session | null) => {
      if (!activeSession) {
        resetAuthState();
        return;
      }

      setSession(activeSession);
      try {
        const apiClient = getAndroidApiClient();
        const me = await apiClient.getAuthMe();
        setUser(me.user);
        setRole(me.role);
        setPermissions(me.permissions);
        setDepartmentMemberships(me.departmentMemberships);
        setAuthNotice(null);
      } catch (err) {
        if (err instanceof CivicLensApiClientError && err.code === 'FORBIDDEN') {
          try {
            const supabase = getAndroidSupabaseClient();
            await supabase.auth.signOut();
          } catch {
            // Ignore cleanup failure
          }
          resetAuthState();
          setAuthNotice('Your account has been suspended. Contact an administrator.');
          return;
        }
        setAuthNotice(
          err instanceof Error
            ? err.message
            : 'Unable to verify profile against CivicLens backend.',
        );
      }
    },
    [resetAuthState],
  );

  useEffect(() => {
    if (!envStatus.configured) {
      setInitializing(false);
      return;
    }

    let mounted = true;
    const supabase = getAndroidSupabaseClient();

    void supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!mounted) return;
        if (error) {
          resetAuthState();
          setAuthNotice(error.message);
        } else {
          await syncAuthoritativeProfile(data.session);
        }
      })
      .finally(() => {
        if (mounted) {
          setInitializing(false);
        }
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        resetAuthState();
        return;
      }
      void syncAuthoritativeProfile(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [envStatus.configured, resetAuthState, syncAuthoritativeProfile]);

  const refreshProfile = useCallback(async () => {
    if (!envStatus.configured) return;
    const supabase = getAndroidSupabaseClient();
    const { data } = await supabase.auth.getSession();
    await syncAuthoritativeProfile(data.session);
  }, [envStatus.configured, syncAuthoritativeProfile]);

  const signOut = useCallback(async () => {
    if (envStatus.configured) {
      try {
        const apiClient = getAndroidApiClient();
        await apiClient.recordSecurityEvent('auth.logout', 'android').catch(() => undefined);
        const supabase = getAndroidSupabaseClient();
        await supabase.auth.signOut();
      } catch {
        // Always reset local state even if network fails
      }
    }
    resetAuthState();
  }, [envStatus.configured, resetAuthState]);

  return (
    <AuthContext.Provider
      value={{
        initializing,
        envConfigured: envStatus.configured,
        session,
        user,
        role,
        permissions,
        departmentMemberships,
        authNotice,
        refreshProfile,
        signOut,
        clearAuthNotice: () => setAuthNotice(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider.');
  }
  return ctx;
}
