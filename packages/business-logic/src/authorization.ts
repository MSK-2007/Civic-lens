import type { Permission, UserRole } from '@civiclens/types';
import { userRoleSchema } from '@civiclens/validation';

export interface AuthContext {
  userId: string;
  role: UserRole;
  departmentIds: readonly string[];
  isActive: boolean;
}

export const ROLE_PERMISSIONS: Readonly<Record<UserRole, readonly Permission[]>> = {
  citizen: [
    'citizen:portal',
    'profile:read_own',
    'profile:update_own',
    'complaints:create',
    'complaints:read_own',
    'notifications:read_own',
  ],
  department_officer: [
    'citizen:portal',
    'profile:read_own',
    'profile:update_own',
    'complaints:create',
    'complaints:read_own',
    'complaints:assign',
    'notifications:read_own',
    'dashboard:view',
    'department:read_assigned',
    'department:manage_records',
  ],
  administrator: [
    'citizen:portal',
    'profile:read_own',
    'profile:update_own',
    'complaints:create',
    'complaints:read_own',
    'complaints:assign',
    'complaints:read_all',
    'notifications:read_own',
    'dashboard:view',
    'department:read_assigned',
    'department:manage_records',
    'admin:portal',
    'admin:users_read',
    'admin:users_manage',
    'admin:departments_assign',
    'admin:audit_read',
  ],
} as const;

export function getPermissionsForRole(role: UserRole): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function isValidUserRole(value: unknown): value is UserRole {
  return userRoleSchema.safeParse(value).success;
}

export function hasRequiredRole(
  auth: AuthContext | null | undefined,
  allowedRoles: readonly UserRole[],
): boolean {
  if (!auth || !auth.isActive) {
    return false;
  }
  return allowedRoles.includes(auth.role);
}

export function hasPermission(
  auth: AuthContext | null | undefined,
  permission: Permission,
): boolean {
  if (!auth || !auth.isActive) {
    return false;
  }
  return ROLE_PERMISSIONS[auth.role].includes(permission);
}

export function isAdministrator(auth: AuthContext | null | undefined): boolean {
  return hasRequiredRole(auth, ['administrator']);
}

export function isDepartmentOfficer(auth: AuthContext | null | undefined): boolean {
  return hasRequiredRole(auth, ['department_officer']);
}

export function canAccessAdminPortal(auth: AuthContext | null | undefined): boolean {
  return hasPermission(auth, 'admin:portal');
}

export function canAccessCommandDashboard(auth: AuthContext | null | undefined): boolean {
  return hasPermission(auth, 'dashboard:view');
}

export function canAccessDepartmentDashboard(
  auth: AuthContext | null | undefined,
  departmentId: string,
): boolean {
  if (!auth || !auth.isActive) {
    return false;
  }
  if (auth.role === 'administrator') {
    return true;
  }
  if (auth.role === 'department_officer') {
    return auth.departmentIds.includes(departmentId);
  }
  return false;
}

export function canModifyUserRole(auth: AuthContext | null | undefined): boolean {
  return hasPermission(auth, 'admin:users_manage');
}

export function canManageTargetUser(
  actor: AuthContext | null | undefined,
  targetUserId: string,
): { allowed: boolean; reason?: string } {
  if (!actor || !actor.isActive) {
    return { allowed: false, reason: 'Actor session is inactive.' };
  }
  if (actor.role !== 'administrator') {
    return { allowed: false, reason: 'Administrator privileges are required.' };
  }
  if (actor.userId === targetUserId) {
    return {
      allowed: false,
      reason: 'Administrators cannot modify their own role or active suspension state.',
    };
  }
  return { allowed: true };
}

export function getDefaultHomeRouteForRole(role: UserRole): '/citizen' | '/dashboard' | '/admin' {
  switch (role) {
    case 'administrator':
      return '/admin';
    case 'department_officer':
      return '/dashboard';
    case 'citizen':
    default:
      return '/citizen';
  }
}

const AUTH_LOOP_PREFIXES = ['/login', '/register', '/forgot-password', '/verify-email', '/auth/'];

export function sanitizeAuthRedirectPath(
  candidate: string | null | undefined,
  fallback: string = '/citizen',
): string {
  if (!candidate) {
    return fallback;
  }
  const trimmed = candidate.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  const pathnameOnly = trimmed.split('?')[0]?.split('#')[0] ?? trimmed;
  if (
    AUTH_LOOP_PREFIXES.some((prefix) => pathnameOnly === prefix || pathnameOnly.startsWith(prefix))
  ) {
    return fallback;
  }
  return trimmed;
}

export function resolveAuthorizedRedirectPath(
  role: UserRole,
  requestedRedirect: string | null | undefined,
): string {
  const roleHome = getDefaultHomeRouteForRole(role);
  const safePath = sanitizeAuthRedirectPath(requestedRedirect, roleHome);
  const pathnameOnly = safePath.split('?')[0]?.split('#')[0] ?? safePath;

  if (
    (pathnameOnly === '/admin' || pathnameOnly.startsWith('/admin/')) &&
    role !== 'administrator'
  ) {
    return roleHome;
  }
  if (
    (pathnameOnly === '/dashboard' || pathnameOnly.startsWith('/dashboard/')) &&
    role === 'citizen'
  ) {
    return roleHome;
  }
  return safePath;
}
