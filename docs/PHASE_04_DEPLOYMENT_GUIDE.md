# CivicLens — Phase 04 Controlled Migration Deployment Guide

- **Project Root**: `C:\Manish\Civic Lens`
- **Target Supabase Project**: `lkegsiijfkvykyyhqmwj` (`lkegsiijfkvykyyhqmwj.supabase.co`)
- **Migration File**: [`supabase/migrations/20261209000400_phase04_operational_queues_sla.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql) (1,394 lines)
- **Post-Deployment Read-Only Inspection Script**: [`docs/sql/PHASE_04_READ_ONLY_SECURITY_INSPECTION.sql`](file:///c:/Manish/Civic%20Lens/docs/sql/PHASE_04_READ_ONLY_SECURITY_INSPECTION.sql)
- **Mode**: Pre-deployment verification complete; **migration NOT yet executed remotely**.

---

## 1. Pre-Deployment Verification Checklist (Required Before Running SQL)

Complete these checks **before** executing the Phase 04 migration against `lkegsiijfkvykyyhqmwj`:

### 1.1 Verify Correct Target Project & Local Configuration

1. Confirm the active Supabase Dashboard project URL matches project reference **`lkegsiijfkvykyyhqmwj`** (verified locally in `.env` via `NEXT_PUBLIC_SUPABASE_URL` hostname match without exposing keys).
2. Confirm migration file ordering in `supabase/migrations/`:
   1. `20261208000100_init_foundation.sql` (Phase 01)
   2. `20261208000200_phase02_auth_rbac_audit.sql` (Phase 02)
   3. `20261208000300_phase03_core_complaints.sql` (Phase 03)
   4. `20261209000400_phase04_operational_queues_sla.sql` (Phase 04 — target)
3. Note workspace deployment state:
   - Local `.supabase/config.toml` does **not** exist (`supabase link` is not initialized locally).
   - Remote project `lkegsiijfkvykyyhqmwj` does **not** contain `supabase_migrations.schema_migrations` (`ERROR: 42P01`, per [`docs/PHASE_03_DEPLOYED_SECURITY_VERIFICATION.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_03_DEPLOYED_SECURITY_VERIFICATION.md)).
   - Therefore, **Supabase Dashboard -> SQL Editor** on project `lkegsiijfkvykyyhqmwj` is the primary controlled deployment mechanism matching how Phases 01–03 exist on remote. (Do not fabricate a migration ledger table.)

### 1.2 Mandatory Phase 03 Baseline Security Check (Blocking Prerequisite)

[`docs/PHASE_03_DEPLOYED_SECURITY_VERIFICATION.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_03_DEPLOYED_SECURITY_VERIFICATION.md) currently marks deployed Phase 03 function bodies, triggers, and policies as **`UNVERIFIABLE`** via REST alone.

1. Open **Supabase Dashboard -> Project `lkegsiijfkvykyyhqmwj` -> SQL Editor**.
2. Paste and run all 7 read-only `SELECT` queries in [`docs/sql/PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql`](file:///c:/Manish/Civic%20Lens/docs/sql/PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql).
3. Verify:
   - Query #1–#3 confirm Phase 03 Storage path helpers (`can_access_complaint_storage_object`, `can_delete_complaint_storage_object`), `is_valid_complaint_status_transition`, `can_view_complaint`, `transition_complaint_status` (`app.complaint_rpc_active = 'true'`), and `cleanup_abandoned_complaint_uploads` revocations match [`20261208000300_phase03_core_complaints.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261208000300_phase03_core_complaints.sql).
   - Query #4 confirms `trg_complaints_protect_fields`, `trg_complaints_prepare_insert`, `trg_complaints_updated_at`, and `trg_notifications_protect_fields` are `ENABLED`.
   - Query #5 confirms `notifications_select_own`, `notifications_update_own`, and `storage_complaint_attachments_*` policies match remediated definitions.
   - Query #6–#7 confirm `complaint-attachments` private bucket (`26214400` bytes) and Realtime publication tables (`complaints`, `complaint_status_history`, `notifications`).
4. Verify all six departments exist in `public.departments` (`roads`, `waste`, `water`, `electricity`, `environment`, `traffic` per [`supabase/seed/0001_departments.sql`](file:///c:/Manish/Civic%20Lens/supabase/seed/0001_departments.sql)) — wait to proceed if any Phase 01–03 prerequisite table, enum (`user_role`, `department_category`, `complaint_status`, `complaint_priority`, `notification_type` — note `departments.slug` is constrained `text`, not a PostgreSQL enum), or active profile trigger is missing.

### 1.3 PostgREST `Max Rows` Advisory (`X-Export-Truncated` at `limit = 1000`)

- [`apps/web/src/app/api/v1/operations/export/route.ts#L74,L116,L177`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/operations/export/route.ts#L74) requests `rowLimit + 1` (`1001` rows when `limit = 1000`) over PostgREST to detect truncation via `enriched.length > rowLimit`.
- Default PostgREST `max_rows` (matching [`supabase/config.toml#L9`](file:///c:/Manish/Civic%20Lens/supabase/config.toml#L9)) is `1000`. If remote **Project Settings -> Data API -> Max Rows** is `1000`, PostgREST silently caps a `limit=1000` response at `1000` rows, causing `X-Export-Truncated` to report `false` when `>= 1001` matching rows exist unless **Max Rows** is raised to at least `1001` (e.g., `1005`) or an operator requests `limit <= 999`. Review **Data API -> Max Rows** on `lkegsiijfkvykyyhqmwj` before enabling full `1000`-row truncation indicators.

---

## 2. Enum Transaction Ordering Warning (`PostgreSQL 55P04`)

> [!WARNING]
> **PostgreSQL Error `55P04` (`unsafe use of new value "complaint_escalated" of enum type notification_type`)**
>
> [`20261209000400_phase04_operational_queues_sla.sql#L11`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L11) runs:
> `ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'complaint_escalated';`
>
> PostgreSQL forbids evaluating a newly added enum literal in table defaults, partial-index predicates, or `INSERT`/`UPDATE`/function execution **within the same uncommitted transaction** where `ALTER TYPE ... ADD VALUE` ran.

Why the Phase 04 migration file itself is safe:

- No table `DEFAULT`, `CHECK`, partial `WHERE` index predicate, or top-level DML statement in `20261209000400_phase04_operational_queues_sla.sql` evaluates `'complaint_escalated'`.
- `'complaint_escalated'` is referenced only inside the body of `CREATE OR REPLACE FUNCTION public.escalate_complaint(...)`, which PL/pgSQL stores as function text until execution in a **later** transaction.

**Deployment rules to avoid `55P04`:**

1. **Do NOT wrap** [`20261209000400_phase04_operational_queues_sla.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql) together with test DML (such as calling `escalate_complaint()` or inserting a `'complaint_escalated'` row) inside a single `BEGIN ... COMMIT` block.
2. Execute the migration SQL and let it **commit** first. Only execute verification queries or escalation smoke tests in subsequent, separate statements/transactions.

---

## 3. Exact Migration Deployment Procedure

Once Phase 03 baseline checks pass and explicit deployment authorization is granted:

1. **Confirm active maintenance safety**: Do **not** run `DROP TABLE`, `TRUNCATE`, or database resets. All Phase 04 statements are strictly additive (`ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, idempotent `DROP CONSTRAINT IF EXISTS` + `ADD CONSTRAINT` for new escalation checks).
2. **Open Supabase Dashboard -> Project `lkegsiijfkvykyyhqmwj` -> SQL Editor -> New Query**.
3. Copy the complete contents of [`supabase/migrations/20261209000400_phase04_operational_queues_sla.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql) (lines `1`–`1394`) cleanly with no extra test SQL appended.
4. Execute **Run** once and confirm zero SQL errors (`Success. No rows returned`).
   - Note: Re-running the entire script later is safe and idempotent (`ADD VALUE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, `CREATE OR REPLACE FUNCTION`, `REVOKE`/`GRANT`).
5. Immediately proceed to Section 4 (Read-Only Post-Deployment Verification) in a **new query tab**.

---

## 4. Post-Deployment Read-Only Verification & Expected Results

Run [`docs/sql/PHASE_04_READ_ONLY_SECURITY_INSPECTION.sql`](file:///c:/Manish/Civic%20Lens/docs/sql/PHASE_04_READ_ONLY_SECURITY_INSPECTION.sql) (Queries #1–#4, strictly read-only `SELECT`s) in a separate SQL Editor query against `lkegsiijfkvykyyhqmwj`.

### Query Group 1 — Enum, Columns & Partial Indexes

1. **`notification_type` enum query**:
   - **Expected**: 5 rows with `enumlabel` in sort order:
     1. `complaint_submitted`
     2. `complaint_assigned`
     3. `complaint_status_changed`
     4. `complaint_reopened`
     5. `complaint_escalated`
2. **`complaints` columns query**:
   - **Expected**: 3 rows:
     - `escalated_at` | `timestamp with time zone` | `YES` | `NULL`
     - `escalation_level` | `smallint` | `NO` | `0`
     - `escalation_reason` | `text` | `YES` | `NULL`
3. **`pg_indexes` query on `complaints`**:
   - **Expected**: 2 rows:
     - `idx_complaints_escalation`: `(escalation_level DESC, sla_due_at ASC) WHERE (escalation_level > 0)`
     - `idx_complaints_open_sla_due`: `(department_id, sla_due_at ASC) WHERE (status <> 'Resolved'::complaint_status)`

### Query Group 2 — `pg_proc` Security Properties & `search_path`

- **Expected**: 8 rows (`assign_complaint_to_officer`, `batch_assign_complaints`, `compute_complaint_sla_state`, `escalate_complaint`, `get_command_operational_metrics`, `get_department_officer_workloads`, `list_complaints_with_sla_filter`, `protect_complaint_fields_on_update`):
  - `is_security_definer`: `true` for the 6 RPCs (`assign_complaint_to_officer`, `batch_assign_complaints`, `escalate_complaint`, `get_command_operational_metrics`, `get_department_officer_workloads`, `list_complaints_with_sla_filter`); `false` (`SECURITY INVOKER`) for `compute_complaint_sla_state` and `protect_complaint_fields_on_update`.
  - `volatility`: `STABLE` for `compute_complaint_sla_state`, `get_command_operational_metrics`, `get_department_officer_workloads`, `list_complaints_with_sla_filter`; `VOLATILE` for `assign_complaint_to_officer`, `batch_assign_complaints`, `escalate_complaint`, `protect_complaint_fields_on_update`.
  - `config_settings` (`proconfig`): `{search_path=public}` on **every** row (non-null!).
  - `deployed_definition`:
    - `protect_complaint_fields_on_update` includes `current_user NOT IN ('anon', 'authenticated')`, `current_setting('app.complaint_rpc_active', true) = 'true'`, and checks `NEW.status`, `NEW.current_assignee_id`, `NEW.resolved_at`, `NEW.priority`, `NEW.escalated_at`, `NEW.escalation_level`, `NEW.escalation_reason`.
    - `assign_complaint_to_officer`, `batch_assign_complaints`, and `escalate_complaint` all call `set_config('app.complaint_rpc_active', 'true', true)` before `UPDATE` and `set_config('app.complaint_rpc_active', 'false', true)` afterward.
    - `list_complaints_with_sla_filter` returns `dept_slug text` matching `public.departments.slug` (remediated from non-existent `public.department_slug`).

### Query Group 3 — Explicit `EXECUTE` Grants Verification

- **Expected**: All 7 callable functions (`compute_complaint_sla_state`, `assign_complaint_to_officer`, `batch_assign_complaints`, `escalate_complaint`, `get_command_operational_metrics`, `get_department_officer_workloads`, `list_complaints_with_sla_filter`):
  - `public_can_execute`: `false` (must never be `true`)
  - `anon_can_execute`: `false` (must never be `true`)
  - `authenticated_can_execute`: `true`
  - `service_role_can_execute`: `true`
  - `search_path_config`: `{search_path=public}`
  - `raw_acl`: non-null ACL containing `authenticated` and `service_role` (never `<default_public_acl>`).

### Query Group 4 — Triggers & Constraints on `public.complaints`

1. **`pg_trigger` query on `complaints`**:
   - **Expected**: Preserves all existing non-internal triggers with `enabled_mode = 'O'` (`ENABLED`):
     - `trg_complaints_prepare_insert` -> `EXECUTE FUNCTION prepare_complaint_before_insert()`
     - `trg_complaints_protect_fields` -> `EXECUTE FUNCTION protect_complaint_fields_on_update()`
     - `trg_complaints_updated_at` -> `EXECUTE FUNCTION set_updated_at()`
2. **`pg_constraint` query on `complaints`**:
   - **Expected**: All existing Phase 03 constraints intact plus two Phase 04 `CHECK` constraints:
     - `chk_complaints_escalation_level_range`: `CHECK (((escalation_level >= 0) AND (escalation_level <= 5)))`
     - `chk_complaints_escalation_reason_length`: `CHECK (((escalation_reason IS NULL) OR (char_length(TRIM(BOTH FROM escalation_reason)) <= 1000)))`

---

## 5. Rollback Considerations & Recovery Steps

> [!CAUTION]
> **Database Rollback Principles (No Destructive Data Loss)**
>
> 1. **Backup / Snapshot First**: Confirm Supabase Point-in-Time Recovery (PITR) or capture a schema/data backup before applying migrations in production.
> 2. **Enum Values Cannot Be Dropped Directly**: PostgreSQL does **not** support `ALTER TYPE public.notification_type DROP VALUE 'complaint_escalated'`. Once committed, `'complaint_escalated'` remains on `public.notification_type`. If zero rows use `'complaint_escalated'`, leaving the unused enum value on `notification_type` is safe and causes zero errors in Phases 01–03 code. (Replacing an enum type completely requires dropping/recreating dependent columns/functions and should only be done if strictly necessary after removing dependent notifications.)

If an immediate application/function rollback to Phase 03 behavior is required after deployment:

1. **Revert Modified Phase 03 Functions**: Re-apply `protect_complaint_fields_on_update()` and `assign_complaint_to_officer(uuid, uuid, text)` from [`supabase/migrations/20261208000300_phase03_core_complaints.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261208000300_phase03_core_complaints.sql) (plus its `REVOKE ALL / GRANT EXECUTE TO authenticated` lines) inside the SQL Editor so `assign_complaint_to_officer` and update triggers revert cleanly to Phase 03 logic.
2. **Revoke & Drop Phase 04-Only RPCs** (only after reverting any Vercel deployment calling Phase 04 routes):
   - `DROP FUNCTION IF EXISTS public.list_complaints_with_sla_filter(text, uuid, public.department_category, text, text, text, boolean, boolean, boolean, timestamptz, timestamptz, text, text, text, integer, integer);`
   - `DROP FUNCTION IF EXISTS public.get_department_officer_workloads(uuid);`
   - `DROP FUNCTION IF EXISTS public.get_command_operational_metrics(uuid);`
   - `DROP FUNCTION IF EXISTS public.escalate_complaint(uuid, public.complaint_priority, text);`
   - `DROP FUNCTION IF EXISTS public.batch_assign_complaints(uuid[], uuid, text);`
   - `DROP FUNCTION IF EXISTS public.compute_complaint_sla_state(public.complaint_status, timestamptz, timestamptz, timestamptz, timestamptz, integer, timestamptz);`
3. **Preserve or Safely Clean Additive Columns/Indexes**:
   - Prefer **keeping** `escalated_at`, `escalation_level`, `escalation_reason`, and indexes if any escalation occurred after deployment to avoid losing escalation audit context; additive columns with `DEFAULT 0` / `NULL` do not break Phase 03 queries.
   - Only drop indexes (`DROP INDEX IF EXISTS public.idx_complaints_open_sla_due; DROP INDEX IF EXISTS public.idx_complaints_escalation;`) and columns/constraints (`chk_complaints_escalation_*`, `escalation_reason`, `escalation_level`, `escalated_at`) if no Phase 04 escalation data needs to be retained and Phase 04 code is completely off production.
