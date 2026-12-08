export const USER_ROLES = ['citizen', 'department_officer', 'administrator'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const PERMISSIONS = [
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
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserDepartment {
  id: string;
  userId: string;
  departmentId: string;
  isPrimary: boolean;
  isActive: boolean;
  assignedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserDepartmentMembership extends UserDepartment {
  departmentName: string;
  departmentCode: string;
  departmentSlug: string;
}

export interface AdminAuditLog {
  id: string;
  actorId: string | null;
  actorRole: UserRole | null;
  action: string;
  targetUserId: string | null;
  targetDepartmentId: string | null;
  metadata: Record<string, unknown>;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface UserSecurityEvent {
  id: string;
  userId: string;
  eventType: string;
  provider: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminUserSummary {
  user: User;
  departmentMemberships: UserDepartmentMembership[];
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
