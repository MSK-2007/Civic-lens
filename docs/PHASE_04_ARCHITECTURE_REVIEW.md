# CivicLens — Phase 04 Architecture Review & Risk Register

- **Project Root**: `C:\Manish\Civic Lens`
- **Reference Plan**: [`docs/PHASE_04_IMPLEMENTATION_PLAN.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_04_IMPLEMENTATION_PLAN.md)
- **Status**: Architecture & Security Review (Phase 04 Implemented Locally — Pending Remote Migration & E2E Campaign)

---

## 1. Key Architecture & Security Decisions

### 1.1 Testing Campaign Strategy & Honest Remote Baseline

- **Decision**: Complete Phase 04 (and subsequent planned development phases) using continuous local validation (`format:check`, `typecheck`, `lint`, unit/mocked security tests, Next.js & Expo builds, and static SQL/migration preflight audits) prior to executing a unified live end-to-end verification campaign against `lkegsiijfkvykyyhqmwj`.
- **Rationale**: Keeps the live remote Supabase database (`1` active operator administrator, `0` citizen/officer rows) clean from partial mid-development test records while preserving existing GitHub (`MSK-2007/Civic-lens` `main` at `f0908c6`) and Vercel Production (`https://civiclenssd.vercel.app/`) state.
- **Boundary**: Phase 03 remote SQL Editor inspection (`docs/sql/PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql`) and live authenticated E2E testing remain **unverified**; no documentation may claim Phase 03 or Phase 04 production behavior is live-verified until the final testing campaign executes against remote Supabase.

### 1.2 Trigger & Field-Protection Hardening (`protect_complaint_fields_on_update()`)

- **Finding from Phase 03 SQL Review**: In `20261208000300_phase03_core_complaints.sql` (lines 247–331), `protect_complaint_fields_on_update()` rejected direct PostgREST `PATCH` updates to `status`, `current_assignee_id`, `resolved_at`, and blocked `priority` updates for `citizen` and `department_officer`, **but allowed an `administrator` JWT to `PATCH` `priority` directly via PostgREST without going through an audited RPC**.
- **Phase 04 Decision**: Harden `protect_complaint_fields_on_update()` so **every interactive role (`anon`, `authenticated`, including `administrator`)** is blocked from directly mutating `status`, `current_assignee_id`, `resolved_at`, `priority`, `escalated_at`, `escalation_level`, and `escalation_reason`. All workflow, assignment, priority, and escalation mutations must enter via `SECURITY DEFINER` RPCs that set `app.complaint_rpc_active = 'true'` under a non-`authenticated` owner role (`current_user NOT IN ('anon', 'authenticated')`).

### 1.3 Atomic Multi-Ticket Batch Assignment (`batch_assign_complaints`)

- **Decision**: Implement `batch_assign_complaints` as a single PostgreSQL `SECURITY DEFINER` RPC (`SET search_path = public`) rather than issuing N sequential `/assign` API requests.
- **Concurrency & Rollback Semantics**:
  - Locks all target `complaints` rows in **ascending UUID order** (`ORDER BY id ASC FOR UPDATE`) to eliminate AB/BA lock-inversion deadlocks.
  - Rejects duplicate IDs, >20 IDs, invalid/resolved complaints, cross-department targets, inactive assignees, no-op reassignments (`current_assignee_id = p_assignee_id`), or missing `>= 5`-char notes when any target complaint already has an active assignee—**strictly before executing any `UPDATE` or `INSERT`**.
  - Any single failure rolls back the entire transaction atomically, preventing partial queue splits.

### 1.4 Single Authoritative SLA State Contract

- **Decision**: Centralize SLA classification in both PostgreSQL (`compute_complaint_sla_state(...)`) and `@civiclens/business-logic` (`computeSlaState(...)`) using UTC `sla_due_at` as the sole authoritative deadline and `LEAST(4 hours, (sla_due_at - created_at) * 0.25)` as the At-Risk threshold.
- **Impact**: Web `/dashboard`, `/dashboard/[dept]`, Android queues, PostgreSQL aggregations, and CSV exports always return identical `on_track`, `at_risk`, `breached`, `resolved_within_sla`, and `resolved_after_sla` classifications across all timezones (`8h`–`72h` department SLAs).

### 1.5 Escalation Auditability (`complaint_status_history` & Notifications)

- **Table Check (`complaint_status_history`)**: Inspected lines 165–174 of `20261208000300_phase03_core_complaints.sql` — `complaint_status_history` has no constraint prohibiting `from_status = to_status`. Therefore, `escalate_complaint` can append an immutable event row with `from_status = v_complaint.status`, `to_status = v_complaint.status`, and structured `metadata = { "event": "complaint_escalated", "previousPriority", "newPriority", "previousEscalationLevel", "newEscalationLevel", "actorRole" }`, paired with an `admin_audit_logs` entry (`action = 'complaint.escalated'`).
- **Priority Override Metadata**: Both `admin_audit_logs` and `complaint_status_history.metadata` must record `previousPriority` and `newPriority` whenever `priority` changes during escalation.
- **Duplicate Notification Prevention & Enum Safety**:
  - `escalate_complaint` uses `SELECT DISTINCT` across active department officers and administrators while excluding `v_actor.id`, guaranteeing at most `1` notification per user per escalation.
  - Because `notification_type` is an enum (`'complaint_submitted' | 'complaint_assigned' | 'complaint_status_changed' | 'complaint_reopened'`), adding `'complaint_escalated'` in a single-transaction migration requires ensuring no table default/index/constraint evaluates the new value in the same transaction (`55P04`), OR emitting with `'complaint_status_changed'` and `metadata.event = 'complaint_escalated'`. Phase 04 migration preflight must verify enum safety cleanly before remote push.

### 1.6 Caller-Authorized Data Access & Privacy Boundaries

- **No `service_role` Authorization Bypass**: All `/api/v1/operations/{metrics,workloads,export}`, `/escalate`, and `/batch-assign` routes must call PostgreSQL using the **caller's authenticated Supabase client** (`auth.uid()` evaluated inside RLS and `SECURITY DEFINER` permission guards). `service_role` must only be used inside `/api/v1/admin/*` routes after `assertPermission(authContext, ...)` where cross-profile directory lookups explicitly require it (`admin:users_read` / `admin:audit_read`).
- **CSV Export & Workload PII Hygiene**:
  - `GET /api/v1/operations/workloads` omits officer personal phones/internal auth data (returns `userId`, `fullName`, `departmentId`, `isPrimary`, `activeCount`, `overdueCount`, `resolved30dCount`).
  - `GET /api/v1/operations/export` is capped at `<= 1000` rows using deterministic ordering, omits reporter email/phone, and prefixes cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` to neutralize CSV spreadsheet formula injection.

---

## 2. Unresolved Risks & Open Items Before Execution

| #   | Unresolved Risk                                                                                                       | Current Status                                            | Required Mitigation                                                                                                                                                                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Remote Phase 03 Deployed SQL Unverified** (`pg_proc` bodies, `pg_policies`, `pg_trigger` on `lkegsiijfkvykyyhqmwj`) | Unverified (`PHASE_03_DEPLOYED_SECURITY_VERIFICATION.md`) | Execute `docs/sql/PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql` in Supabase SQL Editor prior to applying any Phase 04 SQL remotely; include any missing Phase 03 fix in a reviewed patch before production launch.                       |
| 2   | **Migration Sequencing Without `supabase_migrations.schema_migrations`**                                              | Remote instance lacks CLI migration ledger (`42P01`)      | Author `20261209000400_phase04_operational_queues_sla.sql` idempotently (`IF NOT EXISTS`, `CREATE OR REPLACE`) and run static preflight audit before manual/CLI deployment.                                                            |
| 3   | **Single-Transaction PostgreSQL Enum `55P04` Error**                                                                  | Design consideration                                      | If adding `'complaint_escalated'` to `notification_type`, keep usage strictly inside `CREATE OR REPLACE FUNCTION` / dynamic execution or test cleanly on a separate transaction before referencing as an enum literal in defaults/DML. |
| 4   | **Android & Physical Device Coverage**                                                                                | `adb` not installed (`ADB_NOT_INSTALLED`)                 | Validate TypeScript, Expo config, and Metro/Hermes export (`expo export --platform android`) continuously; schedule hardware/emulator UI pass during the final live verification campaign.                                             |
