# CivicLens — Phase 05 Independent Security & Deployment Readiness Audit

**Project Root:** `C:\Manish\Civic Lens`  
**Audit Date:** 2026-12-09  
**Mode:** AUDIT ONLY — NO CODE, MIGRATION, ENV, OR REMOTE CHANGES  
**Target Migration:** [`supabase/migrations/20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql)  
**Target Deployment Guide:** [`docs/PHASE_05_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_DEPLOYMENT_GUIDE.md)

---

## Executive Verdict

- **Security & Readiness Verdict:** **PASS WITH CONDITIONS**
- **Deployment Recommendation:** **CONDITIONAL — SAFE TO DEPLOY ONLY AFTER RESOLVING `H-01` (ENV ALIGNMENT)**  
  Phase 05 has strong architectural, SQL, and server-side security fundamentals: zero client-side Gemini API key exposure, strict `SECURITY DEFINER` RPCs with `SET search_path = public, extensions`, `REVOKE ALL` from `PUBLIC`/`anon`, RLS `SELECT`-only isolation with zero direct client DML policies, `768`-dimension L2-normalized MRL embeddings matched by `(embedding_model, embedding_version)`, prompt-injection delimiter isolation + Zod schema validation, and non-autonomous AI guarantees (`complaints.priority` only changes on explicit human `review_ai_recommendation` with Phase 04's `app.complaint_rpc_active = 'true'` trigger guard immediately reset to `'false'`).  
  However, **before live AI/embedding operations or production deployment**, **`H-01` MUST be fixed**: the root `.env` currently configures the retired `GEMINI_EMBEDDING_MODEL=text-embedding-004`, which the Phase 05 adapter explicitly rejects (`RETIRED_EMBEDDING_MODELS`), causing every local embedding generation, duplicate check, and related-issue search to fail until updated to `gemini-embedding-001`. **`H-02`** (synchronous double-AI latency inside `POST /api/v1/complaints`) should also be addressed or verified against Vercel function timeouts before heavy traffic.

---

## 1. Findings Summary by Severity

### Critical Findings

**None identified.** No critical SQL injection, privilege escalation, RLS bypass, client-side secret leak, or autonomous AI complaint mutation vulnerability was found in the inspected Phase 05 implementation.

---

### High-Risk Findings

#### `H-01` — Root `.env` Still Configures Retired `GEMINI_EMBEDDING_MODEL=text-embedding-004`

- **References:**
  - Root `.env` (`GEMINI_EMBEDDING_MODEL=text-embedding-004` observed; secret values not printed)
  - [`.env.example`](file:///c:/Manish/Civic%20Lens/.env.example#L108-L113) (`GEMINI_EMBEDDING_MODEL=gemini-embedding-001`)
  - [`packages/validation/src/env.ts`](file:///c:/Manish/Civic%20Lens/packages/validation/src/env.ts#L53-L54) (defaults `gemini-2.5-flash` / `gemini-embedding-001`)
  - [`packages/shared/src/ai/types.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/types.ts#L11-L14) (`VERIFIED_EMBEDDING_MODEL_DEFAULT = 'gemini-embedding-001'`, `RETIRED_EMBEDDING_MODELS = ['text-embedding-004']`)
  - [`packages/shared/src/ai/gemini-adapter.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/gemini-adapter.ts#L270-L273), [`#L481-L487`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/gemini-adapter.ts#L481-L487)
  - [`docs/PHASE_05_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_DEPLOYMENT_GUIDE.md#L7-L11)
- **Impact:** `GeminiProviderAdapter.isEmbeddingModelCompatible()` returns `false` and `generateEmbedding()` throws `AI_PROVIDER_ERROR` when `GEMINI_EMBEDDING_MODEL` is `text-embedding-004`. Every embedding upsert on complaint creation, duplicate check (`POST /api/v1/ai/duplicates`), related-complaint search (`POST /api/v1/ai/related`), and embedding refresh fails locally and records `status = 'failed'` rows into `complaint_embeddings` until `.env` (and Vercel env vars) match `gemini-embedding-001`.
- **Required Remediation:** Update `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` in root `.env` and confirm Vercel Production/Preview environment variables use `GEMINI_MODEL=gemini-2.5-flash` and `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` prior to enabling Phase 05 in production.

#### `H-02` — Sequential Awaited Gemini Calls in `POST /api/v1/complaints` Can Exceed Serverless Timeouts Under Provider Degradation

- **References:**
  - [`apps/web/src/app/api/v1/complaints/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/complaints/route.ts#L101-L139)
  - [`packages/shared/src/ai/resilience.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/resilience.ts#L37-L42) (`DEFAULT_AI_RETRY_POLICY`: `maxAttempts: 3`, `timeoutMs: 12000`, backoff up to `2000ms`)
- **Impact:** After `create_complaint_with_history` commits, `POST /api/v1/complaints` sequentially `await`s both `generateAndPersistComplaintEmbedding(...)` and `runClassificationWithPersistence(...)` before returning HTTP `201`. Although `try/catch` prevents AI exceptions from failing complaint creation, transient Gemini timeouts or `429`/`5xx` retries across two sequential calls can block the HTTP response for up to ~`76s`, risking Vercel/proxy/mobile client HTTP timeouts and duplicate citizen submissions.
- **Required Remediation:** Run post-submit AI enrichment with a short single-attempt timeout (e.g. `maxAttempts: 1, timeoutMs: 3500`) or offload it via Next.js `after()` / background worker so `POST /api/v1/complaints` returns `201` promptly.

---

### Medium-Risk Findings

#### `M-01` — `review_ai_recommendation()` Permits Priority Changes on `'Resolved'` Complaints and In-Place Re-Review

- **References:**
  - [`supabase/migrations/20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L590-L731) (`#L622-L704`)
- **Impact:** Unlike Phase 04's `escalate_complaint()` (which blocks priority changes when `status = 'Resolved'`), `review_ai_recommendation()` updates `complaints.priority` when `p_apply_priority = true` without checking `v_complaint.status <> 'Resolved'`. Additionally, it allows an already-reviewed recommendation to be reviewed again in place (though `admin_audit_logs` retains an append-only record of each review).
- **Required Remediation:** Reject `p_apply_priority = true` when `v_complaint.status = 'Resolved'` inside `review_ai_recommendation()`, and consider enforcing `v_rec.review_status = 'pending'` unless using regeneration.

#### `M-02` — Process-Local Rate Limiter Is Not Shared Across Serverless Instances

- **References:**
  - [`packages/shared/src/ai/rate-limiter.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/rate-limiter.ts#L7-L65)
  - [`apps/web/src/lib/ai-server.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/ai-server.ts#L34-L48)
- **Impact:** `RATE_LIMIT_BUCKETS` is an in-memory `Map` (`MAX_BUCKETS = 2000`). Across distributed Vercel serverless invocations, an authenticated user can exceed the `20–40 req/min` per-actor limit.
- **Required Remediation:** Acceptable for baseline launch, but replace or back with a distributed store (Redis/KV or PostgreSQL token bucket) before high-concurrency production scale.

#### `M-03` — Unqualified `vector` Type References in Migration DDL Assume `extensions` Is on the Migration Session `search_path`

- **References:**
  - [`supabase/migrations/20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L12), [`#L73`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L73), [`#L254`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L254), [`#L371`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L371), [`#L984-L990`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L984-L990)
- **Impact:** All 6 RPCs declare `SET search_path = public, extensions` at runtime, and Supabase SQL Editor defaults include `extensions`, so SQL Editor execution is expected to succeed. However, executing the file in a session restricted to `search_path = public` when `vector` resides in `extensions` would fail DDL parsing.
- **Required Remediation:** Ensure SQL Editor / migration session includes `extensions` on `search_path` (or verify `pgvector` schema during deployment).

#### `M-04` — `GET /api/v1/ai/recommendations?complaintId=...` Does Not Check PostgREST Query Errors

- **References:**
  - [`apps/web/src/app/api/v1/ai/recommendations/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/ai/recommendations/route.ts#L53-L86)
- **Impact:** `recRes.error`, `embedRes.error`, and `relRes.error` are not inspected; a missing table or database error would silently return empty recommendations instead of an explicit error response.
- **Required Remediation:** Check and throw on `recRes.error` / `embedRes.error` / `relRes.error`.

---

### Low-Risk Findings

#### `L-01` — Dead Boolean Expression in `GeminiProviderAdapter.isConfigured()`

- **References:** [`packages/shared/src/ai/gemini-adapter.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/gemini-adapter.ts#L263-L268) (`return Boolean(...) || true;` when `this.customTransport` is set). Clean up to `return true;` when convenient; no production security impact (`customTransport` is test-only).

#### `L-02` — Ignored `upsert_complaint_relationship` RPC Errors on `persistCandidates`

- **References:** [`apps/web/src/app/api/v1/ai/duplicates/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/ai/duplicates/route.ts#L88-L102). `supabase.rpc(...)` resolves with `{ error }` rather than rejecting; `.catch(() => undefined)` does not surface SQL errors. Log `{ error }` cleanly on failure.

#### `L-03` — Live Remote DB & Provider End-to-End Integration Remains Unverified

- **References:** [`docs/PHASE_05_REPORT.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_REPORT.md#L11-L17), [`tests/phase05-ai-and-pgvector.test.ts`](file:///c:/Manish/Civic%20Lens/tests/phase05-ai-and-pgvector.test.ts#L188-L200), [`#L713-L761`](file:///c:/Manish/Civic%20Lens/tests/phase05-ai-and-pgvector.test.ts#L713-L761). All Phase 05 automated tests use mocked Gemini transport and mocked Supabase RPCs; live SQL migration execution, remote RLS enforcement, HNSW query performance, and end-to-end provider calls must be verified in the post-deployment E2E campaign.

---

## 2. Verification Matrix (All 20 Audit Items + Special Attention)

|  #  | Audit Check                                                                             |         Status         | Evidence & Exact References                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| :-: | :-------------------------------------------------------------------------------------- | :--------------------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  1  | Complete Phase 05 SQL migration                                                         | **PASS (WITH `M-03`)** | [`20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L1-L1006): idempotent `DO $$` enum creation (`L14-L62`), `IF NOT EXISTS` tables/indexes (`L67-L179`).                                                                                                                                                                                                                                                                                                                                                                     |
|  2  | 6 `SECURITY DEFINER` RPCs (`search_path`, ownership, grants)                            |        **PASS**        | All 6 RPCs declare `SECURITY DEFINER SET search_path = public, extensions` (`L260-L261`, `L380-L381`, `L501-L502`, `L596-L597`, `L740-L741`, `L856-L857`) and `REVOKE ALL ... FROM PUBLIC/anon` + `GRANT EXECUTE ... TO authenticated` (`L984-L1006`).                                                                                                                                                                                                                                                                                                                                                         |
|  3  | RLS policies on `complaint_embeddings`, `ai_recommendations`, `complaint_relationships` |        **PASS**        | RLS enabled on all 3 tables (`L184-L186`); `SELECT`-only policies (`L188-L243`); zero direct `INSERT`/`UPDATE`/`DELETE` client policies — all writes go through authorized RPCs.                                                                                                                                                                                                                                                                                                                                                                                                                               |
|  4  | Citizen isolation for embeddings & recommendations                                      |        **PASS**        | `complaint_embeddings_select_authorized` (`L188-L198`) restricts citizens to `c.reporter_id = auth.uid()`. `ai_recommendations_select_authorized` (`L200-L213`) restricts citizens to own complaint's `ready` `classification` records only (`review` & `priority` & failed records hidden from citizens). `search_similar_complaints` (`L444-L454`) restricts citizens strictly to `c.reporter_id = v_actor.id`.                                                                                                                                                                                              |
|  5  | Officer cross-department search/access blocked                                          |        **PASS**        | `search_similar_complaints` (`L447-L448`) enforces `public.is_active_department_officer(c.department_id)` for officers. `record_ai_recommendation`, `review_ai_recommendation`, and `upsert_complaint_relationship` verify `is_active_department_officer(v_complaint.department_id)` across source and target complaints.                                                                                                                                                                                                                                                                                      |
|  6  | Administrator access restricted to active authenticated admins                          |        **PASS**        | `get_ai_governance_overview()` (`L749-L759`) checks `auth.uid() IS NOT NULL` and `profiles` `is_active = true AND role = 'administrator'`. API `GET /api/v1/ai/recommendations?overview=true` enforces `assertPermission(authContext, 'admin:portal')` (`route.ts#L34-L38`).                                                                                                                                                                                                                                                                                                                                   |
|  7  | Model & version compatibility in similarity search                                      |        **PASS**        | `search_similar_complaints` (`L456-L457`) filters `e.embedding_model = trim(p_embedding_model)` and `e.embedding_version = trim(COALESCE(p_embedding_version, 'v1-768-mrl-l2'))`.                                                                                                                                                                                                                                                                                                                                                                                                                              |
|  8  | Embedding generation, L2 normalization, 768 dims, HNSW index                            |        **PASS**        | `embedding vector(768)` (`L73`), HNSW partial index `USING hnsw (embedding vector_cosine_ops) WHERE status = 'ready' AND embedding IS NOT NULL` (`L86-L89`). [`l2NormalizeVector()`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/resilience.ts#L147-L187) enforces exact 768 finite dimensions and normalizes to unit norm (`unitNorm ≈ 1.0`).                                                                                                                                                                                                                                                       |
|  9  | Concurrent embedding generation safety                                                  |        **PASS**        | `upsert_complaint_embedding` (`L282-L353`) acquires `FOR UPDATE` row lock on `complaints` and uses `ON CONFLICT (complaint_id) DO UPDATE` (`complaint_id` `UNIQUE` constraint at `L69`).                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 10  | Gemini prompt-injection protection & output validation                                  |        **PASS**        | [`prompts.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/prompts.ts#L3-L138) strips `<\/?untrusted_complaint_content>` tags & null bytes, isolates untrusted text inside `<untrusted_complaint_content>`, forces `requiresHumanReview=true` when injection is detected (`gemini-adapter.ts#L390-L395`, `#L457-L462`), and validates JSON responses with strict Zod schemas + active department category verification (`gemini-adapter.ts#L382-L404`).                                                                                                                                              |
| 11  | Rate limiting, timeout handling, retry limits                                           | **PASS (WITH `M-02`)** | [`resilience.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/resilience.ts#L37-L113) bounds timeouts to `12000ms` via `AbortSignal` and retries strictly retryable errors (`429`/`5xx`/timeout) up to `3` attempts. Per-actor sliding-window limiter (`20/30/40 req/min`) enforced in [`ai-server.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/ai-server.ts#L34-L48) (in-memory only: `M-02`).                                                                                                                                                                                              |
| 12  | No autonomous AI mutation of priority, status, assignment, or resolution                |        **PASS**        | AI RPCs (`upsert_complaint_embedding`, `record_ai_recommendation`, `search_similar_complaints`, `upsert_complaint_relationship`) never update `complaints`. Only human-triggered `review_ai_recommendation` (`L659-L704`) can update `complaints.priority` when `p_apply_priority = true`, and never alters `status`, `current_assignee_id`, `department_id`, or `resolved_at`.                                                                                                                                                                                                                                |
| 13  | Human recommendation review & override authorization                                    | **PASS (WITH `M-01`)** | `review_ai_recommendation` (`L608-L657`) requires active `administrator` or active `department_officer` of `v_complaint.department_id`, requires `>= 5` char `override_reason` for `rejected`/`overridden`, and requires explicit `override_priority` when overriding + applying priority. (`M-01`: missing `'Resolved'` guard).                                                                                                                                                                                                                                                                               |
| 14  | Recommendation & audit record immutability                                              |        **PASS**        | Zero client `UPDATE`/`DELETE` RLS policies on `ai_recommendations` or `complaint_relationships`. `review_ai_recommendation` (`L683-L725`) inserts immutable `complaint_status_history` and `admin_audit_logs` records (with `actor_id`, `before_state`, `after_state`, `reason`).                                                                                                                                                                                                                                                                                                                              |
| 15  | Web & Android integration points                                                        |        **PASS**        | Web: [`AiIntelligencePanels.tsx`](file:///c:/Manish/Civic%20Lens/apps/web/src/components/AiIntelligencePanels.tsx), [`AdminAiConsole.tsx`](file:///c:/Manish/Civic%20Lens/apps/web/src/components/AdminAiConsole.tsx). Android: [`submit.tsx`](file:///c:/Manish/Civic%20Lens/apps/android/app/%28tabs%29/submit.tsx#L49-L100), [`complaints/[id].tsx`](file:///c:/Manish/Civic%20Lens/apps/android/app/complaints/%5Bid%5D.tsx#L160-L200), [`#L520-L620`](file:///c:/Manish/Civic%20Lens/apps/android/app/complaints/%5Bid%5D.tsx#L520-L620). All calls route through authenticated `/api/v1/ai/*` endpoints. |
| 16  | Gemini API key never exposed in client bundles                                          |        **PASS**        | `assertAIServerContext()` throws `AI_SERVER_ONLY` if `typeof window !== 'undefined'` (`resilience.ts#L44-L52`). Scan of `apps/web/src/components` and `apps/android` returned **0 matches** for `GEMINI_API_KEY` or `@google/genai`. `.env.example` keeps `GEMINI_API_KEY` strictly server-only without `NEXT_PUBLIC_` or `EXPO_PUBLIC_` prefixes.                                                                                                                                                                                                                                                             |
| 17  | Phase 04 compatibility (`priority` & escalation protections)                            |        **PASS**        | Phase 04 [`protect_complaint_fields_on_update()`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000400_phase04_operational_queues_sla.sql#L148-L177) allows `priority` updates when `current_user NOT IN ('anon', 'authenticated') AND current_setting('app.complaint_rpc_active', true) = 'true'`. Phase 05 `review_ai_recommendation` (`L667-L679`) executes as `SECURITY DEFINER`, sets `'true'` locally, updates `complaints.priority`, and resets `'false'` immediately afterward.                                                                                                           |
| 18  | Citizen complaint submission continues if Gemini/pgvector fails                         | **PASS (WITH `H-02`)** | [`apps/web/src/app/api/v1/complaints/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/complaints/route.ts#L101-L139) wraps embedding + classification in `try/catch`, returning `201` even if AI fails (`H-02`: sequential timeout/retry duration risk).                                                                                                                                                                                                                                                                                                                                      |
| 19  | Deployment guide, migration order & transaction safety                                  |        **PASS**        | [`docs/PHASE_05_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_DEPLOYMENT_GUIDE.md#L1-L49) correctly sequences env updates -> Phase 04 prerequisite -> Phase 05 SQL migration -> read-only verification -> Web/Android deploy. All 4 new Phase 05 enums are created safely inside `DO $$ ... EXCEPTION WHEN duplicate_object THEN NULL; END $$;` blocks without any same-transaction `ALTER TYPE ADD VALUE` hazards.                                                                                                                                                                       |
| 20  | Config consistency across `.env`, `.env.example`, docs, code & DB                       |   **FAIL (`H-01`)**    | `@google/genai` (`^3.8.0` in [`packages/shared/package.json`](file:///c:/Manish/Civic%20Lens/packages/shared/package.json#L44)), `gemini-2.5-flash`, `gemini-embedding-001`, `768` dims, and L2 normalization match across `.env.example`, `packages/validation/src/env.ts`, `packages/shared/src/ai/*`, and `PHASE_05_DEPLOYMENT_GUIDE.md`. **HOWEVER**, root `.env` still has `GEMINI_EMBEDDING_MODEL=text-embedding-004`.                                                                                                                                                                                   |

---

## 3. Deployment Blockers & Pre-Deployment Checklist

1. **Mandatory Blocker (`H-01`):** Update `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` in root `.env` and ensure Vercel Production & Preview environment variables define:
   - `GEMINI_API_KEY` (server-only, never `NEXT_PUBLIC_`/`EXPO_PUBLIC_`)
   - `GEMINI_MODEL=gemini-2.5-flash`
   - `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`
2. **Pre-Deployment Prerequisite:** Confirm Phase 04 migration (`20261209000400_phase04_operational_queues_sla.sql`) and `vector` extension are present on remote Supabase `lkegsiijfkvykyyhqmwj`, then run [`20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql) in Supabase SQL Editor and run the post-deployment read-only checks in [`docs/PHASE_05_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_DEPLOYMENT_GUIDE.md#L33-L41).
3. **Recommended Before High-Traffic Production (`H-02`, `M-01`, `M-04`):** Bound `POST /api/v1/complaints` AI timeout/retries or offload asynchronously (`H-02`), guard `review_ai_recommendation` against modifying priority on `'Resolved'` complaints (`M-01`), and check query errors in `GET /api/v1/ai/recommendations` (`M-04`).

---

## 4. Final Recommendation

**Is Phase 05 safe to deploy?**  
**Conditional YES — ONLY after resolving `H-01` (`GEMINI_EMBEDDING_MODEL=gemini-embedding-001` in `.env` and Vercel env vars) and following the exact order in [`docs/PHASE_05_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_DEPLOYMENT_GUIDE.md).** Once deployed, complete live E2E verification against remote Supabase and Gemini before declaring Phase 05 production-verified.
