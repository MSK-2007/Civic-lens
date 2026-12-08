# CivicLens — Phase 03 Test Report

- **Project Root**: `C:\Manish\Civic Lens`
- **Report Date**: `2026-12-08` (Updated after Security Remediation)

---

## 1. Automated Test Suites (`vitest run`)

- **Command**: `pnpm test`
- **Scope**: Unit tests, Zod validation, workflow state machine, SQL migration security & grant invariants, design-system tests, and mocked Next.js API Route security tests across Phases 01–03.
- **Result**: **PASS** — `11` test files, `55` tests passed (`0` failures, `0` skipped).

### 1.1 Phase 03 Test Coverage Breakdown

1. **`tests/phase03-validation-workflow.test.ts` (`4` tests — `PASS`)**:
   - Role-specific transition rules (`getAllowedNextStatusesForRole` limiting citizens strictly to `Resolved -> Reopened`, `>= 5`-char reasons on `Reopened` / `Awaiting External Action`).
   - Attachment MIME allowlist, `25 MiB` cap, bounded pagination (`pageSize <= 50`), and **remediated path validation** (`complaintStoragePathSchema` rejecting malformed 36-hyphen UUID strings, missing complaint segments, and extra nested folders).
   - SQL migration security assertions covering `20261208000300_phase03_core_complaints.sql`: canonical RFC-4122 UUID regex, removal of weak `^[0-9a-f-]{36}$`, `array_length(v_folders, 1) IS DISTINCT FROM 2`, `can_access_complaint_storage_object` / `can_delete_complaint_storage_object` short-circuiting validators, nested-slash rejection in `finalize_complaint_attachment`, `protect_complaint_fields_on_update()` `SECURITY INVOKER` + `current_user NOT IN ('anon', 'authenticated')` (no client GUC bypass) + rejection of direct `status` / `current_assignee_id` / `resolved_at` mutations, suspended-user exclusion (`p.is_active = true`) in `notifications` RLS, helper `search_path`, and `REVOKE ALL ... FROM PUBLIC, anon`.
   - `CivicLensApiClient` Phase 03 query serialization & Bearer token propagation.

2. **`tests/phase03-api-security.test.ts` (`6` tests — `PASS`, mocked Supabase clients)**:
   - Unauthenticated `401` rejections on `/api/v1/complaints` and `/api/v1/notifications`.
   - Citizen creation via `create_complaint_with_history` RPC (`201`), strict schema rejection (`422`) when extra protected fields are injected, blocking `scope=department` (`403`), cross-citizen complaint detail read denial (`403`), blocking citizen assignment (`403`), blocking `Reported -> In Progress` (`403`), and permitting citizen `Resolved -> Reopened` (`200`).
   - Officer department isolation (`403` on unassigned department query, `scope=all`, cross-dept assignment; `201` on authorized `ROADS` assignment; `422` on invalid transition).
   - Attachment security: 5-attachment cap (`422`), scoped path issuance (`200`), transactional `finalize_complaint_attachment` (`201`), cross-complaint abandoned cleanup block (`403`), committed attachment abandoned cleanup refusal (`409`), citizen post-`Reported` delete denial (`403`), admin delete (`200`), and **remediation regression tests rejecting malformed 36-char UUID paths (`422`) and nested folder traversal (`422`)**.
   - Notification privacy & **remediation suspended-user test**: cross-user `PATCH /read` denied (`404`), active owner read / read-all permitted (`200`), and suspended user (`is_active: false`) rejected (`403 FORBIDDEN`) on `GET /notifications` and `PATCH /notifications/:id/read`.

---

## 2. Build, Static Analysis & Formatting Checks (Post-Remediation)

| Command                                                                                  | Result | Scope Observed                                                                                                    |
| ---------------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------- |
| `pnpm format:check`                                                                      | `PASS` | All workspace files match Prettier configuration.                                                                 |
| `pnpm typecheck`                                                                         | `PASS` | `14/14` Turborepo tasks passed cleanly across all 8 workspace packages (including `apps/web` and `apps/android`). |
| `pnpm lint`                                                                              | `PASS` | `14/14` Turborepo ESLint tasks passed cleanly across all packages, Next.js Web app, and Expo Android app.         |
| `pnpm test`                                                                              | `PASS` | `11` test files, `55` tests passed (`0` failures, `0` skipped).                                                   |
| `pnpm build`                                                                             | `PASS` | `7/7` Turborepo builds passed cleanly (`Next.js 16.5.1`).                                                         |
| `pnpm --filter @civiclens/android config:check`                                          | `PASS` | Expo SDK 58 config validated with location & camera permissions and `civiclens` scheme.                           |
| `pnpm --filter @civiclens/android exec expo export --platform android --output-dir dist` | `PASS` | Exported `1259` Android modules into Hermes bytecode (`3.5MB`); temporary `dist` cleaned afterward.               |

---

## 3. Live Integration, RLS & Device Checks

| Verification Item                                                    | Status      | Observed Reason                                                                                                                                                       |
| -------------------------------------------------------------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live Supabase Phase 03 RPC, trigger, Storage & RLS integration suite | **BLOCKED** | Migration `20261208000300_phase03_core_complaints.sql` has not yet been applied remotely (`lkegsiijfkvykyyhqmwj`) awaiting approval and DB/CLI migration credentials. |
| Live headless Chrome Phase 03 E2E workflow                           | **BLOCKED** | Depends on remote Phase 03 schema migration application.                                                                                                              |
| Live Android physical device / emulator check                        | **BLOCKED** | `adb` is not installed (`ADB_NOT_INSTALLED`) and no Android emulator/device is attached.                                                                              |
