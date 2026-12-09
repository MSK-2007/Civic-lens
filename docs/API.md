# CivicLens API Specification (v1)

## 1. Conventions

- **Base Path**: `/api/v1`
- **Auth**: Cookie SSR session (`@supabase/ssr`) or `Authorization: Bearer <supabase-jwt>`. Bearer tokens are forwarded into `createServerSupabaseClient` so PostgreSQL RLS evaluates `auth.uid()` consistently for Web, Mobile, and API clients.
- **Correlation Header**: Every response sets `X-Request-Id`.
- **Envelopes**: `{ success: true, data, meta }` or `{ success: false, error: { code, message, details?, requestId }, meta }`.

## 2. Public, Auth & Profile Endpoints (Phase 01–02)

- `GET /api/v1/health`: Validates server env, queries Supabase PostgreSQL (`public.departments`), and reports AI provider status (`200` or `503`).
- `GET /api/v1/departments`: Returns active municipal departments.
- `GET /api/v1/auth/me`: Requires active authenticated user; returns `user`, `role`, `permissions`, `departmentIds`, `departmentMemberships`, and `defaultHomeRoute`. Rejects suspended accounts with `403 FORBIDDEN`.
- `POST /api/v1/auth/events`: Records authenticated security event (`auth.login`, `auth.oauth_login`, `auth.logout`, `auth.password_reset`, `auth.session_restored`).
- `POST /api/v1/auth/logout`: Logs `auth.logout` event (if authenticated) and clears SSR Supabase session.
- `GET /api/v1/profile`: Returns `user`, `departmentIds`, `departmentMemberships`, and recent `securityEvents`.
- `PATCH /api/v1/profile`: Validates `updateProfileInputSchema` (`fullName`, `phone`, `avatarUrl` only). Strictly rejects `role`, `isActive`, and `departmentIds` (`422 VALIDATION_ERROR`).

## 3. Core Complaint Management Endpoints (Phase 03)

- `POST /api/v1/complaints`: Validates `createComplaintInputSchema` and invokes `create_complaint_with_history` RPC (`CL-YYYY-NNNNNN` ref, initial status history `null -> Reported`, submission notifications). Returns `201`.
- `GET /api/v1/complaints`: Role-scoped bounded pagination (`pageSize <= 50`), search (`search`), filters (`scope`, `status`, `priority`, `slaStatus` (`all | on_track | at_risk | breached | resolved_within_sla | resolved_after_sla`), `escalatedOnly`, `departmentId`, `category`, `assignedToMe`, `unassignedOnly`, `dateFrom`, `dateTo`), and sorting (`createdAt`, `updatedAt`, `priority`, `slaDueAt`, `status`). Each item includes authoritative `slaState` alongside `isSlaOverdue`. Citizens see only own complaints (`403` for `scope=department|all`); officers see only assigned departments (`403` for unassigned department or `scope=all`); administrators see all 6 departments.
- `GET /api/v1/complaints/:id`: Returns full `ComplaintDetail` (`complaint`, `department`, `reporter`, `activeAssignment`, `assignmentHistory`, `attachments` with 15-minute signed Storage URLs, chronological `statusHistory`, `assignableOfficers`, `allowedNextStatuses`). Enforces ownership/department/admin access (`403 FORBIDDEN` / `404 NOT_FOUND`).
- `PATCH /api/v1/complaints/:id/status`: Validates `updateComplaintStatusInputSchema` + `canRoleTransitionStatus()` (`403` if citizen attempts non-reopen transitions, `422` for invalid state transitions or missing mandatory reason), executes `transition_complaint_status` RPC atomically.
- `POST /api/v1/complaints/:id/assign`: Requires `complaints:assign` + department authorization; executes `assign_complaint_to_officer` RPC atomically (`FOR UPDATE` row lock, assignee department verification, history + notifications + admin audit log). Returns `201`.
- `POST /api/v1/complaints/:id/attachments/upload-url`: Validates `attachmentUploadIntentSchema` (JPEG/PNG/WEBP/PDF, `<= 25 MiB`, `< 5` existing attachments), creates a private signed upload URL on `complaint-attachments/<departmentId>/<complaintId>/<attachmentId>_<safeFilename>`.
- `POST /api/v1/complaints/:id/attachments`: Validates `finalizeAttachmentInputSchema` and invokes `finalize_complaint_attachment` RPC (verifies actual binary existence, MIME type, size limit, prefix match, and max 5 cap). Returns `201`.
- `DELETE /api/v1/complaints/:id/attachments/:attachmentId`: Deletes metadata & Storage binary when called by administrator or original uploader while complaint is `'Reported'` (`403` otherwise).
- `POST /api/v1/complaints/:id/attachments/abandoned`: Removes an unfinalized Storage object under the complaint prefix; refuses (`409 CONFLICT`) if the path is already committed in `complaint_attachments`.

## 4. Notifications Endpoints (Phase 03)

- `GET /api/v1/notifications`: Paginated notification inbox for authenticated `recipient_id = auth.uid()` (`unreadOnly`, `page`, `pageSize`) plus `unreadCount`.
- `PATCH /api/v1/notifications/:id/read`: Marks a single notification owned by `auth.uid()` as read (`404` if missing or owned by another user).
- `POST /api/v1/notifications/read-all`: Marks all unread notifications for `auth.uid()` as read.

## 5. Administrator Endpoints (`/api/v1/admin/*`, Phase 02)

All admin endpoints enforce `requireAuthenticatedUser` + `assertPermission(authContext, ...)`:

- `GET /api/v1/admin/users`: Paginated user directory (`search`, `role`, `status`, `page`, `pageSize`).
- `GET /api/v1/admin/users/:id`: User details, department memberships, security events, and audit logs.
- `PATCH /api/v1/admin/users/:id/role`: Updates target user role (blocks self-modification) and records `admin_audit_logs` + `user_security_events`.
- `PATCH /api/v1/admin/users/:id/status`: Activates or suspends target user with mandatory `reason` (blocks self-suspension) and writes audit/security logs.
- `GET /api/v1/admin/departments`: Lists all 6 departments with active officer counts and assigned officer details.
- `POST /api/v1/admin/officers/assignments`: Assigns a user to a department (promoting `citizen` -> `department_officer` when `promoteToOfficerIfCitizen=true`) and audits the change.
- `PATCH /api/v1/admin/officers/assignments/:assignmentId`: Activates, deactivates, or toggles primary status on an assignment and audits the change.
- `GET /api/v1/admin/audit-logs`: Paginated append-only `admin_audit_logs` supporting `action` filter, `actorId` filter, `page`, and bounded `pageSize <= 100`.

## 6. Operational Command, SLA & Routing Endpoints (Phase 04)

All Phase 04 operational endpoints execute strictly through the **caller's authenticated Supabase client** (`auth.uid()` evaluated in PostgreSQL RLS / `SECURITY DEFINER` permission guards) without using `service_role` to bypass caller authorization:

- `GET /api/v1/operations/metrics`: Requires `dashboard:view` (`department_officer` or `administrator`); optional `departmentId` verified against department assignments (`403` for citizens, suspended accounts, or unassigned departments). Invokes `get_command_operational_metrics` RPC returning exact SQL-aggregated open, unassigned, `onTrack`, `atRisk`, `breached`, `escalated`, `resolvedWithinSla`, `resolvedAfterSla`, status/priority breakdowns, and per-department matrix.
- `GET /api/v1/operations/workloads`: Requires `department:read_assigned`; optional `departmentId`. Invokes `get_department_officer_workloads` returning `userId`, `fullName`, `departmentId`, `departmentCode`, `departmentName`, `isPrimary`, `activeCount`, `overdueCount`, and `resolved30dCount` with zero personal email/phone exposure.
- `POST /api/v1/complaints/:id/escalate`: Requires `department:manage_records` and active department authorization (`403` otherwise); validates `complaintEscalateInputSchema` (`priority?`, `reason` `10..1000` chars) and invokes `escalate_complaint` RPC atomically (`FOR UPDATE`), updating escalation level (`1..5`), optional priority override, `complaint_status_history`, `admin_audit_logs`, and de-duplicated notifications.
- `POST /api/v1/complaints/batch-assign`: Requires `complaints:assign`; validates `batchAssignInputSchema` (`1..20` unique complaint UUIDs, `assigneeId`, `notes?`) and executes single-transaction `batch_assign_complaints` RPC (`ORDER BY id ASC FOR UPDATE` locks, pre-mutation validation, full rollback on any failure, mandatory `>= 5`-char note if any complaint is already assigned).
- `GET /api/v1/operations/export`: Requires `department:read_assigned` (`403` for citizens or unauthorized department/`scope=all`). Streams RFC-4180 CSV (`Content-Type: text/csv; charset=utf-8`), deterministically ordered (`sortBy` + `id ASC`), bounded to `limit <= 1000` (`X-Export-Row-Count`, `X-Export-Truncated`), omitting reporter email/phone/PII, and prefixing cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'`.

## 7. AI Intelligence & pgvector Semantic Endpoints (Phase 05)

All `/api/v1/ai/*` endpoints enforce `requireAuthenticatedUser`, server-only Gemini invocation (`GEMINI_API_KEY` never exposed), sliding-window rate limits (`429 RATE_LIMITED`), strict Zod request/response validation, and explicit `503 SERVICE_UNAVAILABLE` (`AI_NOT_CONFIGURED`) when Gemini is unconfigured (never substituting mock AI):

- `POST /api/v1/ai/classify`: Requires `complaints:create` (plus complaint authorization if `complaintId` supplied). Classifies strictly into live active `public.departments` categories; returns department recommendation, priority advisory, uncalibrated confidence contract, keywords, and urgency signals (`isAdvisoryOnly: true`).
- `POST /api/v1/ai/priority`: Evaluates priority risk from explicit evidence without inventing emergency facts (`department:manage_records` + department access required when persisting). Never mutates `complaints.priority` directly.
- `POST /api/v1/ai/duplicates`: Generates a `768`-dimension L2-normalized MRL query vector (`gemini-embedding-001`) and invokes `search_similar_complaints` RPC (SQL-scoped: citizens see own complaints only, officers see authorized departments only, administrators see all).
- `POST /api/v1/ai/related`: Loads authorized complaint embedding (or generates/persists if absent/incompatible) and returns semantic similarity + real Haversine distance (`potential_duplicate`, `related_incident`, `similar_issue`, `uncertain`).
- `GET /api/v1/ai/recommendations`: Supports `?complaintId=` (per-complaint insights, embedding status, relationships, and AI health), queue pagination (`department:read_assigned`, `403` for citizens), or `?overview=true` (`admin:portal` governance dashboard metrics).
- `POST /api/v1/ai/recommendations/:id/review`: Requires `department:manage_records` and active complaint department authorization; invokes `review_ai_recommendation` (`accepted`, `rejected`, `overridden`) with mandatory `>= 5`-char reason on reject/override and optional explicit human-approved priority application (`applyPriority: true`).
- `POST /api/v1/ai/recommendations/:id/regenerate`: Requires `department:manage_records` and active complaint department authorization; re-runs Gemini classification/priority + embedding refresh safely, recording `'failed'` status if the provider errs.
- `POST /api/v1/ai/relationships`: Requires `department:manage_records` and authorization across both complaints; records/reviews semantic candidate relationships without auto-merging or closing complaints.
