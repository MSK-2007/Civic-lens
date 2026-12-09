# CivicLens — Phase 04 Independent Security & Logic Audit

- **Project Root**: `C:\Manish\Civic Lens`
- **Audit Scope**: Phase 04 local SQL migration, shared TypeScript SLA/validation logic, Next.js API routes, Web Swiss UI, Expo Android UI, and automated tests
- **Mode**: **AUDIT ONLY — NO CODE CHANGES**
- **Remote Baseline (`lkegsiijfkvykyyhqmwj`)**: Phase 04 migration is **not deployed** and live remote RLS/E2E execution has **not** run; live database behavior remains unverified until the final testing campaign.

---

## 1. Executive Verdict

**INITIAL AUDIT VERDICT: PASS WITH CONDITIONS (REMEDIATED LOCALLY)**

All confirmed Phase 04 code, SQL, SLA-parity, UI-eligibility, and test-coverage findings identified in this audit (`H-01`, `H-02`, `M-01`, `M-02`, `M-03`, `L-01`, `L-02`) have subsequently been remediated locally and verified by expanded automated tests; see [`docs/PHASE_04_REMEDIATION_REPORT.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_04_REMEDIATION_REPORT.md). Remote Supabase SQL execution (`lkegsiijfkvykyyhqmwj`) and physical Android device testing remain deferred to the final integrated verification campaign.

---

## 2. Critical Security Vulnerabilities

**No critical vulnerabilities found.**

| Domain                              | Classification                         | Verification Summary & References                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Trigger Bypass / Role Privilege** | No issue found                         | [`20261209000400_phase04_operational_queues_sla.sql#L118-L203`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L118-L203): `protect_complaint_fields_on_update()` uses `SECURITY INVOKER` + `SET search_path = public`, requires `current_user NOT IN ('anon', 'authenticated')` alongside `app.complaint_rpc_active = 'true'`, and rejects direct PostgREST mutations on `status`, `current_assignee_id`, `resolved_at`, `priority`, `escalated_at`, `escalation_level`, and `escalation_reason` for **all interactive roles including `administrator`**.                                                                                                                                                                               |
| **Privilege Grants & Search Path**  | No issue found                         | [`20261209000400_phase04_operational_queues_sla.sql#L1161-L1183`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L1161-L1183): All six Phase 04 functions explicitly set `SET search_path = public`, revoke `PUBLIC` and `anon` execute grants, and grant `EXECUTE` only to `authenticated`.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| **Enum `55P04` Migration Risk**     | Potential issue requiring verification | [`20261209000400_phase04_operational_queues_sla.sql#L11`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L11) & [`#L842`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L842): Top-level `ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'complaint_escalated'` precedes PL/pgSQL `CREATE OR REPLACE FUNCTION` blocks cleanly without same-transaction DML/indexes referencing `'complaint_escalated'`, preventing `55P04` during DDL migration. However, executing `escalate_complaint()` inside the same manual transaction block as `ALTER TYPE` during a SQL test script would trigger `55P04`; must be tested in a separate transaction after migration commit. |
| **Atomic Batch Assignment Locks**   | No issue found                         | [`20261209000400_phase04_operational_queues_sla.sql#L466-L550`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L466-L550): Rejects `> 20` or duplicate UUIDs, acquires locks via `ORDER BY id ASC FOR UPDATE` prior to validating all targets (missing, `'Resolved'`, cross-dept caller, non-member assignee, no-op self-reassignment, `< 5`-char reassignment note), and rolls back all changes cleanly if any row fails.                                                                                                                                                                                                                                                                                                               |
| **New Phase 04 Operational Routes** | No issue found                         | Zero `createAdminSupabaseClient()` (`service_role`) usage across [`metrics/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/operations/metrics/route.ts), [`workloads/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/operations/workloads/route.ts), [`export/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/operations/export/route.ts), [`escalate/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/complaints/[id]/escalate/route.ts), and [`batch-assign/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/complaints/batch-assign/route.ts).                                                                                                                                                      |

---

## 3. High-Priority Correctness Issues

### H-01 (`Confirmed issue`): Incomplete / Truncated Filtering for `resolved_within_sla` & `resolved_after_sla` in Listing & CSV Export

- **References**:
  - [`apps/web/src/lib/complaints-server.ts#L394-L398`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts#L394-L398) and [`#L471-L480`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts#L471-L480)
  - [`apps/web/src/app/api/v1/operations/export/route.ts#L136`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/operations/export/route.ts#L136) and [`#L179-L186`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/operations/export/route.ts#L179-L186)
- **Details**:
  - In `listComplaintsScoped()`, when `slaStatus` is `'resolved_within_sla'` or `'resolved_after_sla'`, the database query fetches only `.range(0, 499)` (`status = 'Resolved'`) and filters in Node memory via `computeSlaState()`. Once the queue has `> 500` resolved complaints, matching rows past index `499` are silently dropped and pagination totals (`total`, `totalPages`) become incorrect.
  - In `/api/v1/operations/export`, `.range(0, rowLimit)` runs **before** post-filtering `'resolved_within_sla'` / `'resolved_after_sla'`, so requesting `limit=1000` can return fewer than `1,000` matching rows even when more exist in PostgreSQL, and falsely emit `X-Export-Truncated: false`.
- **Impact**: Truncated operational reports and inaccurate SLA resolution pagination at scale.

### H-02 (`Confirmed issue`): Hardcoded Department UUID Cutoffs in `applyScopedComplaintFilters()` Instead of PostgreSQL `compute_complaint_sla_state()`

- **References**:
  - [`apps/web/src/lib/complaints-server.ts#L43-L44`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts#L43-L44) and [`#L272-L304`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts#L272-L304)
- **Details**:
  - For `slaStatus = 'at_risk' | 'on_track'`, `applyScopedComplaintFilters()` hardcodes `TRAFFIC_DEPT_ID` (`2h`), `WATER_DEPT_ID` (`3h`), and a default `4h` cutoff directly in a PostgREST `.or(...)` clause rather than evaluating `public.compute_complaint_sla_state(...)` in PostgreSQL.
  - If an administrator modifies any department's `sla_target_hours` below `16h` (or customizes a complaint window), PostgreSQL `compute_complaint_sla_state()` and `get_command_operational_metrics` (`SQL L927`) will reflect the new `0.25 * window` threshold while `GET /api/v1/complaints?slaStatus=at_risk` and `/api/v1/operations/export?slaStatus=at_risk` will misclassify rows under stale hardcoded cutoffs.
- **Impact**: Metrics card counts (`atRisk` / `onTrack`) would diverge from filtered list/CSV results if department `sla_target_hours` are changed.

---

## 4. Medium & Low-Priority Issues

### M-01 (`Confirmed issue`): Minor Edge-Case Divergence Between `computeSlaState()` and `compute_complaint_sla_state()`

- **References**:
  - [`packages/business-logic/src/sla.ts#L35-L38`](file:///c:/Manish/Civic%20Lens/packages/business-logic/src/sla.ts#L35-L38) & [`#L52`](file:///c:/Manish/Civic%20Lens/packages/business-logic/src/sla.ts#L52) vs. [`supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L72`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L72) & [`#L97-L103`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L97-L103)
- **Details**:
  1. `getAtRiskThresholdMs()` clamps `totalWindowMs` to `Math.max(ONE_HOUR_MS, totalWindowMs)`, whereas PostgreSQL `compute_complaint_sla_state()` computes `LEAST(interval '4 hours', (v_deadline - p_created_at) * 0.25)` directly when `v_deadline > p_created_at`. For windows `< 1h` (unlikely in 8h–72h seed departments, possible in custom test rows), TS uses `15m` while SQL uses `0.25 * window`.
  2. Passing `slaTargetHours = 0` triggers `Number(0) || 48` (`48h`) in TypeScript (`sla.ts#L52`), whereas SQL `GREATEST(1, COALESCE(0, 48))` evaluates to `1h`.

### M-02 (`Confirmed issue`): Cross-Department Officer Selection Allowed in Admin Batch UI Before Submit

- **References**:
  - [`apps/web/src/components/ComplaintWorkflowViews.tsx#L584-L593`](file:///c:/Manish/Civic%20Lens/apps/web/src/components/ComplaintWorkflowViews.tsx#L584-L593) & [`#L937-L947`](file:///c:/Manish/Civic%20Lens/apps/web/src/components/ComplaintWorkflowViews.tsx#L937-L947)
- **Details**:
  - In Central Command (`mode="admin"`, no department filter selected), `getOfficerWorkloads()` loads officers across all 6 departments. An operator can select a complaint in `ROADS` and attempt batch assignment to an officer only assigned to `WATER`; SQL `batch_assign_complaints()` correctly rejects and rolls back the transaction (`403`), but the UI does not filter `Target Officer` choices to officers authorized for all `selectedItems` (nor distinguish department officers from cross-department administrators).

### M-03 (`Confirmed issue`): Phase 03 Lookup Helpers in `complaints-server.ts` Still Retain `service_role` Directory Reads

- **References**:
  - [`apps/web/src/lib/complaints-server.ts#L169-L194`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts#L169-L194) & [`#L411-L423`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts#L411-L423)
- **Details**:
  - While `listComplaintsScoped()` and `buildComplaintDetailAuthorized()` query `complaints` via the caller's `supabase` client, `fetchProfileSummaryMap()` and attachment counting (`L420`) still read via `createAdminSupabaseClient()`. This follows the Phase 03 design (`profiles` RLS limits non-admins to reading only their own profile), so caller complaint authorization is preserved, but it remains a service-role surface inside ordinary `/api/v1/complaints` read paths.

### L-01 (`Confirmed issue`): Web vs. Android Client Validation & Capability Parity Differences

- **References**:
  - [`apps/android/app/complaints/[id].tsx#L290-L315`](file:///c:/Manish/Civic%20Lens/apps/android/app/complaints/[id].tsx#L290-L315) vs. [`apps/web/src/components/ComplaintWorkflowViews.tsx#L1594-L1612`](file:///c:/Manish/Civic%20Lens/apps/web/src/components/ComplaintWorkflowViews.tsx#L1594-L1612)
- **Details**:
  - Android `Reassign Officer` button does not prevent submit client-side when `assignNotes.trim().length < 5` (server RPC still enforces `>= 5` chars and returns validation error).
  - Neither Web (`ComplaintWorkflowViews.tsx#L1619`) nor Android (`[id].tsx#L352`) pre-empts submitting `Escalate Complaint` when `escalationLevel === 5` and no priority change is selected (server RPC cleanly rejects).
  - Reassignments where complaint `status` does not change (`Assigned -> Assigned`) record rows in `complaint_assignments` (and `admin_audit_logs` only when actor is `administrator`), not in `complaint_status_history`.

### L-02 (`Confirmed issue`): Residual `app.complaint_rpc_active` GUC Lifetime Inside Transaction & Minor Test Fixture Nit

- **References**:
  - [`20261209000400_phase04_operational_queues_sla.sql#L325`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L325), [`#L550`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L550), [`#L769`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L769)
  - [`tests/phase04-sla-and-operations.test.ts#L628`](file:///c:/Manish/Civic%20Lens/tests/phase04-sla-and-operations.test.ts#L628)
- **Details**:
  - `set_config('app.complaint_rpc_active', 'true', true)` is transaction-local (`is_local = true`), which is safe for single-statement RPCs, though resetting it to `'false'` immediately after the `UPDATE` statement is stronger defense-in-depth if future `AFTER UPDATE` triggers are added.
  - Line `628` of `tests/phase04-sla-and-operations.test.ts` spreads `...mocks.state.exportRows` (an array) into each generated row object during the `1005`-row export test.

---

## 5. Test Coverage Gaps (`tests/phase04-sla-and-operations.test.ts`)

1. **No live PostgreSQL execution**: All SQL checks ([`tests/phase04-sla-and-operations.test.ts#L301-L358`](file:///c:/Manish/Civic%20Lens/tests/phase04-sla-and-operations.test.ts#L301-L358)) use substring/regex inspection rather than running against PostgreSQL (therefore `FOR UPDATE` concurrency, direct PostgREST trigger rejection for `admin`/`officer`/`citizen`, transaction rollback across partial batch writes, and `55P04` migration execution are not proven dynamically).
2. **Untested `GET /api/v1/complaints` SLA filters**: No test executes `listComplaintsScoped` / `GET /api/v1/complaints` with `slaStatus=at_risk`, `slaStatus=on_track`, `slaStatus=resolved_within_sla`, `escalatedOnly=true`, or combined `slaStatus` + `search`.
3. **Untested `GET /api/v1/admin/audit-logs` filters & RBAC**: No Phase 04 test covers `action` or `actorId` filters or non-admin `403` rejection on `/api/v1/admin/audit-logs`.
4. **Incomplete `POST /api/v1/complaints/batch-assign` role-rejection matrix**: Missing handler tests asserting `403` when `citizen`, suspended `department_officer`, or cross-department officer calls `/api/v1/complaints/batch-assign` (currently only `administrator` duplicate/rollback validation is tested at the route layer).

---

## 6. Required Remediation Before Phase 05

1. Replace the hardcoded `TRAFFIC_DEPT_ID` / `WATER_DEPT_ID` cutoffs and Node post-filtering for `slaStatus` in [`complaints-server.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts) and [`export/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/operations/export/route.ts) with an authoritative caller-scoped PostgreSQL query/RPC calling `public.compute_complaint_sla_state(...)` so `on_track`, `at_risk`, `breached`, `resolved_within_sla`, and `resolved_after_sla` paginate cleanly past 500/1,000 rows and adapt dynamically if `sla_target_hours` changes.
2. Align `computeSlaState()` in [`packages/business-logic/src/sla.ts`](file:///c:/Manish/Civic%20Lens/packages/business-logic/src/sla.ts) (`targetHours` handling when `0` and `< 1h` threshold parity) identically with `compute_complaint_sla_state()`.
3. Add the missing route-handler tests for `/api/v1/complaints` SLA query filters, `/api/v1/complaints/batch-assign` (`403` citizen / suspended / cross-department officer), and `/api/v1/admin/audit-logs` (`action` / `actorId` filters + `403`), and clean up the array spread on line `628` of [`phase04-sla-and-operations.test.ts`](file:///c:/Manish/Civic%20Lens/tests/phase04-sla-and-operations.test.ts#L628).

---

## 7. Risks Verify-Only During Final Live Testing Campaign (`lkegsiijfkvykyyhqmwj`)

- Actual remote parity of deployed Phase 03 functions/policies (`docs/sql/PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql`).
- Real PostgreSQL `55P04`-clean execution of [`20261209000400_phase04_operational_queues_sla.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql) followed by separate-transaction `escalate_complaint()` smoke execution.
- Live PostgREST trigger enforcement (`PATCH` rejected for `citizen`, `department_officer`, and `administrator` JWTs on `priority` / escalation fields).
- Real concurrent AB/BA lock-order safety (`ORDER BY id ASC FOR UPDATE`) and mid-transaction rollback verification on `batch_assign_complaints()`.
- Physical Android device / emulator UI verification (`ADB_NOT_INSTALLED`).
