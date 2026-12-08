import { describe, expect, it } from 'vitest';
import {
  canAccessAdminPortal,
  canAccessCommandDashboard,
  canAccessDepartmentDashboard,
  canModifyUserRole,
  canRoleTransitionStatus,
  hasRequiredRole,
  isAdministrator,
  isDepartmentOfficer,
  isValidStatusTransition,
  isValidUserRole,
  scoreToPriority,
  type AuthContext,
} from '@civiclens/business-logic';

describe('Role & Authorization Utilities', () => {
  const citizenAuth: AuthContext = {
    userId: 'user-1',
    role: 'citizen',
    departmentIds: [],
    isActive: true,
  };

  const officerAuth: AuthContext = {
    userId: 'user-2',
    role: 'department_officer',
    departmentIds: ['10000000-0000-4000-8000-000000000001'],
    isActive: true,
  };

  const adminAuth: AuthContext = {
    userId: 'user-3',
    role: 'administrator',
    departmentIds: [],
    isActive: true,
  };

  const inactiveAdmin: AuthContext = {
    ...adminAuth,
    isActive: false,
  };

  it('validates role strings strictly', () => {
    expect(isValidUserRole('citizen')).toBe(true);
    expect(isValidUserRole('department_officer')).toBe(true);
    expect(isValidUserRole('administrator')).toBe(true);
    expect(isValidUserRole('superadmin')).toBe(false);
    expect(isValidUserRole(null)).toBe(false);
  });

  it('enforces role-based access and inactive account blocking', () => {
    expect(hasRequiredRole(citizenAuth, ['citizen'])).toBe(true);
    expect(hasRequiredRole(citizenAuth, ['administrator'])).toBe(false);
    expect(hasRequiredRole(inactiveAdmin, ['administrator'])).toBe(false);

    expect(isAdministrator(adminAuth)).toBe(true);
    expect(isAdministrator(officerAuth)).toBe(false);
    expect(isDepartmentOfficer(officerAuth)).toBe(true);

    expect(canAccessAdminPortal(adminAuth)).toBe(true);
    expect(canAccessAdminPortal(officerAuth)).toBe(false);
    expect(canAccessAdminPortal(citizenAuth)).toBe(false);
    expect(canModifyUserRole(adminAuth)).toBe(true);
    expect(canModifyUserRole(citizenAuth)).toBe(false);

    expect(canAccessCommandDashboard(citizenAuth)).toBe(false);
    expect(canAccessCommandDashboard(officerAuth)).toBe(true);
    expect(canAccessCommandDashboard(adminAuth)).toBe(true);
  });

  it('scopes department officers strictly to assigned departments', () => {
    const roadsId = '10000000-0000-4000-8000-000000000001';
    const wasteId = '10000000-0000-4000-8000-000000000002';

    expect(canAccessDepartmentDashboard(officerAuth, roadsId)).toBe(true);
    expect(canAccessDepartmentDashboard(officerAuth, wasteId)).toBe(false);
    expect(canAccessDepartmentDashboard(adminAuth, wasteId)).toBe(true);
    expect(canAccessDepartmentDashboard(citizenAuth, roadsId)).toBe(false);
  });

  it('enforces valid status transitions and priority score mapping', () => {
    expect(isValidStatusTransition('Reported', 'Under Review')).toBe(true);
    expect(isValidStatusTransition('Reported', 'Resolved')).toBe(false);
    expect(canRoleTransitionStatus('citizen', 'Resolved', 'Reopened')).toBe(true);
    expect(canRoleTransitionStatus('citizen', 'Reported', 'Assigned')).toBe(false);
    expect(canRoleTransitionStatus('department_officer', 'Assigned', 'In Progress')).toBe(true);

    expect(scoreToPriority(90)).toBe('Critical');
    expect(scoreToPriority(70)).toBe('High');
    expect(scoreToPriority(45)).toBe('Medium');
    expect(scoreToPriority(15)).toBe('Low');
  });
});
