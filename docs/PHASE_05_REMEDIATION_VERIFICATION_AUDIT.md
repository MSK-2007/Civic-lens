# CivicLens — Phase 05 Remediation Verification Audit

**Project Root:** `C:\Manish\Civic Lens`  
**Audit Date:** 2026-12-09  
**Mode:** STRICT AUDIT ONLY — NO CODE, MIGRATION, ENV, OR REMOTE CHANGES  
**Inputs Reviewed:**

- [`docs/PHASE_05_FINAL_INDEPENDENT_AUDIT.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_FINAL_INDEPENDENT_AUDIT.md)
- [`docs/PHASE_05_REPORT.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_REPORT.md)
- [`docs/PHASE_05_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_DEPLOYMENT_GUIDE.md)
- Remediated source, SQL migration, and regression test files

---

## Executive Verdict

- **Verification Verdict:** **PASS WITH CONDITIONS**
- **Summary:** All six targeted remediations (`H-01`, `H-02`, `M-01`, `M-04`, `L-01`, `L-02`) are genuinely implemented locally and verified by `12/12` tests in [`tests/phase05-ai-and-pgvector.test.ts`](file:///c:/Manish/Civic%20Lens/tests/phase05-ai-and-pgvector.test.ts). No code or `.env` regressions were introduced, and Phase 04 trigger/RBAC/RLS/human-only priority guarantees remain intact.  
  Two non-blocking operational conditions remain for production hardening: (1) adding observability/failure logging + explicit `maxDuration` / shorter background retry bounds for `after()` in `POST /api/v1/complaints`, and (2) completing remote Supabase SQL deployment and live E2E verification.

---

## 1. Detailed Verification of All Six Remediations

### 1. `H-01` — Root `.env` Embedding Model Alignment (`PASS — LOCALLY VERIFIED`)

- **Verified State:** Root `.env` now sets `GEMINI_MODEL=gemini-2.5-flash` and `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` (verified without printing secret values).
- **Consistency:** Matches [`.env.example`](file:///c:/Manish/Civic%20Lens/.env.example#L106-L113), [`packages/validation/src/env.ts`](file:///c:/Manish/Civic%20Lens/packages/validation/src/env.ts#L53-L54), [`packages/shared/src/ai/types.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/types.ts#L11-L14), and [`docs/PHASE_05_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_DEPLOYMENT_GUIDE.md#L13-L20).
- **Remaining Production Condition:** Vercel Production/Preview environment variables (`GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`) must still be verified/set in Vercel before live production use.

---

### 2. `H-02` — `next/server` `after()` in `POST /api/v1/complaints` (`PASS WITH CONDITIONS`)

- **Files Verified:** [`apps/web/src/app/api/v1/complaints/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/complaints/route.ts#L1), [`#L24-L39`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/complaints/route.ts#L24-L39), [`#L117-L166`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/complaints/route.ts#L117-L166); [`apps/web/package.json`](file:///c:/Manish/Civic%20Lens/apps/web/package.json#L24).
- **Checks Confirmed:**
  1. **Next.js / Vercel Compatibility:** Installed Next.js is `^16.5.1`, which stably supports `after()` from `'next/server'` and integrates with Vercel's post-response `waitUntil` lifecycle.
  2. **Valid Request Context:** `scheduleBackgroundAiEnrichment(...)` calls `after(runSafe)` synchronously inside the `POST` handler (`#L123`) while Next.js's request `AsyncLocalStorage` scope is active, prior to returning `{ status: 201 }`.
  3. **Non-Blocking HTTP `201`:** Neither `generateAndPersistComplaintEmbedding` nor `runClassificationWithPersistence` is `await`ed by `POST`. Both execute in parallel (`Promise.allSettled`) after `201` is returned with `aiEmbeddingStatus: 'pending' | 'unconfigured'`.
  4. **Detached Fallback Scope:** The `try { after(runSafe); } catch { void runSafe(); }` block (`#L33-L38`) is strictly a fallback for non-request test runners (Vitest). On serverless runtimes without Next.js request context, a bare detached Promise would **not** be reliable; however, inside Next.js App Router route handlers `after()` always has request context.
- **Conditions / Remaining Gaps Identified:**
  1. **Silent `catch` in `runSafe()` & Unlogged Classification Failure:** `runSafe()` (`#L25-L31`) catches unexpected errors silently (`catch { }`) without `logApiEvent('warn', ...)`. While `generateAndPersistComplaintEmbedding` persists `status = 'failed'` rows to `complaint_embeddings`, a failure inside `runClassificationWithPersistence` inside `Promise.allSettled` is neither logged nor persisted.
  2. **Vercel Function Duration vs. Retry Budget:** Neither `route.ts` nor any `vercel.json` (absent at root and `apps/web/`) configures `maxDuration`. With `DEFAULT_AI_RETRY_POLICY` (`3` attempts × `12s` timeout + exponential backoff ≈ `38s` even in parallel), a slow/failing Gemini call on a `10s–15s` default serverless timeout could still be cut off mid-retry during `after()`.
  3. **No Durable Automated Retry Queue:** If background `after()` enrichment fails or times out, recovery relies on manual officer/admin **"Regenerate AI"** (`POST /api/v1/ai/recommendations/[id]/regenerate`) rather than an automated dead-letter/cron retry queue.

---

### 3. `M-01` — `review_ai_recommendation()` Guards (`PASS — STATICALLY VERIFIED`)

- **File Verified:** [`supabase/migrations/20261209000500_phase05_ai_pgvector.sql`](file:///c:/Manish/Civic%20Lens/supabase/migrations/20261209000500_phase05_ai_pgvector.sql#L590-L739).
- **Checks Confirmed:**
  1. **Resolved Complaint Lock (`#L655-L657`):** Rejects `COALESCE(p_apply_priority, false) AND p_decision IN ('accepted', 'overridden') AND v_complaint.status = 'Resolved'` with `RAISE EXCEPTION 'Forbidden: cannot apply AI priority changes to a Resolved complaint.'`.
  2. **Repeated In-Place Review Rejection (`#L639-L641`):** Rejects `v_rec.review_status <> 'pending'` after acquiring `FOR UPDATE`, preventing silent overwriting of `reviewed_by`, `reviewed_at`, `review_status`, and `override_reason`.
  3. **Regeneration Compatibility:** `POST /api/v1/ai/recommendations/[id]/regenerate` invokes `record_ai_recommendation()`, which inserts a **new** row defaulting to `review_status = 'pending'`. Thus, legitimate AI regeneration and fresh human review remain fully functional while `admin_audit_logs` (`#L714-L735`) preserves immutable review history.

---

### 4. `M-04` — Supabase Query Error Handling (`PASS WITH MINOR NOTE`)

- **Files Verified:** [`apps/web/src/app/api/v1/ai/recommendations/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/ai/recommendations/route.ts#L83-L101), [`#L179-L190`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/ai/recommendations/route.ts#L179-L190); [`apps/web/src/lib/api-handler.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/lib/api-handler.ts#L85-L102).
- **Confirmed:** Single-complaint branch (`?complaintId=...`) now explicitly checks `recRes.error`, `embedRes.error`, and `relRes.error` and throws `AppApiError('INTERNAL_ERROR', ...)`, which `withApiHandler` catches, logs via `api.request.app_error`, and returns as a sanitized HTTP `500` JSON envelope with `X-Request-Id`.
- **Minor Note:** On the queue-wide branch (`#L185-L190`), the secondary enrichment lookup (`supabase.from('complaints').select(...).in('id', complaintIds)`) still ignores `.error` (`const { data: complaintRows } = ...`); primary `ai_recommendations` query errors (`#L179-L181`) are handled.

---

### 5. `L-01` & `L-02` — Cleanup & Relationship Error Logging (`PASS`)

- **`L-01` ([`packages/shared/src/ai/gemini-adapter.ts`](file:///c:/Manish/Civic%20Lens/packages/shared/src/ai/gemini-adapter.ts#L263-L268)):** `isConfigured()` cleanly returns `true` when `this.customTransport` is supplied and otherwise validates `Boolean(this.apiKey && !PLACEHOLDER_KEY_PATTERN.test(this.apiKey))`.
- **`L-02` ([`apps/web/src/app/api/v1/ai/duplicates/route.ts`](file:///c:/Manish/Civic%20Lens/apps/web/src/app/api/v1/ai/duplicates/route.ts#L83-L109)):** Awaits `supabase.rpc('upsert_complaint_relationship', ...)` and logs `{ error: relError }` via `logApiEvent('warn', 'ai.relationship.persist_failed', ...)` rather than swallowing errors with `.catch(() => undefined)`.

---

### 6. Phase 04 Trigger Compatibility, RBAC, RLS & Human-Only Priority

- **Confirmed Intact:** `review_ai_recommendation()` sets `app.complaint_rpc_active = 'true'` locally immediately before `UPDATE public.complaints SET priority = ...` and resets `'false'` immediately afterward (`#L681-L687`), matching Phase 04's `protect_complaint_fields_on_update()` trigger guard. No autonomous AI mutation path exists anywhere in Phase 05 SQL or API handlers.

---

### 7. Regression Test Quality & Observed Run Results

- **Test Inspection ([`tests/phase05-ai-and-pgvector.test.ts`](file:///c:/Manish/Civic%20Lens/tests/phase05-ai-and-pgvector.test.ts#L765-L988)):**
  - `H-01 & L-01`, `H-02` (asserting `< 200ms` HTTP `201` return despite a `350ms` mocked transport delay), `M-04` (asserting `500 INTERNAL_ERROR` propagation), and `L-02` (asserting `logApiEvent` warn invocation) are genuine **behavioral tests**, not source-string assertions.
  - `M-01` (`#L866-L875`) is a **static SQL text assertion** against the migration file (`fs.readFileSync`); it verifies DDL presence locally but does not execute PostgreSQL.
- **Fresh Audit Test Execution:** `pnpm vitest run tests/phase05-ai-and-pgvector.test.ts` exited `0` (**`1` test file, `12/12` tests passed**; provider SDK and Supabase RPCs mocked).

---

## 2. Local vs. Live Boundary & Remaining Blockers

| Boundary                                                                 |         Status          | Notes                                                                                                                                                       |
| :----------------------------------------------------------------------- | :---------------------: | :---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Local Adapter, Route & Validation Behavior**                           |  **VERIFIED LOCALLY**   | All 6 fixes verified (`12/12` Phase 05 tests passing with mocked provider/Supabase).                                                                        |
| **Remote Supabase Migration (`20261209000500_phase05_ai_pgvector.sql`)** |    **NOT DEPLOYED**     | SQL changes (including `M-01`) must be applied via [`docs/PHASE_05_DEPLOYMENT_GUIDE.md`](file:///c:/Manish/Civic%20Lens/docs/PHASE_05_DEPLOYMENT_GUIDE.md). |
| **Vercel Production Env & `maxDuration`**                                | **PENDING DEPLOYMENT**  | Confirm `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` in Vercel; optionally add `maxDuration` / `logApiEvent` in `runSafe()` (`H-02`).                      |
| **Live PostgreSQL RLS, `after()` Lifecycle & Gemini E2E**                | **UNVERIFIED REMOTELY** | Deferred to the post-deployment live E2E campaign.                                                                                                          |
