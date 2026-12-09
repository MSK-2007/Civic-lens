# CivicLens — Phase 05 AI Intelligence & pgvector Architecture

- **SDK**: `@google/genai` (`^3.8.0`), strictly server-side inside `@civiclens/shared/ai` and Next.js `/api/v1/ai/*` handlers.
- **Generative Model**: Configured via `GEMINI_MODEL` (default `gemini-2.5-flash`).
- **Embedding Model**: Configured via `GEMINI_EMBEDDING_MODEL` (recommended `gemini-embedding-001`; legacy `text-embedding-004` is retired and rejected cleanly).
- **Verified pgvector Schema**: `vector(768)` using Matryoshka Representation Learning (`outputDimensionality: 768`) + mandatory L2 unit normalization (`unitNorm ≈ 1.0`) + HNSW index (`vector_cosine_ops`).

---

## 1. End-to-End Flow

```text
Citizen / Officer Action (Web or Android)
  -> CivicLensApiClient (/api/v1/ai/* with SSR Cookie or Bearer JWT)
    -> requireAuthenticatedUser() + assertPermission() + Sliding-Window Rate Limit
      -> Load Active Departments / Authorized Complaint (RLS enforced)
        -> GeminiProviderAdapter (@google/genai, AbortSignal 12s, <=3 retries)
          -> Zod Schema + Active Department Check + L2 Unit Normalization
            -> PostgreSQL SECURITY DEFINER RPC (search_similar_complaints / record / review / upsert)
              -> Strict Role Visibility & Department Isolation Inside SQL
```

---

## 2. Confidence & Explainability Contract

- Every AI classification and priority suggestion explicitly carries:
  - `confidence` (`0..1`), `confidenceLabel` (`high >= 0.80`, `moderate >= 0.55`, `low < 0.55`), and `confidenceNote`: _"Model self-assessment for triage assistance only; not a calibrated statistical probability. Human review is required."_
  - `explanation` / `supportingEvidence`: concrete details extracted from the complaint text without inventing emergency facts or trusting urgent keywords alone.
  - `isAdvisoryOnly: true`: enforced both in TypeScript and PostgreSQL — AI suggestions never mutate `complaints.status`, `complaints.department_id`, or `complaints.priority` autonomously.

---

## 3. Semantic Similarity & Related Complaint Classification

- **Duplicate vs. Related Distinction** (server-computed strictly from actual cosine similarity, department match, timestamps, and Haversine GPS distance when both coordinates exist):
  - `potential_duplicate`: cosine similarity `>= 0.85`, same department, and distance `<= 250m` (or GPS not provided).
  - `related_incident`: proximity `<= 500m`, `<= 72h` apart, and similarity `>= 0.65`.
  - `similar_issue`: similarity `>= 0.72` within the same department.
  - `uncertain`: all other semantic matches above threshold.
- Vectors are matched strictly under identical `(embedding_model, embedding_version)` tags (`'v1-768-mrl-l2'`), preventing silent cross-model cosine distortion.

---

## 4. Background Enrichment & Operational Recovery Limitations

- **Execution Model:** Post-submit complaint embedding and classification run in parallel inside Next.js `after()` (Next.js `^16.5.1`) using `BACKGROUND_AI_RETRY_POLICY` (`maxAttempts: 2`, `timeoutMs: 4000`, worst-case `~8.2s`), allowing HTTP `201` to return immediately without hardcoding plan-specific `maxDuration` overrides.
- **Non-Durable Lifecycle:** Next.js `after()` is **not** a durable background job queue. Execution is bounded by the Vercel serverless function lifecycle and does not survive process termination or platform-level timeouts.
- **Recovery Path:** Background embedding/classification failures emit sanitized structured logs (`ai.background_embedding_failed`, `ai.background_classification_failed`, `ai.background_enrichment_failed`) without complaint text or secrets, and may require manual officer/admin **"Regenerate AI"** (`POST /api/v1/ai/recommendations/[id]/regenerate`).
- **Future Hardening:** An automated durable retry queue / cron worker is deferred as future operational hardening and is not an existing Phase 05 feature.
