# CivicLens — Phase 04 Audit Remediation Report

- **Project Root**: `C:\Manish\Civic Lens`
- **Reference Audit**: [`docs/PHASE_04_INDEPENDENT_AUDIT.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_04_INDEPENDENT_AUDIT.md)
- **Scope**: Local SQL migration, shared SLA/eligibility business logic, backend API/server handlers, Web UI, Android UI, tests, and documentation (zero remote database mutations, Git commits/pushes, or Vercel deployments performed).

---

## 1. Finding-by-Finding Remediation Matrix

### H-01 & H-02 — Authoritative PostgreSQL SLA Filtering & Export Bounds

- **Original Issues**:
  - `H-01`: `listComplaintsScoped` sliced `'resolved_within_sla'` / `'resolved_after_sla'` to `.range(0, 499)` in Node, silently truncating resolved queues `> 500` rows; `GET /api/v1/operations/export` fetched `.range(0, rowLimit)` before filtering resolved SLA states in JS, potentially returning fewer than `1,000` matching rows with `X-Export-Truncated: false`.
  - `H-02`: `applyScopedComplaintFilters` hardcoded `TRAFFIC_DEPT_ID` (`2h`) / `WATER_DEPT_ID` (`3h`) / default `4h` cutoffs in PostgREST `.or(...)` rather than calling `public.compute_complaint_sla_state(...)`.
- **Files Changed**:
  - [`supabase/migrations/20261209000400_phase04_operational_queues_sla.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql) (added `public.list_complaints_with_sla_filter(...)`, `REVOKE ALL FROM PUBLIC, anon`, `GRANT EXECUTE TO authenticated`)
  - [`packages/shared/src/supabase/database.types.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/supabase/database.types.ts)
  - [`apps/web/src/lib/complaints-server.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts)
  - [`apps/web/src/app/api/v1/operations/export/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/operations/export/route.ts)
- **Remediation**:
  - Added caller-authorized `STABLE SECURITY DEFINER` RPC `public.list_complaints_with_sla_filter(...)` (`SET search_path = public`), enforcing active-profile, citizen `reporter_id`, and `is_active_department_officer` checks directly inside PostgreSQL while filtering all five `compute_complaint_sla_state(...)` states, search, escalations, deterministic sorting (`id ASC` tiebreak), window `total_count`, and bounded `LIMIT`/`OFFSET` inside SQL.
  - Deleted `TRAFFIC_DEPT_ID`, `WATER_DEPT_ID`, PostgREST `.or()` SLA cutoff approximations, and the 500-row JS post-filter; updated both `listComplaintsScoped` and `/api/v1/operations/export` to query `list_complaints_with_sla_filter` with caller Supabase credentials when `slaStatus !== 'all'` (and `rowLimit + 1` on CSV export for exact truncation detection).
- **Regression Tests Added & Result**:
  - [`tests/phase04-sla-and-operations.test.ts`](file:///c:/Manish/Civic%20Lens/tests/phase04-sla-and-operations.test.ts): Verified page `42` across `650` resolved complaints (`total = 650`, `totalPages = 44`), combined `slaStatus + search + escalatedOnly`, and `1,000`-row export cap with `X-Export-Truncated: true` on `1,001` SLA-filtered RPC rows (`PASS` — mocked Supabase RPC client).
- **Remaining Limitation**: Live PostgreSQL execution of `list_complaints_with_sla_filter` against remote `lkegsiijfkvykyyhqmwj` is deferred until approved migration push.

---

### M-01 — TypeScript vs. PostgreSQL SLA Parity

- **Original Issue**: `computeSlaState()` clamped `getAtRiskThresholdMs()` to `>= 1h` (differing from SQL for `< 1h` windows) and coerced `slaTargetHours = 0` to `48h` via `|| 48` (differing from SQL `GREATEST(1, COALESCE(0, 48)) = 1h`).
- **Files Changed**:
  - [`packages/business-logic/src/sla.ts`](file:///c:/Manish/Civic%20Lens/packages/business-logic/src/sla.ts) (`normalizeSlaTargetHours` and un-clamped `Math.min(FOUR_HOURS_MS, totalWindowMs * 0.25)`)
- **Remediation**: Extracted `normalizeSlaTargetHours()` (`null`/`undefined`/`NaN` -> `48`, finite numbers -> `Math.max(1, Math.trunc(v))`) and aligned `getAtRiskThresholdMs()` directly with PostgreSQL `LEAST(interval '4 hours', total_window * 0.25)`.
- **Regression Tests Added & Result**: Tested dynamic `10h` SLA threshold (`2.5h`), sub-hour `30m` window (`7.5m`), exact deadline / At-Risk boundaries, `0` / `-5` / `NaN` / `null` `slaTargetHours`, and `+05:30` IST offsets (`PASS`).
- **Remaining Limitation**: Cross-runtime SQL vs. Node parity test awaits remote migration deployment.

---

### M-02 — Batch Assignment UI Officer Eligibility Filtering

- **Original Issue**: Central Command (`mode="admin"`) showed all department officers in `Target Officer` dropdown even when selected complaints lacked shared active membership across departments.
- **Files Changed**:
  - [`packages/business-logic/src/sla.ts`](file:///c:/Manish/Civic%20Lens/packages/business-logic/src/sla.ts) (`filterEligibleBatchOfficers`)
  - [`apps/web/src/components/ComplaintWorkflowViews.tsx`](file:///c:/Manish/Civic%20Lens/apps/web/src/components/ComplaintWorkflowViews.tsx)
- **Remediation**: Added `filterEligibleBatchOfficers()` requiring candidate officers to hold active membership across **every** department represented in `selectedIds`, automatically re-binding or disabling batch submit and rendering an inline warning when multi-department selections have no shared eligible officer (with PostgreSQL `batch_assign_complaints` kept authoritative).
- **Regression Tests Added & Result**: Tested single-dept vs. multi-dept `[ROADS, WATER]` officer filtering via `filterEligibleBatchOfficers()` (`PASS`), plus citizen, suspended, and cross-department batch route `403` tests (`PASS`).
- **Remaining Limitation**: Browser DOM click-through deferred to E2E testing pass.

---

### M-03 — `service_role` Usage Review (`complaints-server.ts`)

- **Original Issue**: `listComplaintsScoped()` and `buildComplaintDetailAuthorized()` called `createAdminSupabaseClient()` inside `fetchProfileSummaryMap()` (`SELECT id, full_name, email, phone, role`) and list attachment counts.
- **Files Changed**:
  - [`apps/web/src/lib/complaints-server.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/complaints-server.ts)
- **Remediation**:
  - `listComplaintsScoped()` (`slaStatus !== 'all'` and `/api/v1/operations/*`) now performs zero `createAdminSupabaseClient()` calls by resolving minimized names/counts inside PostgreSQL (`list_complaints_with_sla_filter`).
  - `fetchProfileSummaryMap(userIds, includeContactFields = false)` now defaults to `SELECT id, full_name, role` during `slaStatus === 'all'` listing (never selecting `email` or `phone`), reserving `email`/`phone` selection strictly for single-complaint detail views _after_ caller RLS `requireAuthorizedComplaintRow()` confirms ownership/department/admin authorization—preserving strict `public.profiles` RLS (`profiles_select_own_or_admin`).
- **Regression Tests Added & Result**: Asserted `mockAdminSupabase.from('profiles').select` receives strictly `'id, full_name, role'` during `GET /api/v1/complaints` (`PASS`).
- **Remaining Limitation**: `profiles` RLS (`profiles_select_own_or_admin`) intentionally restricts direct user queries on `public.profiles`, so minimal display-name resolution inside Phase 03's legacy list path remains bounded after RLS authorization.

---

### L-01 & L-02 — Reassignment Auditability, Web/Android Validation Parity, GUC Reset & Test Fixture

- **Original Issues**:
  - `L-01`: Android `Reassign Officer` did not disable submit on `< 5`-char note; neither Web nor Android blocked escalation submit at level `5` with unchanged priority; same-status reassignments skipped `complaint_status_history`.
  - `L-02`: `app.complaint_rpc_active` stayed `'true'` for the remainder of the RPC transaction; line `628` of the Phase 04 test spread an array into export fixture objects.
- **Files Changed**:
  - [`supabase/migrations/20261209000400_phase04_operational_queues_sla.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql) (reassignment `'complaint_reassigned'` history + immediate `set_config('app.complaint_rpc_active', 'false', true)` reset in `assign_complaint_to_officer`, `batch_assign_complaints`, and `escalate_complaint`)
  - [`apps/web/src/components/ComplaintWorkflowViews.tsx`](file:///c:/Manish/Civic%20Lens/apps/web/src/components/ComplaintWorkflowViews.tsx)
  - [`apps/android/app/complaints/[id].tsx`](file:///c:/Manish/Civic%20Lens/apps/android/app/complaints/[id].tsx)
  - [`tests/phase04-sla-and-operations.test.ts`](file:///c:/Manish/Civic%20Lens/tests/phase04-sla-and-operations.test.ts)
- **Regression Tests Added & Result**: Static SQL check for `PERFORM set_config('app.complaint_rpc_active', 'false', true);` and `'complaint_reassigned'`, fixed export fixture without array spread, and added Web/Android shared validation parity + `/api/v1/admin/audit-logs` (`action` / `actorId` filters & non-admin `403`) tests (`PASS`).
- **Remaining Limitation**: Physical Android UI (`ADB_NOT_INSTALLED`) and live PostgreSQL transaction inspection deferred to final testing campaign.

---

## 2. Full Validation Suite Results After Remediation

| Check                                                                  | Status | Observed Output                                                          |
| ---------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------ |
| `pnpm format:check`                                                    | PASS   | `All matched files use Prettier code style!`                             |
| `pnpm typecheck`                                                       | PASS   | `14 successful, 14 total` across all 8 workspace packages/apps           |
| `pnpm lint`                                                            | PASS   | `14 successful, 14 total` (`eslint` clean across packages, web, android) |
| `pnpm test`                                                            | PASS   | `Test Files 12 passed (12)`, `Tests 67 passed (67)`                      |
| `pnpm build`                                                           | PASS   | Next.js 16.5.1 production build clean                                    |
| `pnpm --filter @civiclens/android config:check`                        | PASS   | Valid Expo config (`com.civiclens.app`, `sdkVersion: 58.0.0`)            |
| `pnpm --filter @civiclens/android exec expo export --platform android` | PASS   | Metro bundled `1261 modules` -> `3.5MB` Hermes bytecode `.hbc`           |
