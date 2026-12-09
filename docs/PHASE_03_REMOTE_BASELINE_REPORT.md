# CivicLens — Remote Supabase Baseline Verification Report (Before Phase 03)

- **Project Root**: `C:\Manish\Civic Lens`
- **Target Supabase Project**: `lkegsiijfkvykyyhqmwj` (`lkegsiijfkvykyyhqmwj.supabase.co`)
- **Verification Mode**: **Strictly READ-ONLY** (no migrations applied, no records inserted/updated/deleted, no policies altered, no auth settings modified, zero secrets printed)
- **Verification Timestamp**: `2026-12-09T01:30:21Z` (`2026-12-09 07:00 IST`)

---

## 1. Remote Database Connectivity & Access Method Used

- **Connectivity Status**: **CONNECTED** (all HTTP/HTTPS probes returned `200`, except `schema_migrations` PostgREST non-public schema probe returning `406 PGRST106` and intentionally revoked anonymous RPC returning `401`).
- **Access Methods Available / Used**:
  - `@supabase/supabase-js` `service_role` REST (`rest/v1/*`, `GET`/`HEAD` read-only `SELECT`s)
  - `@supabase/supabase-js` `anon` REST (`rest/v1/*` read-only `SELECT`s and non-mutating `STABLE` RPC permission probes)
  - PostgREST OpenAPI metadata introspection (`GET /rest/v1/` with `service_role`)
  - GoTrue Auth Settings & Admin Read (`GET /auth/v1/settings`, `auth.admin.listUsers`)
  - Supabase Storage Admin Read (`storage.listBuckets`)
- **Direct SQL / CLI Availability**: `psql`, `supabase` CLI, `DATABASE_URL`, `SUPABASE_DB_PASSWORD`, and `SUPABASE_ACCESS_TOKEN` are **not** present/configured in this environment. Consequently, direct SQL inspection of `pg_catalog` (`pg_trigger`, `pg_policies`, `pg_proc` function bodies) and `supabase_migrations.schema_migrations` (`PGRST106`: schema not exposed over PostgREST) could not be queried directly and are verified via live schema artifacts, OpenAPI definitions, and runtime read-only behavior instead.

---

## 2. Check Summary Matrix

| #   | Requirement                                                                     | Result                                    | Observed Remote Evidence                                                                                                                                                                           |
| --- | ------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `20261208000100_init_foundation.sql` applied                                    | **VERIFIED VIA SCHEMA & DATA**            | `profiles`, `departments` (6 rows), `user_departments`, and `is_administrator()` are present with expected columns; `schema_migrations` ledger inaccessible via PostgREST (`406`).                 |
| 2   | `20261208000200_phase02_auth_rbac_audit.sql` applied                            | **VERIFIED VIA SCHEMA & DATA**            | `user_departments.is_active` exists; `admin_audit_logs` (`4` rows), `user_security_events` (`3` rows), `is_active_department_officer()`, `bootstrap_first_administrator()` exist.                  |
| 3   | Core tables (`profiles`, `departments`, `user_departments`, `admin_audit_logs`) | **PASS**                                  | All 4 tables (plus `user_security_events`) exist in OpenAPI schema with exact column sets and return `HTTP 200` on `service_role` `SELECT`.                                                        |
| 4   | All six department seed records (`0001_departments.sql`)                        | **PASS (`6/6`)**                          | Live `public.departments` holds all 6 active records matching `ROADS`, `WASTE`, `WATER`, `ELEC`, `ENV`, and `TRAF` on `id`, `category`, `slug`, `name`, `code`, `description`, `sla_target_hours`. |
| 5   | Phase 01/02 functions, triggers & RLS policies                                  | **PASS (RUNTIME) / PARTIAL (PG_CATALOG)** | Functions exposed & tested; anonymous RLS blocks reads on private tables while exposing active departments. Direct `pg_trigger`/`pg_policies` SQL text requires `DATABASE_URL`/`psql`.             |
| 6   | Phase 03 tables / migration status check                                        | **ALREADY APPLIED REMOTELY**              | All 5 Phase 03 tables (`0` rows each), private bucket `complaint-attachments`, and all 9 Phase 03 RPCs already exist on `lkegsiijfkvykyyhqmwj.supabase.co`.                                        |
| 7   | Remote DB connectivity & access method reported                                 | **PASS**                                  | Verified over HTTPS (`auth/v1`, `rest/v1`, `storage/v1`); zero mutations performed.                                                                                                                |

---

## 3. Core Tables & Schema Verification

### Phase 01 & Phase 02 Tables (`GET /rest/v1/` OpenAPI + `SELECT`)

| Table                         | Exists | Column Verification (Exact Match with Migrations 01 & 02)                                                                                | Live Row Count | Sample Audit / Metadata Observations (No PII)                                                                 |
| ----------------------------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------- |
| `public.profiles`             | Yes    | `id`, `email`, `full_name`, `phone`, `avatar_url`, `role`, `is_active`, `created_at`, `updated_at`                                       | `1`            | `1` row (`role: "administrator"`, `is_active: true`), matching `auth.users` count (`1`).                      |
| `public.departments`          | Yes    | `id`, `category`, `slug`, `name`, `code`, `description`, `sla_target_hours`, `is_active`, `created_at`, `updated_at`                     | `6`            | All `6` seeded departments present and active.                                                                |
| `public.user_departments`     | Yes    | `id`, `user_id`, `department_id`, `is_primary`, **`is_active`** (Phase 02), `assigned_by`, `created_at`, `updated_at`                    | `0`            | Schema includes Phase 02 deactivation column `is_active`.                                                     |
| `public.admin_audit_logs`     | Yes    | `id`, `actor_id`, `actor_role`, `action`, `target_user_id`, `target_department_id`, `metadata`, `ip_address`, `user_agent`, `created_at` | `4`            | Recorded actions: `admin.bootstrap`, `user.role.updated`, `officer.department.assigned` (×2).                 |
| `public.user_security_events` | Yes    | `id`, `user_id`, `event_type`, `provider`, `metadata`, `created_at`                                                                      | `3`            | Recorded events: `auth.login` (`email`), `admin.bootstrap_promoted` (`cli`), `auth.email_verified` (`email`). |

---

## 4. Six Municipal Department Records Verification

Queried read-only from remote `public.departments` and compared against `supabase/seed/0001_departments.sql`:

| Code    | Slug          | Name                        | Category                    | SLA (Hours) | Active | UUID                                   |
| ------- | ------------- | --------------------------- | --------------------------- | ----------- | ------ | -------------------------------------- |
| `ROADS` | `roads`       | Roads & Infrastructure      | `roads_infrastructure`      | `48`        | `true` | `10000000-0000-4000-8000-000000000001` |
| `WASTE` | `waste`       | Waste Management            | `waste_management`          | `24`        | `true` | `10000000-0000-4000-8000-000000000002` |
| `WATER` | `water`       | Water & Drainage            | `water_drainage`            | `12`        | `true` | `10000000-0000-4000-8000-000000000003` |
| `ELEC`  | `electricity` | Electricity & Streetlights  | `electricity_streetlights`  | `18`        | `true` | `10000000-0000-4000-8000-000000000004` |
| `ENV`   | `environment` | Public Spaces & Environment | `public_spaces_environment` | `72`        | `true` | `10000000-0000-4000-8000-000000000005` |
| `TRAF`  | `traffic`     | Traffic & Public Safety     | `traffic_public_safety`     | `8`         | `true` | `10000000-0000-4000-8000-000000000006` |

All **6 / 6** rows match the authoritative seed specification identically.

---

## 5. Functions, Triggers, Auth Configuration & RLS Policies

### A. Phase 01/02 Database Functions (OpenAPI + Read-Only Probes)

- `/rpc/is_administrator` — Present in PostgREST OpenAPI; anonymous `POST` returned `HTTP 200` with `false`.
- `/rpc/is_active_department_officer` — Present in PostgREST OpenAPI; anonymous `POST` with `ROADS` UUID returned `HTTP 200` with `false`.
- `/rpc/bootstrap_first_administrator` — Present in PostgREST OpenAPI (`OPTIONS` returned `200`; not invoked via `POST` to preserve read-only guarantee).

### B. Triggers (`pg_trigger` Direct SQL Unavailable Over PostgREST)

- **Observed Indirect Evidence**: Existing `public.profiles` (`1` row synced with `1` `auth.users` record) and `admin_audit_logs` (`admin.bootstrap`) + `user_security_events` (`admin.bootstrap_promoted`) confirm `handle_new_user()` and bootstrap flows ran previously.
- **Limitation**: Exact `pg_trigger` bindings (`trg_profiles_updated_at`, `trg_departments_updated_at`, `trg_user_departments_updated_at`, `trg_profiles_prevent_role_escalation`, `on_auth_user_created`) and trigger source definitions cannot be inspected directly without `psql`/`DATABASE_URL` or Supabase SQL Editor.

### C. Row Level Security (Read-Only `anon` Probing)

| Table                         | Anonymous `SELECT` Status | Rows Visible to `anon` | Assessment                                                   |
| ----------------------------- | ------------------------- | ---------------------- | ------------------------------------------------------------ |
| `public.departments`          | `200`                     | `6`                    | Matches `departments_select_public` (`is_active = true`).    |
| `public.profiles`             | `200`                     | `0`                    | Protected by `profiles_select_own_or_admin` (0 leaked rows). |
| `public.user_departments`     | `200`                     | `0`                    | Protected by `user_departments_select_own_or_admin`.         |
| `public.admin_audit_logs`     | `200`                     | `0`                    | Protected by `admin_audit_logs_select_admin_only`.           |
| `public.user_security_events` | `200`                     | `0`                    | Protected by `user_security_events_select_own_or_admin`.     |

### D. Supabase GoTrue Auth Settings (`GET /auth/v1/settings` → `HTTP 200`)

- `external.email = true`, `external.google = true`, `disable_signup = false`, `mailer_autoconfirm = false`.

---

## 6. Phase 03 Remote Schema, Storage & Function Detection

All database objects from `supabase/migrations/20261208000300_phase03_core_complaints.sql` are **already present** in `lkegsiijfkvykyyhqmwj.supabase.co` (all complaint/notification tables currently contain **0** records):

| Phase 03 Object Type | Identifier                                                                                                                                                                                                                                                                                                        | Remote Status                    | Notes / Evidence                                                                                                                                                                                |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Table                | `public.complaints`                                                                                                                                                                                                                                                                                               | Exists (`200`, `0` rows)         | Anonymous `SELECT` returns `0` rows (`200`).                                                                                                                                                    |
| Table                | `public.complaint_assignments`                                                                                                                                                                                                                                                                                    | Exists (`200`, `0` rows)         | Anonymous `SELECT` returns `0` rows (`200`).                                                                                                                                                    |
| Table                | `public.complaint_attachments`                                                                                                                                                                                                                                                                                    | Exists (`200`, `0` rows)         | Anonymous `SELECT` returns `0` rows (`200`).                                                                                                                                                    |
| Table                | `public.complaint_status_history`                                                                                                                                                                                                                                                                                 | Exists (`200`, `0` rows)         | Anonymous `SELECT` returns `0` rows (`200`).                                                                                                                                                    |
| Table                | `public.notifications`                                                                                                                                                                                                                                                                                            | Exists (`200`, `0` rows)         | Anonymous `SELECT` returns `0` rows (`200`).                                                                                                                                                    |
| Storage Bucket       | `complaint-attachments`                                                                                                                                                                                                                                                                                           | Exists (`public: false`)         | Verified via `storage.listBuckets()`.                                                                                                                                                           |
| RPCs (9 functions)   | `create_complaint_with_history`, `assign_complaint_to_officer`, `transition_complaint_status`, `finalize_complaint_attachment`, `cleanup_abandoned_complaint_uploads`, `can_view_complaint`, `can_access_complaint_storage_object`, `can_delete_complaint_storage_object`, `is_valid_complaint_status_transition` | All 9 exposed in OpenAPI (`200`) | Anonymous call to `can_view_complaint` returned `HTTP 401` (`"permission denied for function can_view_complaint"`), confirming security remediation grants (`REVOKE ALL FROM anon`) are active. |

---

## Conclusion

**READY FOR PHASE 03**

> All Phase 01 and Phase 02 prerequisites (`profiles`, `departments` with all 6 seed records, `user_departments` including `is_active`, `admin_audit_logs`, `user_security_events`, auth settings, helper RPCs, and anonymous RLS enforcement) are live and verified on `lkegsiijfkvykyyhqmwj`. In addition, all five Phase 03 tables (`0` rows each), the `complaint-attachments` private Storage bucket, and all nine Phase 03 RPCs (including the `REVOKE ... FROM anon` grant on `can_view_complaint`) are already deployed on the remote instance. No migrations were executed and no data was modified during this verification.
