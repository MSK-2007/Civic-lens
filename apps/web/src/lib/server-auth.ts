import { redirect } from 'next/navigation';
import type { Permission, User, UserDepartmentMembership, UserRole } from '@civiclens/types';
import {
  canAccessDepartmentDashboard,
  getDefaultHomeRouteForRole,
  getPermissionsForRole,
  hasRequiredRole,
  type AuthContext,
} from '@civiclens/business-logic';
import { validatePublicWebEnv } from '@civiclens/validation';
import { createRequestSupabaseClient, loadUserDepartmentMemberships } from './api-handler';

export interface ServerSessionContext {
  user: User;
  authContext: AuthContext;
  permissions: readonly Permission[];
  departmentMemberships: UserDepartmentMembership[];
}

export async function getServerSessionContext(): Promise<ServerSessionContext | null> {
  const envCheck = validatePublicWebEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });

  if (!envCheck.success) {
    return null;
  }

  const supabase = await createRequestSupabaseClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !authUser) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, email, full_name, phone, avatar_url, role, is_active, created_at, updated_at')
    .eq('id', authUser.id)
    .single();

  if (profileError || !profile) {
    return null;
  }

  const departmentMemberships = await loadUserDepartmentMemberships(supabase, profile.id, false);
  const user: User = {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    phone: profile.phone,
    avatarUrl: profile.avatar_url,
    role: profile.role,
    isActive: profile.is_active,
    createdAt: profile.created_at,
    updatedAt: profile.updated_at,
  };

  const authContext: AuthContext = {
    userId: user.id,
    role: user.role,
    departmentIds: departmentMemberships.map((m) => m.departmentId),
    isActive: user.isActive,
  };

  return {
    user,
    authContext,
    permissions: getPermissionsForRole(user.role),
    departmentMemberships,
  };
}

export async function requireServerPageAccess(options?: {
  allowedRoles?: readonly UserRole[];
  departmentId?: string;
  redirectTo?: string;
}): Promise<ServerSessionContext> {
  const session = await getServerSessionContext();
  if (!session) {
    const target = options?.redirectTo
      ? `/login?redirectTo=${encodeURIComponent(options.redirectTo)}`
      : '/login';
    redirect(target);
  }

  if (!session.user.isActive) {
    redirect('/login?error=account_suspended');
  }

  if (options?.allowedRoles && !hasRequiredRole(session.authContext, options.allowedRoles)) {
    redirect(`${getDefaultHomeRouteForRole(session.user.role)}?error=forbidden`);
  }

  if (
    options?.departmentId &&
    !canAccessDepartmentDashboard(session.authContext, options.departmentId)
  ) {
    redirect(`${getDefaultHomeRouteForRole(session.user.role)}?error=unauthorized_department`);
  }

  return session;
}
