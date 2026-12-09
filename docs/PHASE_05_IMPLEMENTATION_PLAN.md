# CivicLens — Phase 05 Implementation Plan (AI Intelligence & Semantic Analysis)

- **Project Root**: `C:\Manish\Civic Lens`
- **Target Phase**: Phase 05 — AI Intelligence, Gemini Structured Classification/Priority & pgvector Semantic Search
- **Execution Mode**: Local implementation, verification, and documentation only (remote DB & Vercel/GitHub untouched).

---

## 1. Architecture Audit Baseline & Verified Findings

1. **Reusable Foundations Already Present**:
   - `packages/shared/src/ai/` (`GeminiProviderAdapter`, `AIError`, `executeWithRetry`, `parseStructuredClassificationOutput`, server context guards).
   - Root `.env` pipeline via `tooling/scripts/load-root-env.cjs` and `packages/validation/src/env.ts` (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`).
   - Existing `app.complaint_rpc_active = 'true'` trigger guard on `public.complaints` (`20261209000400_phase04_operational_queues_sla.sql`).
2. **Verified Live Gemini API Model Compatibility Finding**:
   - Installed official SDK: `@google/genai` (`^3.8.0`) inside `@civiclens/shared`.
   - Generative model `gemini-2.5-flash` is active (`generateContent`).
   - Legacy `text-embedding-004` returns **`404 Not Found`** on Gemini API `v1beta`.
   - Replacement model **`gemini-embedding-001`** is active, generating `3072` dimensions natively and **`768` dimensions** when passed `outputDimensionality: 768` via Matryoshka Representation Learning (MRL), with non-unit magnitude (`L2=0.5856`), requiring server-side L2 unit normalization prior to `vector(768)` HNSW cosine indexing.

---

## 2. Implemented Scope

1. **Database Migration (`supabase/migrations/20261209000500_phase05_ai_pgvector.sql`)**:
   - `vector` extension + 4 enums (`ai_recommendation_type`, `ai_review_status`, `ai_processing_status`, `complaint_relationship_type`).
   - `public.complaint_embeddings` (`vector(768)` + HNSW `vector_cosine_ops` + SHA-256 `content_hash` + failure/attempt tracking, PII-free).
   - `public.ai_recommendations` (classification & priority suggestions, model ID, confidence contract fields, human review state & override reason).
   - `public.complaint_relationships` (`potential_duplicate`, `related_incident`, `similar_issue`, `uncertain` — never auto-merged).
   - 6 `SECURITY DEFINER` RPCs (`upsert_complaint_embedding`, `search_similar_complaints`, `record_ai_recommendation`, `review_ai_recommendation`, `get_ai_governance_overview`, `upsert_complaint_relationship`) with strict RLS & `REVOKE ALL FROM PUBLIC, anon`.
2. **Server-Side AI Orchestration (`packages/shared/src/ai/*`, `apps/web/src/lib/ai-server.ts`)**:
   - `@google/genai` structured JSON schema enforcement (`responseMimeType: 'application/json'`, `responseSchema`), Zod output validation, XML delimiter prompt-injection neutralization, server rate limiting, bounded timeout (`12s`) & retries (`<= 3`), MRL 768-dim L2 normalization, and explicit `AI_NOT_CONFIGURED` / retired-model error surfacing.
3. **API & Client Integration (`packages/api-client`, `apps/web/src/app/api/v1/ai/*`)**:
   - Implemented `classify`, `priority`, `duplicates`, `related`, `recommendations`, `recommendations/[id]/review`, `recommendations/[id]/regenerate`, `relationships`, plus non-blocking post-submission enrichment on `POST /api/v1/complaints`.
4. **Swiss Web & Android UI Parity**:
   - Citizen AI pre-check (department suggestion + citizen-scoped duplicate check + non-blocking submit).
   - Officer/Admin complaint AI triage workbench (`Accept`, `Reject`, `Override`, `Regenerate`, semantic links).
   - Admin AI Governance Console at `/admin/ai`.
