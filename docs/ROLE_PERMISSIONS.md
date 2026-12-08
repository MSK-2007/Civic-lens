# CivicLens Role-Based Access Control (RBAC) & Permission Matrix

## 1. Roles

CivicLens enforces three authorization roles defined in `USER_ROLES` (`@civiclens/types`) and `public.user_role` (PostgreSQL):

1. `citizen` (default role for all self-registrations)
2. `department_officer` (scoped to assigned active entries in `public.user_departments`)
3. `administrator` (central governance and system administration)

## 2. Permission Matrix (`ROLE_PERMISSIONS`)

| Permission                  | `citizen` | `department_officer` |  `administrator`  |
| --------------------------- | :-------: | :------------------: | :---------------: |
| `citizen:portal`            |    Yes    |         Yes          |        Yes        |
| `profile:read_own`          |    Yes    |         Yes          |        Yes        |
| `profile:update_own`        |    Yes    |         Yes          |        Yes        |
| `complaints:read_own`       |    Yes    |          No          |        No         |
| `dashboard:view`            |    No     |         Yes          |        Yes        |
| `department:read_assigned`  |    No     |    Assigned Only     | All 6 Departments |
| `department:manage_records` |    No     |    Assigned Only     | All 6 Departments |
| `admin:portal`              |    No     |          No          |        Yes        |
| `admin:users_read`          |    No     |          No          |        Yes        |
| `admin:users_manage`        |    No     |          No          |        Yes        |
| `admin:departments_assign`  |    No     |          No          |        Yes        |
| `admin:audit_read`          |    No     |          No          |        Yes        |

## 3. Enforcement Layers

1. **Database RLS & Triggers**: `profiles`, `departments`, `user_departments`, `admin_audit_logs`, and `user_security_events` enforce row-level access and block self-role escalation or self-reactivation.
2. **API Middleware (`requireAuthenticatedUser`, `assertPermission`, `assertDepartmentAccess`)**: Independently validates Supabase JWT/cookies, checks `profiles.is_active`, and checks `ROLE_PERMISSIONS` + `user_departments` on every request.
3. **Web Middleware (`apps/web/src/middleware.ts`) & Server Components (`requireServerPageAccess`)**: Blocks unauthenticated, suspended, or unauthorized users before protected pages render.
4. **Android Navigation Guards (`app/(tabs)/_layout.tsx`, `app/(auth)/_layout.tsx`)**: Enforces active session + backend-verified `isActive` state from `AuthProvider`.
5. **Self-Modification Safeguards**: `canManageTargetUser` prohibits administrators from modifying their own role or suspending themselves via the Admin API.
