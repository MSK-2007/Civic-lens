# CivicLens — Phase 03 Implementation Plan: Core Complaint Management

- **Project Root**: `C:\Manish\Civic Lens`
- **Status**: **Planning & Architecture Review Only** (no schema migrations, code edits, or live database mutations executed)
- **Prerequisite Baseline**: Phase 01 & Phase 02 completed and verified in [`PHASE_02_FINAL_VERIFICATION.md`](./PHASE_02_FINAL_VERIFICATION.md)

---

## 1. Honest Assessment: What Already Exists vs. What Needs to Be Built

A full inspection of `supabase/`, `packages/*`, `apps/web/`, `apps/android/`, and `docs/` confirms that Phase 01/02 established strong contracts and auth/RBAC infrastructure, while all persistence, APIs, storage, notifications, and interactive complaint screens remain to be implemented.

### 1.1 Already Implemented (Reuse Directly)

| Layer                        | Existing Asset                                                                                                                                                                                                                                                                        | Observed State                                                                                                                                                                                                                                                              |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Database Core & Auth**     | [`20261208000100_init_foundation.sql`](../supabase/migrations/20261208000100_init_foundation.sql), [`20261208000200_phase02_auth_rbac_audit.sql`](../supabase/migrations/20261208000200_phase02_auth_rbac_audit.sql), [`0001_departments.sql`](../supabase/seed/0001_departments.sql) | `profiles`, `departments` (6 seeded rows with fixed UUIDs `10000000-...-000000000001..006`), `user_departments` (`is_active`, `is_primary`), `admin_audit_logs`, `user_security_events`, `is_administrator()`, `is_active_department_officer(dept_id)`, `set_updated_at()`. |
| **Storage Config**           | [`supabase/config.toml`](../supabase/config.toml)                                                                                                                                                                                                                                     | `[storage]` enabled with `file_size_limit = "25MiB"`, matching existing `attachmentSchema` (`25 * 1024 * 1024` bytes).                                                                                                                                                      |
| **Domain Types**             | [`packages/types/src/complaint.ts`](../packages/types/src/complaint.ts), [`packages/types/src/user.ts`](../packages/types/src/user.ts)                                                                                                                                                | `COMPLAINT_STATUSES` (7 states), `COMPLAINT_PRIORITIES` (`Critical`, `High`, `Medium`, `Low`), `GeoLocation`, `Complaint`, `Assignment`, `Attachment`, `StatusHistory`, and base `Permission` constants.                                                                    |
| **Validation Schemas**       | [`packages/validation/src/domain.ts`](../packages/validation/src/domain.ts)                                                                                                                                                                                                           | `complaintStatusSchema`, `complaintPrioritySchema`, `geoLocationSchema`, `complaintSchema` (`referenceNumber` regex `/^CL-\d{4}-\d{6,}$/`), `createComplaintInputSchema`, `assignmentSchema`, `attachmentSchema`, `statusHistorySchema`.                                    |
| **Business Logic**           | [`packages/business-logic/src/workflow.ts`](../packages/business-logic/src/workflow.ts), [`authorization.ts`](../packages/business-logic/src/authorization.ts), [`departments.ts`](../packages/business-logic/src/departments.ts)                                                     | `ALLOWED_STATUS_TRANSITIONS`, `isValidStatusTransition()`, `canRoleTransitionStatus()`, `canAccessDepartmentDashboard()`, `DEPARTMENT_SEED_DATA` with `slaTargetHours`.                                                                                                     |
| **Web Auth & Portal Shells** | [`middleware.ts`](../apps/web/src/middleware.ts), [`server-auth.ts`](../apps/web/src/lib/server-auth.ts), [`api-handler.ts`](../apps/web/src/lib/api-handler.ts), [`PortalShells.tsx`](../apps/web/src/components/PortalShells.tsx)                                                   | SSR cookie + Bearer JWT auth enforcement (`requireAuthenticatedUser`, `requireServerPageAccess`), route gating for `/citizen`, `/dashboard/*`, `/admin/*`, and reusable `CitizenShell` / `CommandShell`.                                                                    |
| **Design System**            | [`packages/design-system`](../packages/design-system/src/index.ts)                                                                                                                                                                                                                    | 15 accessible UI primitives (`Badge`, `Button`, `Card`, `Dialog`, `Dropdown`, `EmptyState`, `ErrorState`, `Header`, `Input`, `LoadingState`, `Select`, `Sidebar`, `Table`, `Tabs`, `Textarea`).                                                                             |

### 1.2 Not Yet Built (Phase 03 Scope)

| Layer                           | Gap to Implement in Phase 03                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **PostgreSQL Schema & Storage** | No complaint tables (`complaints`, `complaint_assignments`, `complaint_attachments`, `complaint_status_history`, `notifications`), no `CL-YYYY-NNNNNN` sequence/trigger, no Supabase Storage bucket (`complaint-attachments`) or `storage.objects` RLS policies, no Realtime publication entries, and [`database.types.ts`](../packages/shared/src/supabase/database.types.ts) only covers the 5 Phase 01/02 tables.                                                                      |
| **Shared Validation & Client**  | Missing query/filter/sort/pagination schemas, status-update schema, assignment-input schema, attachment upload-intent/finalize schemas, notification schemas, and all complaint/notification methods in [`CivicLensApiClient`](../packages/api-client/src/index.ts). Missing `'complaints:create'`, `'complaints:assign'`, `'notifications:read_own'` permissions if separated explicitly.                                                                                                |
| **Backend API (`/api/v1`)**     | Zero `/api/v1/complaints*` or `/api/v1/notifications*` route handlers in `apps/web/src/app/api/v1/`.                                                                                                                                                                                                                                                                                                                                                                                      |
| **Web Portal UI**               | [`citizen/page.tsx`](../apps/web/src/app/citizen/page.tsx), [`citizen/complaints/page.tsx`](../apps/web/src/app/citizen/complaints/page.tsx), [`dashboard/page.tsx`](../apps/web/src/app/dashboard/page.tsx), [`DepartmentDashboardFoundation`](../apps/web/src/components/PortalShells.tsx), and [`admin/page.tsx`](../apps/web/src/app/admin/page.tsx) render static/empty placeholders with no real complaint forms, queues, timelines, attachments, or notification inbox.            |
| **Android App**                 | [`(tabs)/submit.tsx`](<../apps/android/app/(tabs)/submit.tsx>), [`(tabs)/complaints.tsx`](<../apps/android/app/(tabs)/complaints.tsx>), and [`(tabs)/index.tsx`](<../apps/android/app/(tabs)/index.tsx>) are placeholders; no complaint detail/status/timeline screen or officer queue exists; **`expo-location`**, **`expo-image-picker`**, **`expo-document-picker`**, and **`expo-file-system`** are not yet installed in [`apps/android/package.json`](../apps/android/package.json). |

---

## 2. Database Migration Plan

Create one forward, idempotent migration: `supabase/migrations/20261208000300_phase03_core_complaints.sql` (preserving all Phase 01/02 tables, policies, and data).

### 2.1 New Enums & Sequence

1. `public.complaint_status`: `'Reported'`, `'Under Review'`, `'Assigned'`, `'In Progress'`, `'Awaiting External Action'`, `'Resolved'`, `'Reopened'`.
2. `public.complaint_priority`: `'Critical'`, `'High'`, `'Medium'`, `'Low'`.
3. `public.notification_type`: `'complaint_submitted'`, `'complaint_assigned'`, `'complaint_status_changed'`, `'complaint_reopened'`.
4. `public.complaint_ref_seq`: `CREATE SEQUENCE IF NOT EXISTS public.complaint_ref_seq START 1 INCREMENT 1;`
   - `BEFORE INSERT` trigger generates `reference_number = 'CL-' || to_char(now() AT TIME ZONE 'UTC', 'YYYY') || '-' || lpad(nextval('public.complaint_ref_seq')::text, 6, '0')` when omitted/unassigned, guaranteeing race-free uniqueness matching `/^CL-\d{4}-\d{6,}$/`.

### 2.2 New Tables & Constraints

1. **`public.complaints`**
   - Columns: `id uuid PK`, `reference_number text UNIQUE`, `reporter_id uuid NOT NULL FK profiles(id) ON DELETE RESTRICT`, `department_id uuid NOT NULL FK departments(id) ON DELETE RESTRICT`, `category public.department_category NOT NULL`, `title text CHECK (5..160 chars)`, `description text CHECK (15..4000 chars)`, `status public.complaint_status DEFAULT 'Reported'`, `priority public.complaint_priority DEFAULT 'Medium'`, `latitude double precision CHECK (-90..90)`, `longitude double precision CHECK (-180..180)`, `address text`, `ward text`, `current_assignee_id uuid FK profiles(id) ON DELETE SET NULL`, `sla_due_at timestamptz`, `resolved_at timestamptz`, `created_at`, `updated_at`.
   - Note on priority without fake AI: Phase 03 creates complaints with deterministic rule-based baseline priority (default `'Medium'`, or SLA/category-derived mapping documented clearly) until real Gemini triage arrives in Phase 04.
   - Triggers:
     - `trg_complaints_before_insert`: sets `reference_number`, derives `department_id` / validates `category` matches `departments.category`, computes `sla_due_at = created_at + make_interval(hours => dept.sla_target_hours)`.
     - `trg_complaints_updated_at`: reuses `public.set_updated_at()`.
     - `trg_complaints_validate_mutation`: rejects illegal state transitions or cross-department category mismatches; enforces that non-admin reporters can only execute `Resolved -> Reopened`.
   - Indexes: `(reporter_id, created_at DESC)`, `(department_id, status, created_at DESC)`, `(current_assignee_id, status)`, `(status, priority, created_at DESC)`, `GIN` full-text index on `to_tsvector('english', reference_number || ' ' || title || ' ' || description || ' ' || COALESCE(address, '') || ' ' || COALESCE(ward, ''))`.

2. **`public.complaint_assignments`**
   - Columns: `id uuid PK`, `complaint_id uuid FK complaints(id) ON DELETE CASCADE`, `department_id uuid FK departments(id) ON DELETE RESTRICT`, `assignee_id uuid FK profiles(id) ON DELETE RESTRICT`, `assigned_by uuid FK profiles(id) ON DELETE RESTRICT`, `notes text`, `is_active boolean DEFAULT true`, `assigned_at`, `unassigned_at`.
   - Constraint: partial unique index `ON (complaint_id) WHERE is_active = true` (at most one active assignee per complaint).
   - Trigger: validates `assignee_id` is an active profile AND either an active member of `user_departments` for `department_id` or an active `administrator`; keeps `complaints.current_assignee_id` synchronized when activated/deactivated.

3. **`public.complaint_attachments`**
   - Columns: `id uuid PK`, `complaint_id uuid FK complaints(id) ON DELETE CASCADE`, `uploaded_by uuid FK profiles(id) ON DELETE RESTRICT`, `storage_bucket text DEFAULT 'complaint-attachments'`, `storage_path text NOT NULL`, `original_filename text NOT NULL`, `mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf'))`, `size_bytes integer CHECK (size_bytes BETWEEN 1 AND 26214400)`, `caption text`, `created_at`.
   - Unique index on `(storage_bucket, storage_path)`.

4. **`public.complaint_status_history`** (append-only)
   - Columns: `id uuid PK`, `complaint_id uuid FK complaints(id) ON DELETE CASCADE`, `from_status public.complaint_status NULL`, `to_status public.complaint_status NOT NULL`, `changed_by uuid FK profiles(id) ON DELETE RESTRICT`, `reason text`, `metadata jsonb DEFAULT '{}'`, `created_at`.
   - No `UPDATE` or `DELETE` policies permitted.

5. **`public.notifications`**
   - Columns: `id uuid PK`, `recipient_id uuid FK profiles(id) ON DELETE CASCADE`, `complaint_id uuid FK complaints(id) ON DELETE CASCADE`, `type public.notification_type NOT NULL`, `title text NOT NULL`, `body text NOT NULL`, `metadata jsonb DEFAULT '{}'`, `is_read boolean DEFAULT false`, `read_at timestamptz`, `created_at`.
   - Index: `(recipient_id, is_read, created_at DESC)`.
   - Realtime: `ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications, public.complaints, public.complaint_status_history;`

### 2.3 Supabase Storage Bucket & `storage.objects` Policies

- Create private bucket `complaint-attachments` (`public = false`, `file_size_limit = 26214400`, `allowed_mime_types = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']`).
- Path format: `<department_id>/<complaint_id>/<attachment_uuid>_<safe_filename>`.
- `storage.objects` RLS:
  - `SELECT`: active `authenticated` user authorized to view `(storage.foldername(name))[2]::uuid` via `public.can_view_complaint(complaint_id)`.
  - `INSERT`: active `authenticated` user matching reporter or active officer of `(storage.foldername(name))[1]::uuid` or administrator.
  - `DELETE`: uploader (while complaint is `'Reported'`) or active administrator.

### 2.4 PostgreSQL RLS Policy Matrix

Helper: `public.can_view_complaint(target_complaint_id uuid)` (`STABLE SECURITY DEFINER`) returns true when `auth.uid()` is active AND (`reporter_id = auth.uid()` OR `is_active_department_officer(department_id)` OR `is_administrator()`).

| Table                      | `SELECT`                                                       | `INSERT`                                                                                             | `UPDATE`                                                                                    | `DELETE`                                            |
| -------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `complaints`               | Reporter OR active officer in `department_id` OR administrator | Active user with `reporter_id = auth.uid()`, `status = 'Reported'`, `current_assignee_id IS NULL`    | Reporter (`Resolved -> Reopened` only), active officer in `department_id`, or administrator | Administrator only                                  |
| `complaint_assignments`    | `can_view_complaint(complaint_id)`                             | Active officer in `department_id` or administrator                                                   | Active officer in `department_id` or administrator                                          | Administrator only                                  |
| `complaint_attachments`    | `can_view_complaint(complaint_id)`                             | Reporter (own complaint) OR active officer in `department_id` OR administrator                       | None (immutable metadata)                                                                   | Administrator or uploader on `'Reported'` complaint |
| `complaint_status_history` | `can_view_complaint(complaint_id)`                             | Active officer in `department_id`, administrator, or reporter on initial `'Reported'` / `'Reopened'` | None (append-only)                                                                          | None (append-only)                                  |
| `notifications`            | `recipient_id = auth.uid()`                                    | Server/DB triggers (`service_role` or `SECURITY DEFINER`)                                            | `recipient_id = auth.uid()` (`is_read` / `read_at` only via trigger guard)                  | None                                                |

---

## 3. API Endpoint Specification (`/api/v1`)

All endpoints use `withApiHandler` / `withRouteApiHandler`, `requireAuthenticatedUser`, Zod validation, `X-Request-Id` correlation headers, and canonical `ApiResponse<T>` envelopes.

| Method & Route                                            | Auth & Permission                                                             | Query / Payload                                                                                                                                                                                                                                                                                | Behavior & Response                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/complaints`                                 | Active authenticated user (`citizen`, `department_officer`, `administrator`)  | `createComplaintInputSchema` (`category`, `title`, `description`, `location`)                                                                                                                                                                                                                  | Maps `category` to active department row, inserts complaint (`CL-YYYY-NNNNNN` generated in DB), inserts initial `complaint_status_history` (`null -> Reported`), notifies reporter + active department officers (or administrators if unstaffed). Returns `201` `{ complaint, department }`.                       |
| `GET /api/v1/complaints`                                  | Active authenticated user                                                     | `search` (`q`), `scope` (`mine` \| `department` \| `all`), `status[]`, `priority[]`, `departmentId` / `category`, `assignedToMe`, `unassignedOnly`, `dateFrom`, `dateTo`, `sortBy` (`createdAt` \| `updatedAt` \| `priority` \| `slaDueAt`), `sortOrder` (`asc` \| `desc`), `page`, `pageSize` | Enforces role scope server-side: citizens can only query `scope=mine`; officers without admin role can only query their `departmentIds` (or `scope=mine`); administrators can query across all 6 departments. Returns `PaginatedResult<ComplaintListItem>` including department summary & active assignee summary. |
| `GET /api/v1/complaints/:id`                              | Active authenticated user authorized for complaint (`403` otherwise)          | Path param `id` (`uuidSchema`)                                                                                                                                                                                                                                                                 | Returns `{ complaint, department, reporter, activeAssignment, assignmentHistory, attachments, statusHistory, assignableOfficers }`. Attachments include fresh short-lived Storage signed download URLs (`15 min`).                                                                                                 |
| `PATCH /api/v1/complaints/:id/status`                     | Authorized per `canRoleTransitionStatus(role, current, toStatus)`             | `{ toStatus, reason? }` (`reason` mandatory for `Reopened` and `Awaiting External Action`)                                                                                                                                                                                                     | Validates transition against shared `workflow.ts`, updates complaint status + `resolved_at`, appends `complaint_status_history`, writes `admin_audit_logs` if admin-driven, creates `notifications` for reporter and active assignee.                                                                              |
| `POST /api/v1/complaints/:id/assign`                      | Active officer in `complaint.departmentId` or administrator (`403` otherwise) | `{ assigneeId, notes? }`                                                                                                                                                                                                                                                                       | Verifies `assigneeId` is an active officer assigned to `complaint.departmentId` (or admin). Deactivates existing active assignment, inserts new active assignment, syncs `current_assignee_id`, transitions `Reported` / `Under Review` -> `Assigned` (appending history), notifies assignee + reporter.           |
| `POST /api/v1/complaints/:id/attachments/upload-url`      | Reporter (on own complaint) or active officer in dept or administrator        | `{ filename, mimeType, sizeBytes, caption? }`                                                                                                                                                                                                                                                  | Enforces MIME allowlist (`jpeg`, `png`, `webp`, `pdf`), `sizeBytes <= 25 MiB`, and max `5` attachments per complaint. Returns `{ attachmentId, storageBucket, storagePath, signedUploadUrl, token }`.                                                                                                              |
| `POST /api/v1/complaints/:id/attachments`                 | Same uploader authorized for complaint                                        | `{ attachmentId, storagePath, originalFilename, mimeType, sizeBytes, caption? }`                                                                                                                                                                                                               | Verifies uploaded object actually exists in `storage.objects` under the expected prefix, inserts `complaint_attachments` record, returns `201` `{ attachment, signedDownloadUrl }`.                                                                                                                                |
| `DELETE /api/v1/complaints/:id/attachments/:attachmentId` | Uploader (when status is `'Reported'`) or administrator                       | Path params `id`, `attachmentId`                                                                                                                                                                                                                                                               | Deletes object from Supabase Storage and removes `complaint_attachments` row.                                                                                                                                                                                                                                      |
| `GET /api/v1/notifications`                               | Active authenticated user                                                     | `unreadOnly`, `page`, `pageSize`                                                                                                                                                                                                                                                               | Returns paginated notifications strictly for `authContext.userId` plus `unreadCount`.                                                                                                                                                                                                                              |
| `PATCH /api/v1/notifications/:id/read`                    | Notification recipient (`403`/`404` otherwise)                                | Path param `id`                                                                                                                                                                                                                                                                                | Marks notification read (`is_read = true`, `read_at = now()`).                                                                                                                                                                                                                                                     |
| `POST /api/v1/notifications/read-all`                     | Active authenticated user                                                     | Empty body                                                                                                                                                                                                                                                                                     | Marks all unread notifications for `authContext.userId` as read.                                                                                                                                                                                                                                                   |

---

## 4. Role Workflows

### 4.1 Citizen Workflow

1. **Submit Complaint** (`/citizen/complaints/new` on Web, `(tabs)/submit` on Android):
   - Select one of the 6 municipal departments (showing SLA target hours from `DEPARTMENT_SEED_DATA`).
   - Enter title, detailed description, address/ward, and capture GPS coordinates (browser `navigator.geolocation` + manual lat/lng fallback on Web; `expo-location` with permission handling + manual fallback on Android).
   - Optionally attach up to 5 photos/PDFs (camera/gallery picker on Android, file dropzone on Web) via signed Storage upload before/after record creation.
   - Receive unique reference number (`CL-YYYY-NNNNNN`) + submission notification and redirect to complaint detail.
2. **Track & Search Own Complaints** (`/citizen/complaints`, `(tabs)/complaints`):
   - Search by reference number/title/address, filter by status/category, sort by date or status, paginate cleanly.
   - Real-time or reloadable status timeline (`complaint_status_history`), assigned department/officer status, and attachment previews.
3. **Reopen Resolved Complaint**:
   - When status is `Resolved`, citizen can reopen (`Resolved -> Reopened`) with a mandatory reason; triggers status history entry and notifies assigned officer/department.
4. **Notifications**:
   - View submission confirmation, officer assignment, and status-change alerts with unread badge & mark-as-read actions.

### 4.2 Department Officer Workflow

1. **Scoped Department Queue** (`/dashboard/[department]` & `/dashboard` on Web; Officer view in Android):
   - Displays only complaints belonging to departments in the officer's active `user_departments` memberships.
   - Filter by `Unassigned`, `Assigned to Me`, status, priority, search term, date range, and SLA sort order (`slaDueAt ASC`).
2. **Triage, Assignment & Investigation** (`/dashboard/[department]/complaints/[id]`):
   - Assign unassigned complaint to self or a colleague within the same department (`POST /api/v1/complaints/:id/assign`).
   - Transition complaint across operational statuses (`Under Review`, `Assigned`, `In Progress`, `Awaiting External Action`, `Resolved`) with progress notes/reasons recorded in `complaint_status_history`.
   - Attach inspection/resolution photo or document evidence via `complaint-attachments`.
3. **Cross-Department Protection**:
   - Server, middleware, and RLS reject any read, assignment, or status mutation against complaints in unassigned departments (`403 FORBIDDEN`).

### 4.3 Administrator Workflow

1. **Cross-Department Oversight** (`/admin/complaints` + enhanced `/admin` & `/dashboard`):
   - Full oversight across all 6 departments with global search, department filter, status/priority filter, SLA breach indicators (`slaDueAt < now()` while unresolved), and pagination.
2. **Governance & Intervention**:
   - Reassign stalled complaints to any active officer in the complaint's department.
   - Intervene on complaint status transitions with mandatory reason (logged to both `complaint_status_history` and `admin_audit_logs`).
   - Receive/view system oversight visibility without duplicating separate fake admin data.

---

## 5. Web & Android Implementation Plan

### 5.1 Shared Packages Updates

1. `packages/types/src/complaint.ts`: Add `Notification`, `NotificationType`, `ComplaintListItem`, `ComplaintDetail`, `ComplaintListQuery`, `AttachmentWithUrl` interfaces.
2. `packages/types/src/user.ts` & `packages/business-logic/src/authorization.ts`: Align `Permission` matrix (`complaints:create`, `complaints:assign`, `notifications:read_own`) while keeping Phase 02 permissions backward compatible.
3. `packages/validation/src/domain.ts`: Add `complaintListQuerySchema`, `updateComplaintStatusInputSchema`, `assignComplaintInputSchema`, `attachmentUploadIntentSchema`, `finalizeAttachmentInputSchema`, `notificationsQuerySchema`.
4. `packages/api-client/src/index.ts`: Add typed methods (`createComplaint`, `listComplaints`, `getComplaintDetail`, `updateComplaintStatus`, `assignComplaint`, `createAttachmentUploadUrl`, `finalizeAttachment`, `deleteAttachment`, `listNotifications`, `markNotificationRead`, `markAllNotificationsRead`) so Web and Android share identical request validation and error parsing.
5. `packages/shared/src/supabase/database.types.ts`: Update `Database` type definitions (via `supabase gen types` or verified aligned schema types) for the 5 new tables and 3 enums.

### 5.2 Web App (`apps/web`)

1. **Routes**:
   - `/citizen`: Real active summary counts + quick "Report New Issue" CTA + 6-department directory.
   - `/citizen/complaints` & `/citizen/complaints/new` & `/citizen/complaints/[id]`: Full citizen intake, search/filter/pagination list, attachment uploader, detail view with timeline + `Resolved -> Reopened` modal.
   - `/dashboard`: Command overview showing department queue summaries across authorized departments.
   - `/dashboard/[department]` & `/dashboard/[department]/complaints/[id]`: Real department queue replacing `DepartmentDashboardFoundation` static message, with officer assignment dropdown, status workflow transitions, attachment viewer/uploader, and SLA badge.
   - `/admin/complaints` & `/admin/complaints/[id]`: Cross-department administrator oversight table + audit/intervention drawer.
   - Header Notification Inbox (`PortalShells.tsx`): Unread counter pill backed by `/api/v1/notifications` + optional Supabase Realtime channel subscription for instant updates.
2. **State Coverage**: Every page/panel implements explicit `LoadingState`, `EmptyState`, `ErrorState`, and accessible success feedback from `@civiclens/design-system`.

### 5.3 Android App (`apps/android`)

1. **Dependencies to Add**: `expo-location`, `expo-image-picker`, `expo-document-picker`, `expo-file-system` (via `pnpm --filter @civiclens/android exec npx expo install ...` to match Expo SDK 58 compatible versions).
2. **Shared Parity Screens**:
   - `(tabs)/index.tsx`: Role-aware home showing live summary counts + unread notification indicator + quick actions.
   - `(tabs)/submit.tsx`: Real complaint submission form with department selector, GPS capture button ("Use Current GPS Location" via `expo-location` + manual fallback), and photo/PDF attachment upload via signed upload URL (`expo-image-picker` / `expo-document-picker` -> `PUT` binary upload -> finalize API).
   - `(tabs)/complaints.tsx`: For `citizen` -> My Complaints list; for `department_officer` / `administrator` -> Department/All Queue tab toggle; includes search bar, status filter chips, pull-to-refresh, and pagination.
   - `complaints/[id].tsx` (new Expo Router stack screen): Full complaint detail, attachment gallery/preview, status timeline, citizen `Reopen` action (`Resolved -> Reopened`), and officer/admin assignment & status transition controls!
   - `notifications.tsx` (or header drawer/tab badge): Live notification inbox synced with `/api/v1/notifications` + mark read.

---

## 6. Security & RLS Test Plan

Every Phase 03 permission boundary will be tested against both mocked route unit tests AND live PostgreSQL RLS / HTTP sessions:

1. **Citizen Isolation**:
   - Citizen A cannot `GET /api/v1/complaints/:id` or `SELECT` directly via PostgREST for Citizen B's complaint (`403` / `0` rows).
   - Citizen cannot `POST /api/v1/complaints/:id/assign` or update status to `'In Progress'` / `'Resolved'` via API or PostgREST (`403` / trigger exception).
   - Citizen CAN transition own `'Resolved'` complaint to `'Reopened'` with valid reason, and cannot reopen `'Reported'` or `'In Progress'`.
2. **Officer Department Isolation**:
   - `ROADS` officer can read/assign/transition `ROADS` complaints via API and PostgREST.
   - `ROADS` officer gets `403` (`0` rows via RLS) on `WATER` complaints, `WATER` attachment signed URLs, and cross-department officer assignment (`assigning a WATER-only officer to a ROADS complaint` fails!).
3. **Storage & Attachment Hardening**:
   - Attempting signed upload URL creation with disallowed MIME (e.g. `application/x-msdownload`) or `sizeBytes > 25 MiB` fails with `422 VALIDATION_ERROR`.
   - Unauthorized user cannot read `storage.objects` in `complaint-attachments` for another user's/department's complaint.
   - `finalizeAttachment` verifies the object path belongs to `:id` and actually exists in Storage.
4. **Notification Privacy**:
   - User A cannot read or mark read User B's notifications via API or PostgREST RLS (`403`/`404`, `0` rows).

---

## 7. Automated Testing Plan

1. **Unit & Contract Tests (`tests/`)**:
   - `tests/phase03-validation-workflow.test.ts`: Test query filter/sort/pagination schemas, MIME/size schemas, reference number formatting, SLA calculations, notification schemas, and `CivicLensApiClient` complaint/attachment/notification request builders.
   - `tests/phase03-api-security.test.ts`: Test all `/api/v1/complaints*` and `/api/v1/notifications*` route handlers for `401`, `403` (cross-citizen, cross-department, suspended user), `422` (invalid transitions/payloads), `201`/`200` happy paths, audit log emission, and notification fan-out.
2. **End-to-End & Live Integration Verification**:
   - Headless Chrome E2E workflow (`apps/web/e2e/phase03-complaints.spec.ts` / live verification script against ephemeral test users cleaned up afterward):
     - Citizen registers/signs in -> submits complaint with geolocation + real image upload -> verifies `CL-YYYY-NNNNNN` reference number and notification.
     - Officer signs in -> views queue -> filters/searches -> assigns complaint -> updates status (`Reported -> Assigned -> In Progress -> Resolved`) -> timeline & citizen notification verified.
     - Citizen reopens (`Resolved -> Reopened`) -> officer sees reopened state.
     - Administrator oversees across departments -> validates audit logs.
     - Verify direct Supabase RLS queries with citizen and officer Bearer JWTs.
   - Android config check + TypeScript check + ESLint + Expo Android production bundle export (`expo export --platform android`).
3. **CI / Regression Gate**:
   - `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm --filter @civiclens/android config:check`.

---

## 8. Sequencing, Dependencies & Risk Analysis

### 8.1 Recommended Implementation Order

1. **Step 1 (Database & Types)**: Author `supabase/migrations/20261208000300_phase03_core_complaints.sql`, apply migration cleanly (without resetting Phase 01/02 data), update `packages/shared/src/supabase/database.types.ts`.
2. **Step 2 (Shared Packages)**: Extend `@civiclens/types`, `@civiclens/validation`, `@civiclens/business-logic`, and `@civiclens/api-client`; add unit tests.
3. **Step 3 (Backend APIs & Storage)**: Implement `/api/v1/complaints/*` and `/api/v1/notifications/*` routes + Storage upload-url/finalize verification; add API security tests.
4. **Step 4 (Web Portals)**: Build citizen submission/tracking/detail, department officer dashboard queues/detail, administrator oversight, and header notification inbox.
5. **Step 5 (Android Parity)**: Install Expo media/location dependencies (`expo-location`, `expo-image-picker`, `expo-document-picker`, `expo-file-system`), implement mobile submission/queue/detail/notifications screens sharing `@civiclens/api-client`.
6. **Step 6 (Live Verification)**: Run automated test suite, live RLS/Storage/API verification, headless Chrome flow, and Android bundle verification.

### 8.2 Key Risks & Mitigations

| Risk                                                                                               | Impact                                                                                            | Mitigation                                                                                                                                                                                      |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Expo SDK 58 dependency drift (`expo-location`, `expo-image-picker`, `expo-document-picker`)**    | Metro bundler or React 19 / RN 0.88 compatibility errors on Android                               | Install strictly via `npx expo install` against Expo SDK 58 resolution table and verify immediately with `expo export --platform android` and `pnpm typecheck`.                                 |
| **Next.js serverless request body size limit (e.g. 4.5 MB on deployments vs. 25 MiB attachments)** | Large photo/PDF uploads failing through Next.js API routes                                        | Use two-step signed upload (`POST .../upload-url` -> direct `PUT` binary upload from browser/Android to Supabase Storage -> `POST .../attachments` verification).                               |
| **Attachment orphan files in Storage**                                                             | Users upload binary to signed URL then abandon form submission                                    | Restrict upload URL creation to existing complaint ID (`POST /complaints` creates complaint first, then client uploads attachments), plus support attachment delete on `'Reported'` complaints. |
| **Concurrent `CL-YYYY-NNNNNN` collisions**                                                         | Duplicate reference numbers under concurrent submissions                                          | Generate reference numbers atomically in PostgreSQL via `nextval('public.complaint_ref_seq')` inside `BEFORE INSERT` trigger.                                                                   |
| **Status transition bypass via direct Supabase client calls**                                      | Malicious user bypassing API route validation to set status `'Resolved'` via PostgREST            | Mirror `ALLOWED_STATUS_TRANSITIONS` and role constraints inside a PostgreSQL `BEFORE UPDATE` trigger (`trg_complaints_validate_mutation`) in addition to RLS policies.                          |
| **Web vs. Android localhost cookie/API differences**                                               | Android emulator/device cannot reach `localhost:3000` if `EXPO_PUBLIC_API_URL` points to loopback | Continue routing Android API requests through `EXPO_PUBLIC_API_URL` with `Authorization: Bearer <jwt>` (now verified end-to-end with RLS propagation fixed in Phase 02).                        |

---

## 9. Confirmation Before Implementation

No code changes, dependency installs, or database migrations have been executed. Implementation of Step 1 onward will begin once you approve this plan.
