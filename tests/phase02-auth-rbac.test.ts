import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  BootstrapRefusedError,
  canAccessAdminPortal,
  canAccessCommandDashboard,
  canAccessDepartmentDashboard,
  canManageTargetUser,
  executeFirstAdminBootstrap,
  getDefaultHomeRouteForRole,
  getPermissionsForRole,
  hasPermission,
  sanitizeAuthRedirectPath,
  type AuthContext,
} from '@civiclens/business-logic';
import {
  adminAssignDepartmentSchema,
  adminUpdateUserRoleSchema,
  adminUpdateUserStatusSchema,
  forgotPasswordInputSchema,
  loginInputSchema,
  registerInputSchema,
  resetPasswordInputSchema,
  updateProfileInputSchema,
} from '@civiclens/validation';
import { parseAuthCallbackUrl } from '../apps/android/src/lib/oauth-parser';

describe('Phase 02 Registration, Login & Password Recovery Validation', () => {
  it('validates complete registration input and enforces password policy & terms consent', () => {
    const valid = registerInputSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.org',
      password: 'Civic@Password1',
      confirmPassword: 'Civic@Password1',
      phone: '+91 9876543210',
      acceptTerms: true,
    });
    expect(valid.success).toBe(true);

    const invalidEmail = registerInputSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'not-an-email',
      password: 'Civic@Password1',
      confirmPassword: 'Civic@Password1',
      acceptTerms: true,
    });
    expect(invalidEmail.success).toBe(false);

    const weakPassword = registerInputSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.org',
      password: 'password',
      confirmPassword: 'password',
      acceptTerms: true,
    });
    expect(weakPassword.success).toBe(false);

    const mismatch = registerInputSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.org',
      password: 'Civic@Password1',
      confirmPassword: 'Different@Password1',
      acceptTerms: true,
    });
    expect(mismatch.success).toBe(false);

    const missingTerms = registerInputSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@example.org',
      password: 'Civic@Password1',
      confirmPassword: 'Civic@Password1',
      acceptTerms: false,
    });
    expect(missingTerms.success).toBe(false);
  });

  it('rejects client-supplied role during registration to prevent privilege escalation', () => {
    const escalationAttempt = registerInputSchema.safeParse({
      fullName: 'Attacker User',
      email: 'attacker@example.org',
      password: 'Civic@Password1',
      confirmPassword: 'Civic@Password1',
      acceptTerms: true,
      role: 'administrator',
    });
    expect(escalationAttempt.success).toBe(false);
  });

  it('validates login, forgot password, and reset password inputs', () => {
    expect(
      loginInputSchema.safeParse({ email: 'citizen@example.org', password: 'secret' }).success,
    ).toBe(true);
    expect(loginInputSchema.safeParse({ email: 'bad', password: '' }).success).toBe(false);

    expect(forgotPasswordInputSchema.safeParse({ email: 'citizen@example.org' }).success).toBe(
      true,
    );
    expect(forgotPasswordInputSchema.safeParse({ email: 'bad' }).success).toBe(false);

    expect(
      resetPasswordInputSchema.safeParse({
        password: 'NewCivic@Password2',
        confirmPassword: 'NewCivic@Password2',
      }).success,
    ).toBe(true);
    expect(
      resetPasswordInputSchema.safeParse({
        password: 'weak',
        confirmPassword: 'weak',
      }).success,
    ).toBe(false);
  });

  it('rejects role, active-status, and department modification attempts in profile updates', () => {
    expect(
      updateProfileInputSchema.safeParse({
        fullName: 'Updated Name',
        phone: '+91 9876543210',
        avatarUrl: 'https://example.org/avatar.png',
      }).success,
    ).toBe(true);

    expect(
      updateProfileInputSchema.safeParse({
        fullName: 'A',
      }).success,
    ).toBe(false);

    expect(
      updateProfileInputSchema.safeParse({
        fullName: 'Updated Name',
        role: 'administrator',
      }).success,
    ).toBe(false);

    expect(
      updateProfileInputSchema.safeParse({
        fullName: 'Updated Name',
        isActive: true,
      }).success,
    ).toBe(false);

    expect(
      updateProfileInputSchema.safeParse({
        fullName: 'Updated Name',
        departmentIds: ['10000000-0000-4000-8000-000000000001'],
      }).success,
    ).toBe(false);
  });
});

describe('Phase 02 RBAC Matrix, Admin Governance & Bootstrap Security', () => {
  const roadsId = '10000000-0000-4000-8000-000000000001';
  const waterId = '10000000-0000-4000-8000-000000000003';

  const citizen: AuthContext = {
    userId: '11111111-1111-4111-8111-111111111111',
    role: 'citizen',
    departmentIds: [],
    isActive: true,
  };
  const officer: AuthContext = {
    userId: '22222222-2222-4222-8222-222222222222',
    role: 'department_officer',
    departmentIds: [roadsId],
    isActive: true,
  };
  const admin: AuthContext = {
    userId: '33333333-3333-4333-8333-333333333333',
    role: 'administrator',
    departmentIds: [],
    isActive: true,
  };

  it('enforces permission matrix and role home routes', () => {
    expect(getDefaultHomeRouteForRole('citizen')).toBe('/citizen');
    expect(getDefaultHomeRouteForRole('department_officer')).toBe('/dashboard');
    expect(getDefaultHomeRouteForRole('administrator')).toBe('/admin');

    expect(getPermissionsForRole('citizen')).not.toContain('admin:portal');
    expect(hasPermission(citizen, 'citizen:portal')).toBe(true);
    expect(hasPermission(citizen, 'dashboard:view')).toBe(false);
    expect(hasPermission(citizen, 'admin:users_manage')).toBe(false);

    expect(hasPermission(officer, 'dashboard:view')).toBe(true);
    expect(hasPermission(officer, 'admin:portal')).toBe(false);
    expect(canAccessDepartmentDashboard(officer, roadsId)).toBe(true);
    expect(canAccessDepartmentDashboard(officer, waterId)).toBe(false);

    expect(canAccessAdminPortal(admin)).toBe(true);
    expect(canAccessCommandDashboard(admin)).toBe(true);
    expect(hasPermission(admin, 'admin:audit_read')).toBe(true);
    expect(canAccessDepartmentDashboard(admin, waterId)).toBe(true);
  });

  it('prevents administrators from modifying their own role or suspension status', () => {
    expect(canManageTargetUser(admin, admin.userId).allowed).toBe(false);
    expect(canManageTargetUser(admin, officer.userId).allowed).toBe(true);
    expect(canManageTargetUser(officer, citizen.userId).allowed).toBe(false);

    expect(
      adminUpdateUserRoleSchema.safeParse({ role: 'department_officer', reason: 'Onboarding' })
        .success,
    ).toBe(true);
    expect(
      adminUpdateUserStatusSchema.safeParse({ isActive: false, reason: 'Policy violation' })
        .success,
    ).toBe(true);
    expect(
      adminAssignDepartmentSchema.safeParse({
        userId: officer.userId,
        departmentId: roadsId,
        isPrimary: true,
      }).success,
    ).toBe(true);
  });

  it('enforces one-time administrator bootstrap and refuses repeat promotion', async () => {
    let adminCount = 0;
    const promoteMock = vi.fn(async (userId: string) => {
      adminCount = 1;
      return { id: userId, email: 'first-admin@civiclens.org', role: 'administrator' };
    });

    const store = {
      countAdministrators: async () => adminCount,
      findProfileByEmail: async (email: string) =>
        email === 'first-admin@civiclens.org'
          ? { id: 'admin-uuid-1', email, role: 'citizen' }
          : null,
      promoteFirstAdministrator: promoteMock,
    };

    await expect(
      executeFirstAdminBootstrap(store, { email: 'missing@civiclens.org' }),
    ).rejects.toBeInstanceOf(BootstrapRefusedError);

    const result = await executeFirstAdminBootstrap(store, {
      email: 'first-admin@civiclens.org',
      note: 'Initial setup',
    });
    expect(result.role).toBe('administrator');
    expect(promoteMock).toHaveBeenCalledTimes(1);

    await expect(
      executeFirstAdminBootstrap(store, { email: 'first-admin@civiclens.org' }),
    ).rejects.toThrow(/already exists/i);
  });

  it('parses Android deep-link callbacks and sanitizes open redirects', () => {
    expect(sanitizeAuthRedirectPath('https://evil.example.com', '/citizen')).toBe('/citizen');
    expect(sanitizeAuthRedirectPath('//evil.example.com', '/citizen')).toBe('/citizen');
    expect(sanitizeAuthRedirectPath('/dashboard/roads', '/citizen')).toBe('/dashboard/roads');

    const codeParsed = parseAuthCallbackUrl('civiclens://auth/callback?code=oauth-code-123');
    expect(codeParsed.code).toBe('oauth-code-123');
    expect(codeParsed.cancelled).toBe(false);

    const hashParsed = parseAuthCallbackUrl(
      'civiclens://auth/callback#access_token=at-1&refresh_token=rt-1&type=recovery',
    );
    expect(hashParsed.accessToken).toBe('at-1');
    expect(hashParsed.refreshToken).toBe('rt-1');
    expect(hashParsed.type).toBe('recovery');

    const cancelledParsed = parseAuthCallbackUrl(
      'civiclens://auth/callback?error=access_denied&error_description=User+cancelled+login',
    );
    expect(cancelledParsed.cancelled).toBe(true);
    expect(cancelledParsed.error).toBe('access_denied');
  });

  it('contains RLS, privilege escalation guards, and audit policies in SQL migrations', () => {
    const phase1Sql = fs.readFileSync(
      path.resolve('supabase/migrations/20261208000100_init_foundation.sql'),
      'utf8',
    );
    const phase2Sql = fs.readFileSync(
      path.resolve('supabase/migrations/20261208000200_phase02_auth_rbac_audit.sql'),
      'utf8',
    );

    expect(phase1Sql).toContain('ENABLE ROW LEVEL SECURITY');
    expect(phase1Sql).toContain('prevent_self_role_escalation');
    expect(phase1Sql).toContain("'citizen'");

    expect(phase2Sql).toContain('ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY');
    expect(phase2Sql).toContain(
      'ALTER TABLE public.user_security_events ENABLE ROW LEVEL SECURITY',
    );
    expect(phase2Sql).toContain('auth.uid() = id AND is_active = true');
    expect(phase2Sql).toContain('bootstrap_first_administrator');
    expect(phase2Sql).toContain('REVOKE ALL ON FUNCTION public.bootstrap_first_administrator');
  });

  it('resolves @supabase/supabase-js from tooling/scripts/bootstrap-admin.mjs under pnpm isolation', async () => {
    const scriptUrl = pathToFileURL(path.resolve('tooling/scripts/bootstrap-admin.mjs')).href;
    const resolved = import.meta.resolve('@supabase/supabase-js', scriptUrl);
    const mod = await import(resolved);
    expect(typeof mod.createClient).toBe('function');
  });
});
