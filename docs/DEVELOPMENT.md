# CivicLens Development Guide

## 1. Prerequisites

- **Node.js**: `>= 22.0.0` (verified on `v24.11.1`)
- **pnpm**: `>= 10.0.0` (verified on `10.34.9`)
- **Git**: `>= 2.40`
- **Supabase CLI** (optional for local Docker stack & migrations)
- **Android Studio / Expo Go / EAS CLI** (for Android emulator or device testing)

## 2. Initial Setup

```bash
pnpm install
cp .env.example .env
# Populate .env with your Supabase project credentials
```

## 3. Root Scripts

| Command             | Description                                                |
| ------------------- | ---------------------------------------------------------- |
| `pnpm dev`          | Run Turborepo dev tasks across workspace apps              |
| `pnpm dev:web`      | Start Next.js web application at `http://localhost:3000`   |
| `pnpm dev:android`  | Start Expo Metro bundler for Android                       |
| `pnpm build`        | Build all packages (`dist/`) and Next.js production bundle |
| `pnpm lint`         | Run ESLint across all packages and apps                    |
| `pnpm typecheck`    | Run TypeScript `tsc --noEmit` across all workspaces        |
| `pnpm test`         | Run all Vitest unit & component tests                      |
| `pnpm test:e2e`     | Run Playwright end-to-end tests (`apps/web`)               |
| `pnpm format:check` | Verify Prettier formatting across repository               |

## 4. Supabase Setup

Apply the initial schema and department seed against your Supabase project:

1. Run `supabase/migrations/20261208000100_init_foundation.sql`
2. Run `supabase/seed/0001_departments.sql`

Using Supabase CLI:

```bash
npx supabase db push
```

Or paste both SQL files in order inside the Supabase SQL Editor.

## 5. Remaining Implementation Roadmap (Phases 02+)

- **Phase 02**: Auth session middleware, role-guarded route enforcement, officer onboarding & department admin tools. (Implemented locally + Phase 02 auth live-verified)
- **Phase 03**: `complaints`, `attachments`, `status_history`, `assignments` tables, citizen intake forms, Supabase Storage uploads, Realtime subscriptions. (Implemented locally; remote security inspection & live E2E pending final testing campaign)
- **Phase 04**: Department & Central Command operational queues, authoritative SLA contract (`on_track | at_risk | breached | resolved_within_sla | resolved_after_sla`), complaint escalation with priority override, atomic `batch_assign_complaints`, officer workloads, CSV export, and `/admin/audit-logs`. (Implemented locally; remote migration & live E2E deferred to final testing campaign)
- **Phase 05**: Live Gemini API integration (`@google/genai`), `priority_assessments`, pgvector embeddings, `duplicate_candidates`, and `issue_relationships`. (Not started)
