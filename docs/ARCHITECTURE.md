# CivicLens Architecture (Phase 03)

## 1. System Overview

CivicLens is a **Smart Public Issue Prioritization & Management System** spanning six municipal departments:

1. **Roads & Infrastructure** (`roads_infrastructure` / `/dashboard/roads`)
2. **Waste Management** (`waste_management` / `/dashboard/waste`)
3. **Water & Drainage** (`water_drainage` / `/dashboard/water`)
4. **Electricity & Streetlights** (`electricity_streetlights` / `/dashboard/electricity`)
5. **Public Spaces & Environment** (`public_spaces_environment` / `/dashboard/environment`)
6. **Traffic & Public Safety** (`traffic_public_safety` / `/dashboard/traffic`)

Both the Next.js Web application (`apps/web`) and Expo Android application (`apps/android`) share one backend (`apps/web/src/app/api/v1/*`), one Supabase Auth + PostgreSQL + Storage + Realtime project, and shared workspace packages.

## 2. Monorepo Structure

```text
apps/
  web/        -> Next.js 16 (App Router), SSR middleware, Auth/Citizen/Officer/Admin portals, API v1
  android/    -> Expo SDK 58, Expo Router, SecureStore Auth, Complaints/Attachments/Location, Notifications
packages/
  types/          -> @civiclens/types (User, Department, Complaint, Assignment, Attachment, Notification)
  validation/     -> @civiclens/validation (strict Zod schemas for auth, admin, complaints, uploads, queries)
  business-logic/ -> @civiclens/business-logic (department catalog, RBAC permissions, workflow state machine)
  shared/         -> @civiclens/shared (API envelopes, log redaction, Supabase clients & DB types, AI stub)
  design-system/  -> @civiclens/design-system (CSS tokens + 15 accessible React UI components)
  api-client/     -> @civiclens/api-client (typed HTTP client for Web & Android)
supabase/
  config.toml     -> Local Supabase CLI configuration (25 MiB storage limit)
  migrations/     -> Phase 01 foundation, Phase 02 auth/audit, Phase 03 core complaints/storage/realtime
  seed/           -> Authoritative 6-department seed SQL
  functions/      -> Edge Functions placeholder for future phases
tooling/
  eslint/         -> Shared ESLint flat configuration
  typescript/     -> Base, library, Next.js, and React Native tsconfig presets
  scripts/        -> Operator CLI utilities (bootstrap-admin.mjs)
docs/             -> Architecture, Auth, RBAC, Bootstrap, Database, API, Environment & Phase reports
tests/            -> Vitest unit, schema, RBAC, component, and API security test suites
```

## 3. Authentication & Authorization Architecture

- **Identity Authority**: Supabase Auth (`auth.users`).
- **Web & API Sessions**: Cookie SSR (`@supabase/ssr`) and `Authorization: Bearer <jwt>` forwarded into `createServerSupabaseClient` (`accessToken` option) so PostgreSQL RLS evaluates `auth.uid()` identically across Web, Android, and API requests.
- **Android Sessions**: Encrypted session persistence via chunked `expo-secure-store`, managed by `AuthContext` and authenticated against `/api/v1/auth/me`.
- **Privilege Protection**: Signup trigger `public.handle_new_user()` forces `'citizen'`; `prevent_self_role_escalation()` blocks role/status updates by non-administrators.

## 4. Phase 03 Core Complaint & Storage Architecture

- **Transactional Integrity**: Multi-table complaint mutations execute atomically inside PostgreSQL `SECURITY DEFINER` RPCs (`create_complaint_with_history`, `assign_complaint_to_officer`, `transition_complaint_status`, `finalize_complaint_attachment`) with `FOR UPDATE` row locking to serialize concurrent updates, guarantee `1` history entry per transition, and emit de-duplicated notifications in the same transaction.
- **Database Field & State Enforcement**: `protect_complaint_fields_on_update()` blocks tampering with immutable columns (`reference_number`, `reporter_id`, `department_id`, `category`, `sla_due_at`) and mirrors `ALLOWED_STATUS_TRANSITIONS` (`Resolved -> Reopened` only for citizens).
- **Private Storage Evidence**: Files upload directly from browser/Android clients to short-lived signed upload URLs on the private `complaint-attachments` bucket (`<departmentId>/<complaintId>/<attachmentId>_<safeFilename>`), verified against `storage.objects` before finalizing metadata, with signed download URLs (`15 min`) and abandoned-upload cleanup.
- **Realtime Updates**: Supabase Realtime publications stream updates on `public.notifications`, `public.complaints`, and `public.complaint_status_history` to authenticated Web and Android clients.
