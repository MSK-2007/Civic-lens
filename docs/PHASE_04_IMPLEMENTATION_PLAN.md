# CivicLens — Phase 04 Implementation Plan (Operational Command, SLA Tracking & Assignment Workflows)

- **Project Root**: `C:\Manish\Civic Lens`
- **Target Phase**: Phase 04 — Department & Central Command Operational Queues, SLA Breach Tracking, and Assignment Workflows
- **Authority**: [`docs/DEVELOPMENT.md`](file:///c:/Manish/Civic%20Lens/docs/DEVELOPMENT.md#L48-L53)
- **Baseline Reference**:
  - **GitHub Repository**: `MSK-2007/Civic-lens` (`main` at commit `f0908c6`)
  - **Production Web URL**: `https://civiclenssd.vercel.app/`
  - **Remote Supabase**: `lkegsiijfkvykyyhqmwj` (`lkegsiijfkvykyyhqmwj.supabase.co`)
  - **Visual Design Standard**: Strict Swiss International Typographic Style (`#FFFFFF`, `#000000`, `#F2F2F2`, `#FF3000`, `Inter`, `0px` radius, `2px`/`4px` `#000000` borders, no gradients/shadows/glassmorphism)
- **Planning Status**: **IMPLEMENTED LOCALLY — PENDING REMOTE MIGRATION & E2E CAMPAIGN** (All code, tests, docs, and `20261209000400_phase04_operational_queues_sla.sql` implemented locally. Zero remote DB mutations, Git commits/pushes, or Vercel deployments performed.)

---

## 1. Phase Objective

Complete **Phase 04** as defined in [`docs/DEVELOPMENT.md`](file:///c:/Manish/Civic%20Lens/docs/DEVELOPMENT.md#L52): **Department & Central Command operational queues, SLA breach tracking, and assignment workflows**.

Phase 04 extends the Phase 03 complaint foundation into a multi-department operations and SLA command platform across Web and Expo Android—backed by PostgreSQL aggregations, atomic transactions, deterministic SLA rules, RLS-enforced RBAC, and the Swiss International Typographic Style UI—without activating Phase 05 AI features.

---

## 2. Roadmap Alignment, Scope & Testing Policy

### 2.1 Already Implemented (Reusable from Phases 01–03 & Swiss UI Redesign)

- **Database Schema & RPCs**: `profiles`, `departments` (`6` seeded departments), `user_departments` (`is_active`), `admin_audit_logs`, `user_security_events`, `complaints`, `complaint_assignments`, `complaint_attachments`, `complaint_status_history`, `notifications`, transactional RPCs (`create_complaint_with_history`, `assign_complaint_to_officer`, `transition_complaint_status`, `finalize_complaint_attachment`), and Storage RLS.
- **Role & Permission Foundation (`@civiclens/business-logic`)**: `ROLE_PERMISSIONS`, `canAccessCommandDashboard`, `canAccessDepartmentDashboard`, `ALLOWED_STATUS_TRANSITIONS`, `canRoleTransitionStatus`.
- **Existing API Endpoints (`apps/web/src/app/api/v1`)**:
  - `GET/POST /api/v1/complaints`, `GET /api/v1/complaints/[id]`, `PATCH /status`, `POST /assign`, `/attachments/*`, `/notifications/*`
  - `GET /api/v1/admin/audit-logs`, `/api/v1/admin/{users,officers,departments}`
- **Existing Web & Android Views**: `/dashboard`, `/dashboard/{roads,waste,water,electricity,environment,traffic}`, `/dashboard/complaints/[id]`, `/admin/{complaints,users,officers,departments}`, Android `(tabs)/complaints`, `complaints/[id]`, `notifications`.

### 2.2 Phase 04 Scope (Gaps to Build)

1. **Server-Aggregated Command & Department Telemetry**: Database RPC `get_command_operational_metrics` + `GET /api/v1/operations/metrics` replacing the browser-side 50-row sample in `DepartmentDashboardFoundation` and powering `/dashboard` and `/admin`.
2. **Authoritative SLA Engine, State Filtering & Escalation Workflow**: Shared PostgreSQL + TypeScript SLA state calculation (`on_track`, `at_risk`, `breached`, `resolved_within_sla`, `resolved_after_sla`), `slaStatus` query filtering on `/api/v1/complaints`, additive escalation columns on `public.complaints`, and transactional `escalate_complaint` RPC + `POST /api/v1/complaints/[id]/escalate`.
3. **Officer Workload Visibility & Atomic Batch Assignment**: `get_department_officer_workloads` RPC + `GET /api/v1/operations/workloads`, active/overdue workload counts on `assignableOfficers`, mandatory reassignment reason rules when replacing an existing assignee, and a **single-transaction** `batch_assign_complaints` RPC + `POST /api/v1/complaints/batch-assign`.
4. **Admin Audit Console & Scoped Operational Export**: Dedicated `/admin/audit-logs` UI over filtered `GET /api/v1/admin/audit-logs`, plus `GET /api/v1/operations/export` (strictly role/department-scoped, `<= 1000` rows, formula-sanitized, zero PII leakage).
5. **Android Officer Queue & SLA Triage Parity**: Officer SLA/priority/assignment/department filters on `(tabs)/complaints.tsx`, SLA summary on `(tabs)/index.tsx`, and SLA/workload/escalation controls on `complaints/[id].tsx`.

### 2.3 Explicit Exclusions (Deferred to Phase 05)

Strictly per `docs/DEVELOPMENT.md` §5, Phase 04 excludes `@google/genai` inference calls, `GEMINI_API_KEY` classification, `priority_assessments` AI runs, `pgvector` embeddings, `duplicate_candidates`, and `issue_relationships`.

### 2.4 Development & Testing Policy (Corrected)

- **Live E2E Decoupling**: Remote Phase 03 live E2E workflow execution is **not** a blocking prerequisite to starting Phase 04 code/migration development. Comprehensive live remote testing (test-account creation, remote workflow mutations, end-to-end Storage/Realtime browser & Android device verification) is deferred to the final integrated testing campaign after development phases are complete.
- **Preserved Phase 03 Findings & Honest Reporting**: Known Phase 03 remote uncertainties documented in [`docs/PHASE_03_DEPLOYED_SECURITY_VERIFICATION.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_03_DEPLOYED_SECURITY_VERIFICATION.md) and [`docs/PHASE_03_LIVE_E2E_VERIFICATION.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_03_LIVE_E2E_VERIFICATION.md) remain **unverified** until executed directly against `lkegsiijfkvykyyhqmwj` (e.g., via `docs/sql/PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql` and final E2E testing). Phase 04 will never claim Phase 03 production security has been verified.
- **Continuous Development Verification**: Throughout Phase 04 implementation, every change requires static security review, migration preflight review, `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test` (Vitest unit & mocked-security suites), `pnpm build`, and Android `config:check` + `expo export --platform android`.

---

## 3. Single Authoritative SLA Calculation Contract

A single mathematical SLA contract MUST be implemented identically in PostgreSQL (`public.compute_complaint_sla_state(...)`) and `@civiclens/business-logic` (`computeSlaState(...)`), consumed by API handlers, Web UI, and Android UI.

### 3.1 Inputs & Timezone Handling

- **Deadline Source**: `complaints.sla_due_at` (`timestamptz`, set deterministically by `prepare_complaint_before_insert()` as `created_at + make_interval(hours => department.sla_target_hours)`).
- **Timezone Normalization**: All arithmetic compares UTC epoch instants (`now()` / `timestamptz` comparisons in PostgreSQL; ISO-8601 `Date.parse()` UTC milliseconds vs `referenceNowMs = Date.now()` in TypeScript). Browser/mobile local timezones affect display formatting only, never SLA thresholds.
- **Null / Defensive Guards**:
  - If `sla_due_at` is unexpectedly `NULL`, fallback deadline is `created_at + slaTargetHours * 3600_000`; if `created_at` or `slaTargetHours` is unavailable, classify conservatively as `'on_track'` (`remainingMs = null`) without throwing.
  - On `'Resolved'` complaints where `resolved_at` is defensively `NULL`, use `updated_at` as the completion instant.

### 3.2 Five Authoritative SLA States

Let `totalWindow = sla_due_at - created_at`, `atRiskThreshold = LEAST(4 hours, totalWindow * 0.25)`, and `remaining = sla_due_at - checkTime`:

| SLA State             | Applicability          | Authoritative Rule                                                                                          |
| --------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| `resolved_within_sla` | `status = 'Resolved'`  | `COALESCE(resolved_at, updated_at) <= sla_due_at`                                                           |
| `resolved_after_sla`  | `status = 'Resolved'`  | `COALESCE(resolved_at, updated_at) > sla_due_at`                                                            |
| `breached`            | `status <> 'Resolved'` | `checkTime > sla_due_at` (`remaining < 0`)                                                                  |
| `at_risk`             | `status <> 'Resolved'` | `checkTime <= sla_due_at` **AND** `remaining <= LEAST(4 hours, totalWindow * 0.25)`                         |
| `on_track`            | `status <> 'Resolved'` | `status <> 'Resolved'`, `checkTime <= sla_due_at`, **AND** `remaining > LEAST(4 hours, totalWindow * 0.25)` |

> Notice why `LEAST(4 hours, totalWindow * 0.25)` behaves cleanly across all 6 departments:
>
> - `TRAF` (`8h` SLA) -> At-Risk final `2h`; `WATER` (`12h` SLA) -> At-Risk final `3h`.
> - `ELEC` (`18h`), `WASTE` (`24h`), `ROADS` (`48h`), `ENV` (`72h`) -> At-Risk final `4h`.

---

## 4. Architecture & Database Security Specification

### 4.1 Phase 04 Database Migration (`20261209000400_phase04_operational_queues_sla.sql`)

Purely additive and idempotent (`IF NOT EXISTS` / `CREATE OR REPLACE`):

1. **Additive Escalation Columns & Indexes (`public.complaints`)**:
   - `escalated_at timestamptz`
   - `escalation_level smallint NOT NULL DEFAULT 0 CHECK (escalation_level BETWEEN 0 AND 5)`
   - `escalation_reason text CHECK (escalation_reason IS NULL OR char_length(trim(escalation_reason)) <= 1000)`
   - Indexes:
     - `idx_complaints_open_sla_due ON public.complaints (department_id, sla_due_at ASC) WHERE status <> 'Resolved'`
     - `idx_complaints_escalation ON public.complaints (escalation_level DESC, sla_due_at ASC) WHERE escalation_level > 0`
2. **Notification Enum / Metadata Alignment**:
   - Keep `complaint_status_history` table constraints (`from_status`, `to_status`, `metadata jsonb`) cleanly unchanged; `complaint_status_history` permits `from_status = to_status` rows so `escalate_complaint()` can tag `metadata = { "event": "complaint_escalated", ... }`.
   - For escalation alerts in `public.notifications`, evaluate adding `'complaint_escalated'` safely OR storing `type = 'complaint_status_changed'` with `metadata.event = 'complaint_escalated'`. Note: Using `'complaint_status_changed'` + `metadata.event = 'complaint_escalated'` (or committing enum value before use) avoids PostgreSQL `55P04` unsafe-enum-use issues inside single-transaction SQL Editor pastes—documented further in `docs/PHASE_04_ARCHITECTURE_REVIEW.md`.
3. **Hardening `protect_complaint_fields_on_update()` Trigger (Critical Security Review)**:
   - Inspect and preserve EVERY Phase 03 guard in `protect_complaint_fields_on_update()`:
     - Preserves immutable identity/provenance columns (`id`, `reference_number`, `reporter_id`, `department_id`, `category`, `sla_due_at`, `created_at`).
     - Enforces `is_valid_complaint_status_transition(OLD.status, NEW.status)`.
     - Allows privileged workflow mutations ONLY when `current_user NOT IN ('anon', 'authenticated') AND (current_setting('app.complaint_rpc_active', true) = 'true' OR auth.uid() IS NULL)`.
     - Rejects direct authenticated mutations to `status`, `current_assignee_id`, and `resolved_at`.
   - **New Phase 04 Protection Additions**:
     - Reject direct authenticated mutations (`anon` or `authenticated`, **regardless of role including `administrator`**) to **`priority`**, **`escalated_at`**, **`escalation_level`**, and **`escalation_reason`** outside privileged workflow RPCs! (Previously Phase 03 only blocked `priority` for `citizen` and `department_officer`, leaving direct admin PostgREST `PATCH` on `priority` un-audited.)
     - Preserve `SET search_path = public`.

### 4.2 Atomic `batch_assign_complaints` RPC Specification

`public.batch_assign_complaints(p_complaint_ids uuid[], p_assignee_id uuid, p_notes text DEFAULT NULL) RETURNS SETOF public.complaint_assignments`

Executed as **one genuinely atomic PostgreSQL transaction** (`SECURITY DEFINER`, `SET search_path = public`, owned by `postgres`):

1. Require `auth.uid() IS NOT NULL` and active `v_actor` (`profiles.is_active = true`) with role IN `('department_officer', 'administrator')`.
2. Reject NULL/empty `p_complaint_ids`, `cardinality(p_complaint_ids) > 20`, or duplicate UUIDs (`cardinality(p_complaint_ids) <> count(DISTINCT)`).
3. Validate `v_assignee` exists, `is_active = true`, and role IN `('department_officer', 'administrator')`.
4. Acquire row locks on ALL target complaints in **deterministic ascending UUID order** (`SELECT * FROM public.complaints WHERE id = ANY(p_complaint_ids) ORDER BY id ASC FOR UPDATE`) to eliminate lock-inversion deadlocks. Verify locked row count equals `cardinality(p_complaint_ids)` (rejecting missing IDs before any mutation).
5. **Pre-mutation validation pass across every locked row** (any failure raises exception and rolls back the entire transaction cleanly):
   - Reject `'Resolved'` complaints.
   - Verify caller `v_actor` is `administrator` OR `is_active_department_officer(v_complaint.department_id)`.
   - Verify `p_assignee_id` is `administrator` OR holds active `user_departments` membership (`is_active = true`) in `v_complaint.department_id`.
   - Reject no-op self-same reassignment (`v_complaint.current_assignee_id = p_assignee_id`).
   - **Mandatory reassignment note rule**: If **any** locked complaint already has `current_assignee_id IS NOT NULL`, require `char_length(trim(COALESCE(p_notes, ''))) >= 5`.
6. Only after Step 5 passes cleanly across ALL targets:
   - `PERFORM set_config('app.complaint_rpc_active', 'true', true);`
   - Deactivate active rows in `complaint_assignments`, insert new active `complaint_assignments` rows, update `complaints.current_assignee_id` / `status` (`Reported` / `Under Review` / `Reopened` -> `Assigned`, clearing `resolved_at` when coming from `Reopened`), append single `complaint_status_history` rows only when `v_next_status IS DISTINCT FROM v_complaint.status`, insert deduplicated `notifications` (`p_assignee_id <> v_actor.id`, `reporter_id <> v_actor.id AND reporter_id <> p_assignee_id`), and insert `admin_audit_logs` (`action = 'complaint.batch_assigned'`) when executed by an administrator.
7. Update single-ticket `assign_complaint_to_officer` RPC identically to enforce the `>= 5` character note requirement whenever replacing a non-null `current_assignee_id` (while leaving initial assignment notes optional for backward compatibility).

### 4.3 `escalate_complaint`, `get_command_operational_metrics` & `get_department_officer_workloads`

- `public.escalate_complaint(p_complaint_id uuid, p_priority public.complaint_priority DEFAULT NULL, p_reason text)`:
  - `SECURITY DEFINER SET search_path = public`, requires `auth.uid()`, active officer in `v_complaint.department_id` or active admin, rejects `'Resolved'`, requires `char_length(trim(p_reason)) >= 10`, locks complaint `FOR UPDATE`.
  - Requires either `escalation_level < 5` (increments `escalation_level + 1`) or `p_priority IS DISTINCT FROM v_complaint.priority`.
  - Sets `app.complaint_rpc_active = 'true'`, updates `escalated_at = now()`, `escalation_level`, `escalation_reason`, optional `priority`.
  - Records operational history (`complaint_status_history` with `from_status = to_status = v_complaint.status` and `metadata = { "event": "complaint_escalated", "escalationLevel": ..., "previousPriority": ..., "newPriority": ..., "actorRole": ... }`) AND logs `admin_audit_logs` (`action = 'complaint.escalated'`, structured `metadata` even when invoked by an officer, scoped cleanly—never leaking secrets).
  - Emits de-duplicated escalation notifications (`SELECT DISTINCT` active department officers + active admins excluding `v_actor.id`).
- `public.get_command_operational_metrics(p_department_id uuid DEFAULT NULL)` & `public.get_department_officer_workloads(p_department_id uuid DEFAULT NULL)`:
  - `STABLE SECURITY DEFINER SET search_path = public`, check active caller role (`department_officer` or `administrator`), reject citizens (`Forbidden`), verify `p_department_id` authorization if supplied, and aggregate strictly over authorized departments without relying on `service_role` in API handlers to bypass caller authorization!
- **Function Grants**: `REVOKE ALL ON FUNCTION ... FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION ... TO authenticated;` on every Phase 04 function (`compute_complaint_sla_state`, `get_command_operational_metrics`, `get_department_officer_workloads`, `escalate_complaint`, `batch_assign_complaints`).

---

## 5. API Contracts & Feature Requirements

| Endpoint                           | Methods | Roles                                                 | Validation / Security Rules                                                                                                                                                                                                                       | Response                                                                                                                                                             |
| ---------------------------------- | ------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/api/v1/operations/metrics`       | `GET`   | `department_officer`, `administrator`                 | Optional `departmentId` (`uuidSchema`). Calls `get_command_operational_metrics` using **caller's Supabase client** (`auth.uid()`).                                                                                                                | Exact counts (`total`, `open`, `unassigned`, `onTrack`, `atRisk`, `breached`, `escalated`, `resolvedWithinSla`, `resolvedAfterSla`, status/priority/dept breakdown). |
| `/api/v1/operations/workloads`     | `GET`   | `department_officer`, `administrator`                 | Optional `departmentId`. Calls `get_department_officer_workloads` using caller client. Excludes phones/private metadata; returns `userId`, `fullName`, `departmentId`, `isPrimary`, `activeCount`, `overdueCount`, `resolved30dCount`.            | `OfficerWorkloadSummary[]`                                                                                                                                           |
| `/api/v1/complaints`               | `GET`   | All authenticated (scoped)                            | Adds `slaStatus` (`all \| on_track \| at_risk \| breached`) and `escalatedOnly` (`boolean`) filters to `complaintListQuerySchema` evaluated using the authoritative SQL `sla_due_at` contract. Citizens remain `403` for `scope=department\|all`. | `PaginatedResult<ComplaintListItem>`                                                                                                                                 |
| `/api/v1/complaints/[id]/escalate` | `POST`  | `department_officer` (assigned dept), `administrator` | `complaintEscalateInputSchema` (`priority?`, `reason` `10..1000` chars). Invokes `escalate_complaint` RPC atomically (`FOR UPDATE`).                                                                                                              | `{ complaint }` (`200`)                                                                                                                                              |
| `/api/v1/complaints/batch-assign`  | `POST`  | `department_officer` (assigned dept), `administrator` | `batchAssignInputSchema` (`complaintIds`: 1..20 unique UUIDs, `assigneeId`, `notes?`). Invokes single atomic `batch_assign_complaints` RPC.                                                                                                       | `{ assignments, count }` (`200`)                                                                                                                                     |
| `/api/v1/operations/export`        | `GET`   | `department_officer`, `administrator`                 | Reuses `complaintListQuerySchema` + `slaStatus`, bounded max `1000` rows via caller-scoped RLS query, excludes reporter email/phone (operational fields only), formula-injection escaped CSV (`Content-Type: text/csv; charset=utf-8`).           | Bounded CSV download (`X-Export-Row-Count`, `X-Export-Truncated`)                                                                                                    |
| `/api/v1/admin/audit-logs`         | `GET`   | `administrator` only                                  | Extend existing endpoint with optional `action` filter, `actorId` filter, bounded `pageSize <= 100`.                                                                                                                                              | `PaginatedResult<AdminAuditLog>`                                                                                                                                     |

---

## 6. Web & Android Implementation (Swiss International Typographic Style)

### Web Screens (`apps/web`)

- **`/dashboard` (`Central Command`)**: Asymmetric `8/4` Swiss layout with server-aggregated SLA Compliance & Breach Radar (`01 // SLA TELEMETRY`), `02 // DEPARTMENT MATRIX`, `03 // OFFICER WORKLOADS`, and filtered `ComplaintDirectoryView`.
- **`/dashboard/[dept]` (`DepartmentDashboardFoundation`)**: Upgraded to read `/api/v1/operations/metrics?departmentId=...` & `/api/v1/operations/workloads?departmentId=...` rather than top-50 sampling, preserving distinct per-department charters and adding officer load table.
- **`ComplaintDirectoryView` & `ComplaintDetailWorkbench`**:
  - Adds Swiss `SLA Status` filter (`All`, `On Track`, `At Risk`, `Breached`), `Escalated Only` toggle, multi-select checkboxes (`Checkbox`) for batch assignment (`<= 20`) with deterministic Swiss batch action bar, and **Export CSV** button.
  - Detail page renders explicit SLA badge + remaining/overdue window, **Escalate / Priority** form (`reason >= 10 chars`), officer capacity counters in assignee dropdown, mandatory note prompt on reassignment, and distinct formatting for escalation events in the vertical audit timeline spine.
- **`/admin/audit-logs`**: New Administrator Audit Console wired to `GET /api/v1/admin/audit-logs` + sidebar link inside `CommandShell`.

### Android Screens (`apps/android`)

- **`(tabs)/index.tsx`**: Role-aware KPI block (`Open Queue`, `Breached SLA`, `At Risk`) when signed in as `department_officer` or `administrator`, using `getOperationalMetrics()`.
- **`(tabs)/complaints.tsx`**: Adds horizontal Swiss filter chips (`minHeight: 44`, `borderRadius: 0`) for `SLA` (`ALL / AT RISK / BREACHED`), `PRIORITY`, `QUEUE` (`ALL / MINE / UNASSIGNED`), and department selector when authorized, displaying `AT RISK` / `BREACHED` / `ESCALATED L#` badges per row.
- **`complaints/[id].tsx`**: Displays SLA countdown/breach stamp, assignee workload summary (`active / overdue`) inside officer selection chips, mandatory note input when reassigning, and authorized Escalate / Priority panel.

All screens strictly keep `#FFFFFF`, `#000000`, `#F2F2F2`, `#FF3000`, `Inter`, `0px` corners, `2px`/`4px` black borders, and zero gradients/drop-shadows.

---

## 7. Dependencies, Sequence & Work Breakdown

1. **Step 4.1 — Database Migration & Shared Logic (~2–3h)**:
   - Author `supabase/migrations/20261209000400_phase04_operational_queues_sla.sql` and review via strict preflight audit against Phase 01–03 schema.
   - Implement unified `computeSlaState()` in `@civiclens/business-logic`, schemas in `@civiclens/validation`, types in `@civiclens/types`, `database.types.ts` in `@civiclens/shared`, and methods in `@civiclens/api-client`.
2. **Step 4.2 — Backend Operations APIs (~3h)**:
   - Update `listComplaintsScoped`, add `/api/v1/operations/{metrics,workloads,export}`, `/api/v1/complaints/[id]/escalate`, `/api/v1/complaints/batch-assign`, and audit-log filters.
3. **Step 4.3 — Web Operational & Admin UI (~3–4h)**:
   - Update `PortalShells.tsx`, `/dashboard`, `ComplaintDirectoryView`, `ComplaintDetailWorkbench`, and create `/admin/audit-logs/page.tsx`.
4. **Step 4.4 — Android Triage & Workload UI (~2–3h)**:
   - Upgrade `(tabs)/index.tsx`, `(tabs)/complaints.tsx`, and `complaints/[id].tsx`.
5. **Step 4.5 — Development Validation Gate (~2–3h)**:
   - Add unit/mocked-integration & security tests (`tests/phase04-sla-and-operations.test.ts` covering SLA math across timezones/nulls, batch atomicity/validation, escalation auth, CSV formula sanitization, PII exclusion, and trigger guards).
   - Run `pnpm format:check`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm --filter @civiclens/android config:check`, and `expo export --platform android`.
   - Defer live remote workflow E2E, remote Phase 03 SQL Editor verification resolution, and physical browser/Android device verification cleanly to the final integrated testing campaign without misreporting them as verified.

---

## 8. Acceptance Criteria & Definition of Completion

- Authoritative 5-state SLA rules (`on_track`, `at_risk`, `breached`, `resolved_within_sla`, `resolved_after_sla`) match identically across PostgreSQL and TypeScript across all unit/timezone boundary tests.
- `batch_assign_complaints` operates in one PostgreSQL transaction (`ORDER BY id ASC FOR UPDATE`, `<= 20` unique IDs, all-or-nothing rollback, mandatory reassignment note).
- `protect_complaint_fields_on_update()` preserves all Phase 03 protections and rejects direct PostgREST mutations to `priority`, `escalated_at`, `escalation_level`, and `escalation_reason` for all interactive roles.
- Workload & CSV endpoints leak zero sensitive user contact/auth data and enforce department/role RLS via caller tokens (never bypassing with `service_role`).
- Zero regressions across Phase 01–03 functionality, Swiss International UI, Prettier/TypeScript/ESLint/Vitest/Next build/Expo export, GitHub `main`, and Vercel Production (`https://civiclenssd.vercel.app/`).
