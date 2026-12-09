# CivicLens — Phase 03: Live End-to-End Verification Report & Approval Gate

- **Project Root**: `C:\Manish\Civic Lens`
- **Target Supabase Project**: `lkegsiijfkvykyyhqmwj` (`lkegsiijfkvykyyhqmwj.supabase.co`)
- **Report Date**: `2026-12-09`
- **Execution Boundary**: Only strictly **READ-ONLY** live preflight probes were executed against remote Supabase. **No migrations were rerun, no schema/policy/RPC settings were altered, and zero test accounts, complaints, notifications, or Storage objects were created** pending explicit Step 5 approval.

---

## Executive Readiness Assessment

> **NOT YET PRODUCTION-VERIFIED (AWAITING STEP 5 APPROVAL)**
>
> Remote infrastructure preflight checks (`STEP 1`) passed against `lkegsiijfkvykyyhqmwj`, confirming live environment keys, database connectivity, all 10 Phase 01–03 tables, 6 seeded departments, 1 active administrator account, private `complaint-attachments` Storage bucket limits, Realtime WebSocket handshake (`SUBSCRIBED`), and `GET /api/v1/health` (`200 healthy`).
>
> However, live authenticated end-to-end complaint workflows (`STEP 2`–`STEP 4`) remain **BLOCKED / NOT TESTED** because:
>
> 1. Only 1 account (the operator's administrator account) currently exists in `auth.users` / `public.profiles` (`0` citizen accounts, `0` department officer accounts, `0` `user_departments` assignments, and no test passwords in `.env`).
> 2. Creating test accounts, submitting complaints, uploading attachments, and running workflow RPCs mutate remote state and require explicit **Step 5 Approval** first.
> 3. Local `vitest` (`55/55` mocked/unit tests) and `next build` do **not** substitute for live end-to-end execution against remote Supabase.

---

## Step 1 — Live Environment Preflight Results (Executed Against Remote Supabase)

| Check                                              | Status                | Observed Live Result (`lkegsiijfkvykyyhqmwj.supabase.co`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Test Mode                       |
| -------------------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Supabase URL & public anon key valid               | **PASS**              | `NEXT_PUBLIC_SUPABASE_URL` targets `lkegsiijfkvykyyhqmwj.supabase.co`; `NEXT_PUBLIC_SUPABASE_ANON_KEY` (`sb_publishable_` format) authenticated live `auth/v1/settings` and anonymous `rest/v1/*` probes.                                                                                                                                                                                                                                                                                                                                                                           | Live Remote                     |
| Server-side service-role credentials valid         | **PASS**              | `SUPABASE_SERVICE_ROLE_KEY` (`sb_secret_` format, value never printed) authenticated `auth.admin.listUsers()`, `storage.listBuckets()`, PostgREST OpenAPI `/rest/v1/`, and `/api/v1/health`.                                                                                                                                                                                                                                                                                                                                                                                        | Live Remote                     |
| Local Next.js `/api/v1/health` vs. remote DB       | **PASS**              | Live `next start -p 3101` returned `HTTP 200`, `status: "healthy"`, `database.ok: true` (`307ms`), `environment.ok: true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Live Remote + Local Prod Server |
| Auth endpoint reachable (`/auth/v1/settings`)      | **PASS**              | `HTTP 200`: `emailEnabled: true`, `googleEnabled: true`, `disableSignup: false`, `mailerAutoconfirm: false`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Live Remote                     |
| Phase 01, 02 & 03 tables accessible                | **PASS**              | All 10 tables returned `HTTP 200` to `service_role`: `profiles` (`1`), `departments` (`6`), `user_departments` (`0`), `admin_audit_logs` (`4`), `user_security_events` (`3`), `complaints` (`0`), `complaint_assignments` (`0`), `complaint_attachments` (`0`), `complaint_status_history` (`0`), `notifications` (`0`).                                                                                                                                                                                                                                                            | Live Remote                     |
| All six departments exist                          | **PASS**              | Confirmed `6/6` active rows (`ROADS`, `WASTE`, `WATER`, `ELEC`, `ENV`, `TRAF`) in `public.departments`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Live Remote                     |
| Administrator profile exists and is active         | **PASS**              | Confirmed `1` profile (`0a4c2d64-40c6-4d77-b310-5924e962b3e5`): `role: "administrator"`, `is_active: true`, `emailConfirmed: true`, `providers: ["email"]`.                                                                                                                                                                                                                                                                                                                                                                                                                         | Live Remote                     |
| Existing department officer assignments identified | **PASS**              | Query on `public.user_departments` returned **`0` assignments** (`0` citizen accounts, `0` officer accounts currently exist).                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Live Remote                     |
| Private attachment bucket & restrictions           | **PASS**              | `storage.listBuckets()` confirmed `complaint-attachments`: `public: false`, `fileSizeLimit: 26214400` (25 MiB), `allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "application/pdf"]`.                                                                                                                                                                                                                                                                                                                                                                                   | Live Remote                     |
| Complaint RPCs listed & helper anon ACLs enforced  | **PARTIAL / BLOCKED** | All 9 Phase 03 RPCs appear in OpenAPI `/rest/v1/`, and `anon.rpc` calls to `can_view_complaint`, `can_access_complaint_storage_object`, `can_delete_complaint_storage_object`, and `is_valid_complaint_status_transition` failed cleanly with `HTTP 401 permission denied`. Executing mutating RPCs as authenticated roles is **BLOCKED** pending Step 5 approval + test accounts, and exact SQL bodies (`pg_proc`) require running [PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql](file:///c:/Manish/Civic%20Lens/docs/sql/PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql) in SQL Editor. | Live Remote (Read-Only)         |
| Realtime WebSocket & publication tables            | **PARTIAL**           | Anonymous WebSocket subscription handshake reached `SUBSCRIBED`; however `pg_publication_tables` membership (`complaints`, `complaint_status_history`, `notifications` in `supabase_realtime`) is **UNAVAILABLE** via PostgREST and requires SQL Editor Query #7 or live Step 4 event testing.                                                                                                                                                                                                                                                                                      | Live Remote (Handshake Only)    |

---

## Step 2 — Authentication & Authorization Verification Status

| Check                                                        | Status                                       | Exact Reason / Remote Evidence                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------ | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Citizen login                                                | **BLOCKED**                                  | Zero citizen accounts exist in `auth.users` / `public.profiles`; creating accounts requires Step 5 approval.                                                                                                                                                                                                               |
| Administrator login                                          | **NOT TESTED**                               | Single admin exists (`0a4c2d64-40c6-4d77-b310-5924e962b3e5`), but no admin password or session token is stored in `.env`.                                                                                                                                                                                                  |
| Department officer login                                     | **BLOCKED**                                  | Zero `department_officer` accounts or `user_departments` memberships exist remotely.                                                                                                                                                                                                                                       |
| Session retrieval and refresh                                | **BLOCKED**                                  | Blocked until an approved test session is authenticated.                                                                                                                                                                                                                                                                   |
| Profile retrieval (`GET /api/v1/auth/me`, `/api/v1/profile`) | **BLOCKED**                                  | Blocked pending authenticated test account session.                                                                                                                                                                                                                                                                        |
| Role-based route/API authorization                           | **BLOCKED** _(unauthenticated 307/401 only)_ | Unauthenticated Next.js middleware redirects (`HTTP 307`) and `anon` PostgREST RLS (`0` rows) passed, but live authenticated citizen/officer/admin cross-role matrix requires approved test sessions. _(Note: local Vitest suite covered route handlers with mocked Supabase clients — NOT counted as live verification.)_ |
| Suspended-user rejection                                     | **BLOCKED**                                  | Zero suspended accounts exist (`is_active: false`); toggling a user requires Step 5 approval.                                                                                                                                                                                                                              |
| Unauthorized department access rejection                     | **BLOCKED**                                  | Requires approved test officer accounts assigned to distinct departments (`ROADS` vs. `WATER`).                                                                                                                                                                                                                            |

---

## Step 3 — End-to-End Complaint Workflow Test Plan

Once Step 5 approval is granted, execute the following live HTTP API + Supabase RLS tests against `http://127.0.0.1:3000` (backed by `lkegsiijfkvykyyhqmwj.supabase.co`) using real authenticated user JWTs (`Citizen A`, `Citizen B`, `Officer ROADS`, `Officer WATER`, and `Administrator`):

### A. Positive End-to-End Lifecycle

1. **Citizen Submission (`POST /api/v1/complaints`)**: `Citizen A` submits a `roads_infrastructure` complaint with title, description, address, ward, and WGS84 lat/lng. Verify HTTP `201`, transactional creation of `public.complaints`, and automatic insertion of initial `complaint_status_history` (`to_status = 'Reported'`) and submission notifications.
2. **Deterministic Reference Number**: Verify `referenceNumber` matches `^CL-\d{4}-\d{6,}$` and `slaDueAt` equals `createdAt + 48h` (ROADS SLA).
3. **Citizen Directory & Detail (`GET /api/v1/complaints`, `GET /api/v1/complaints/[id]`)**: Confirm the complaint appears in `Citizen A`'s filtered list (`search`, `status`, `sortBy`) and loads detail + timeline.
4. **Officer Visibility (`GET /api/v1/complaints`, `GET /dashboard/roads`)**: `Officer ROADS` fetches departmental queue and views the complaint; `Officer WATER` does **not** see it.
5. **Officer Assignment (`POST /api/v1/complaints/[id]/assign`)**: Assign complaint to `Officer ROADS`; verify `complaint_assignments` (`is_active = true`), complaint `current_assignee_id`, transition `Reported -> Assigned`, single status history entry, and assignment notification.
6. **Workflow Transitions (`PATCH /api/v1/complaints/[id]/status`)**: Execute permitted transitions `Assigned -> In Progress -> Resolved` (`resolved_at` populated, history row appended per transition, citizen notifications generated cleanly without duplicates).
7. **Timeline Integrity**: Fetch `GET /api/v1/complaints/[id]` as `Citizen A` and verify chronological append-only history matches `1` entry per transition.
8. **Resolution & Reopening (`PATCH /api/v1/complaints/[id]/status`)**: Verify `Citizen A` reopening with `< 5` chars fails (`400`/`422`), and reopening `Resolved -> Reopened` with valid reason succeeds, clearing/updating state and notifying officer.

### B. Security & Negative Verification

9. **Unauthorized Cross-Department Access**: `Officer WATER` receives `403`/`404` on `GET /api/v1/complaints/[id]`, direct Supabase `complaints` `SELECT`, `assign`, `status`, and `upload-url`. `Citizen B` receives `0` rows from `Citizen A` complaints.
10. **Direct Protected-Field Mutation Rejection**: Using `Citizen A` and `Officer ROADS` JWTs directly against Supabase REST (`PATCH /rest/v1/complaints?id=eq.<id>`), attempt direct modification of `status`, `current_assignee_id`, `resolved_at`, `department_id`, `priority`, and `sla_due_at`; verify PostgreSQL trigger `protect_complaint_fields_on_update()` rejects every attempt.
11. **Invalid Status Transitions**: Attempt illegal skip (e.g. `Reported -> Resolved` directly or citizen calling `Assigned -> Resolved`); verify DB & API rejection.
12. **Invalid Attachment Paths & Ownership**: Attempt upload-url/finalization/Storage access with bad path (`foo/bar.png`), mismatched dept prefix (`<WATER_ID>/<ROADS_COMPLAINT_ID>/bad.png`), disallowed MIME, oversized file (`> 25 MiB`), and cross-user attachment deletion.
13. **Suspended-User Access**: Set temporary `Citizen B` `is_active = false`, keep its existing JWT, and verify API routes (`/api/v1/auth/me`, `/api/v1/complaints`, `/api/v1/notifications`) AND direct PostgREST `notifications` `SELECT`/`UPDATE` reject access.
14. **Idempotency & Concurrency**: Dispatch parallel `assign_complaint_to_officer` or duplicate `transition_complaint_status` calls and confirm row lock `FOR UPDATE` prevents duplicate active assignments or duplicate status history entries.

---

## Step 4 — Storage & Realtime Live Verification Plan

1. **Private Bucket Enforcement**: Verify unauthenticated public object URL (`storage/v1/object/public/complaint-attachments/...`) returns error (`400`/`404`), proving objects are never publicly downloadable.
2. **Permitted MIME & Size Limits**: Upload valid 1x1 `image/png` (`<= 25 MiB`) via signed upload URL; verify oversized (`> 26214400` bytes) or disallowed (`text/html`, `.exe`) uploads fail cleanly.
3. **Upload Authorization & Finalization (`upload-url` -> Storage upload -> `POST /attachments`)**: Verify `Citizen A` and `Officer ROADS` succeed on `<ROADS_UUID>/<complaint_id>/<file>`, while `Citizen B` and `Officer WATER` are rejected at both Storage RLS and API layer.
4. **Authorized vs. Unauthorized Download**: Verify `Citizen A` and `Officer ROADS` obtain working short-lived `signedDownloadUrl` (`HTTP 200`), while `Citizen B`, `Officer WATER`, and `anon` are denied.
5. **Realtime Event Delivery & Isolation**: Open two authenticated `supabase.channel(...)` WebSocket subscriptions (`Citizen A` listening to `notifications:recipient_id=eq.<CitizenA>` and `Citizen B` listening to `notifications:recipient_id=eq.<CitizenB>` + filtered complaint stream). Trigger complaint status change and verify `Citizen A` receives the `INSERT`/`UPDATE` event while `Citizen B` receives zero leaked events.

---

## Step 5 — Approval Gate (Proposed Test-Data Plan)

**WAIT FOR EXPLICIT OPERATOR APPROVAL BEFORE EXECUTING ANY CREATE / UPDATE / DELETE.**

- **Proposed Test Citizen Accounts** (created isolated for verification and deleted in cleanup):
  1. `e2e-citizen-a@civiclens.test` (Role: `citizen`, `is_active: true`)
  2. `e2e-citizen-b@civiclens.test` (Role: `citizen`; tested active for cross-citizen isolation, then temporarily toggled `is_active: false` to test suspended JWT rejection)
- **Proposed Test Department Officer Accounts & Assignments**:
  1. `e2e-officer-roads@civiclens.test` (Promoted to `department_officer`, assigned primary to **Roads & Infrastructure**, `10000000-0000-4000-8000-000000000001`)
  2. `e2e-officer-water@civiclens.test` (Promoted to `department_officer`, assigned primary to **Water & Drainage**, `10000000-0000-4000-8000-000000000003`)
  - _Note on Administrator Role Calls_: Existing operator admin `0a4c2d64-40c6-4d77-b310-5924e962b3e5` will **not** be altered or logged into unless operator credentials are supplied. Officer promotion/assignment setup can either use an existing admin session token supplied interactively by the operator OR approved `service_role` admin API setup (with explicit note that API `/admin/*` endpoint verification with a real admin JWT requires either operator admin login or a temporary approved test admin account).
- **Proposed Test Complaint Payload**:
  - **Title**: `[E2E-TEST] Collapsed storm drain grating at Sector 14 junction`
  - **Description**: `Live Phase 03 verification test record simulating a damaged roadside storm drain grating at Sector 14. Created strictly for automated E2E verification and queued for cleanup.`
  - **Category / Department**: `roads_infrastructure` (`ROADS`, SLA `48h`)
  - **Location**: `latitude: 28.6139`, `longitude: 77.2090`, `address: "E2E Verification Way, Sector 14"`, `ward: "Ward 14-E2E"`
- **Proposed Attachment**:
  - Single 1×1 pixel valid `image/png` binary (`e2e-evidence.png`, `< 200 bytes`) stored at `10000000-0000-4000-8000-000000000001/<complaint_id>/<uuid>-e2e-evidence.png`
- **Expected Status Transitions**:
  - `Reported` (initial) → `Assigned` → `In Progress` → `Resolved` → `Reopened`
- **Exact Records Created During Execution**:
  - `auth.users` & `public.profiles`: `4` temporary `*.test` accounts
  - `public.user_departments`: `2` rows (`ROADS`, `WATER` officer memberships)
  - `public.complaints`: `1` complaint row
  - `public.complaint_assignments`: `1` assignment row
  - `public.complaint_status_history`: `5` history rows (`Reported`, `Assigned`, `In Progress`, `Resolved`, `Reopened`)
  - `public.complaint_attachments` & `storage.objects` (`complaint-attachments`): `1` PNG record & file
  - `public.notifications`: ~`4`–`6` workflow notifications for test citizen/officer
  - `public.user_security_events` / `public.admin_audit_logs`: security/audit entries tied to test users
- **Cleanup Plan**:
  1. Remove `e2e-evidence.png` from Storage bucket `complaint-attachments`.
  2. Delete test rows from `public.notifications`, `public.complaint_attachments`, `public.complaint_status_history`, `public.complaint_assignments`, and `public.complaints` by exact test `complaint_id`.
  3. Delete test `public.user_departments` memberships and `public.user_security_events` / `public.admin_audit_logs` referencing test user IDs (via `service_role`), then delete all `4` temporary `auth.users` via `auth.admin.deleteUser()` (which cascades `public.profiles`).
- **Production Preservation Guarantee**:
  - **Confirmed**: Zero existing records will be modified or deleted—including existing administrator profile `0a4c2d64-40c6-4d77-b310-5924e962b3e5`, all `6` rows in `public.departments`, existing `4` rows in `public.admin_audit_logs`, and existing `3` rows in `public.user_security_events`.

---

## Step 6 — Verification Matrix & Local Mock vs. Live Distinction

| Verification Scope                                                                                                                               | Execution Source                             | Current Status                            | Notes                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Live Supabase connectivity, keys, `/api/v1/health`, 10 tables, 6 depts, 1 active admin, bucket limits, `anon` helper ACLs, Realtime WS handshake | **Remote Supabase (`lkegsiijfkvykyyhqmwj`)** | **PASS / PARTIAL**                        | Executed read-only on `2026-12-09`; zero mutations performed.                                                                                                                                                      |
| Authentication checks (`STEP 2`)                                                                                                                 | **Remote Supabase**                          | **BLOCKED / NOT TESTED**                  | Awaits approved test citizen/officer accounts (or admin credentials).                                                                                                                                              |
| Complaint workflow E2E, field-protection triggers, cross-department RLS (`STEP 3`)                                                               | **Remote Supabase**                          | **NOT TESTED** _(Blocked at Step 5 Gate)_ | Do not treat local `vitest` (`55/55` mocked tests in `tests/phase03-api-security.test.ts` & `phase03-validation-workflow.test.ts`) as live Supabase proof.                                                         |
| Storage upload/signed download & Realtime delivery (`STEP 4`)                                                                                    | **Remote Supabase**                          | **NOT TESTED** _(Blocked at Step 5 Gate)_ | Private bucket verified; live signed upload/download & `postgres_changes` event delivery pending Step 5 approval.                                                                                                  |
| Internal PostgreSQL catalog SQL audit (`pg_proc` bodies, `pg_trigger`, `pg_policies`, `pg_publication_tables`)                                   | **Supabase SQL Editor**                      | **UNVERIFIABLE OVER REST**                | Pending manual read-only execution of [PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql](file:///c:/Manish/Civic%20Lens/docs/sql/PHASE_03_READ_ONLY_SECURITY_INSPECTION.sql).                                            |
| Local build, lint, typecheck, format & unit tests                                                                                                | **Local Workspace (Mocked Clients)**         | **PASS** _(Baseline)_                     | `pnpm format:check`, `pnpm typecheck` (`14/14`), `pnpm lint` (`14/14`), `pnpm test` (`11/11` files, `55/55` tests), `pnpm build` (`7/7`), Expo export (`1260` modules). Does **not** verify live remote execution. |
