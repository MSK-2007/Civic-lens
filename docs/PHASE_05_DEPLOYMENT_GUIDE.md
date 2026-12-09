# CivicLens — Phase 05 Controlled Migration & Environment Deployment Guide

- **Project Root**: `C:\Manish\Civic Lens`
- **Target Supabase Project**: `lkegsiijfkvykyyhqmwj` (`lkegsiijfkvykyyhqmwj.supabase.co`)
- **Migration File**: [`supabase/migrations/20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql)
- **Post-Deployment Read-Only Inspection Script**: [`docs/sql/PHASE_05_READ_ONLY_SECURITY_INSPECTION.sql`](file:///c:/Manish/Civic%20Lens/docs/sql/PHASE_05_READ_ONLY_SECURITY_INSPECTION.sql)
- **Status**: Local implementation verified; **Phase 05 migration NOT YET EXECUTED remotely**.

---

## 1. Mandatory Pre-Deployment Environment Update (`GEMINI_EMBEDDING_MODEL`)

1. Live verification against Google Gemini API `v1beta` confirmed that `text-embedding-004` is **retired (`404 Not Found`)**.
2. Local root `.env` has been updated to `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` (with `GEMINI_MODEL=gemini-2.5-flash` and existing `GEMINI_API_KEY` preserved).
3. Before enabling live Phase 05 in Vercel production/preview, verify **server-only** environment variables in Vercel Project Settings (NEVER `NEXT_PUBLIC_*`):
   - `GEMINI_API_KEY=<server-only-key>`
   - `GEMINI_MODEL=gemini-2.5-flash`
   - `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`
4. Do **not** configure any `GEMINI_*` variable in Expo / Android EAS profiles.

---

## 2. Deployment Sequence (Supabase Dashboard SQL Editor)

1. Confirm Phase 03/04 security baseline checks on `lkegsiijfkvykyyhqmwj` (`docs/sql/PHASE_04_READ_ONLY_SECURITY_INSPECTION.sql`) are complete.
2. Open **Supabase Dashboard -> Project `lkegsiijfkvykyyhqmwj` -> SQL Editor -> New Query**.
3. Verify **pgvector extension support** (included in [`20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L13): `CREATE EXTENSION IF NOT EXISTS vector;`). Note: Phase 05 does **not** alter any Phase 01–04 enum, avoiding `55P04` migration risk.
4. Execute the entire contents of [`supabase/migrations/20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql) cleanly once and confirm `Success`.

---

## 3. Post-Deployment Read-Only Verification & Expected Results

Run [`docs/sql/PHASE_05_READ_ONLY_SECURITY_INSPECTION.sql`](file:///c:/Manish/Civic%20Lens/docs/sql/PHASE_05_READ_ONLY_SECURITY_INSPECTION.sql) (Queries #1–#5):

1. **Query 1**: `pg_extension` shows `extname = 'vector'`; `pg_type` lists all 4 new enums (`ai_recommendation_type`, `ai_review_status`, `ai_processing_status`, `complaint_relationship_type`).
2. **Query 2**: `complaint_embeddings` has `embedding` column of UDT `vector`, HNSW index `idx_complaint_embeddings_hnsw`, plus indexes on `ai_recommendations` and `complaint_relationships`.
3. **Query 3**: All 6 Phase 05 RPCs (`upsert_complaint_embedding`, `search_similar_complaints`, `record_ai_recommendation`, `review_ai_recommendation`, `get_ai_governance_overview`, `upsert_complaint_relationship`) show `is_security_definer = true` and `configured_search_paths` set (`public, extensions` for vector functions; `public` for JSON/audit functions).
4. **Query 4**: All 6 RPCs show `public_can_execute = false`, `anon_can_execute = false`, `authenticated_can_execute = true`.
5. **Query 5**: All 3 tables show `rls_enabled = true` with `SELECT`-only authenticated policies (`complaint_embeddings_select_authorized`, `ai_recommendations_select_authorized`, `complaint_relationships_select_authorized`).

---

## 4. Rollback Guidance (Non-Destructive)

- Additive Phase 05 tables/RPCs do not break Phases 01–04. To revert Phase 05 safely without touching complaints:
  1. `DROP FUNCTION` for the 6 Phase 05 RPCs cleanly.
  2. Keep or drop `complaint_relationships`, `ai_recommendations`, `complaint_embeddings` (and enums) only if no AI audit trail needs retention.

---

## 5. Background AI Execution & Recovery Limitations

- **Vercel / Next.js `after()` Behavior:** Complaint submission (`POST /api/v1/complaints`) schedules parallel embedding and classification via Next.js `after()` with a bounded `~8.2s` worst-case retry budget (`BACKGROUND_AI_RETRY_POLICY`: `2` attempts × `4s` timeout) so it fits within standard Vercel serverless execution windows without assuming a Pro-tier `maxDuration`.
- **Not a Durable Job Queue:** `after()` is tied to the serverless invocation lifecycle and is **not** a durable queue. If a provider outage or platform timeout interrupts background enrichment, the complaint remains safely stored, structured error codes are logged, and an officer/admin can recover the AI insight manually via **Regenerate AI** (`POST /api/v1/ai/recommendations/[id]/regenerate`).
- **Future Hardening:** Automated durable retry queues / background cron workers are future operational hardening and are not part of Phase 05.
