-- =============================================================================
-- CivicLens Phase 05: AI Intelligence, pgvector Embeddings & Semantic Review
-- Preserves all Phase 01, Phase 02, Phase 03, and Phase 04 tables, triggers,
-- constraints, and RLS policies. Safe, additive, and idempotent migration.
-- Verified model dimension: gemini-embedding-001 with MRL outputDimensionality=768
-- + L2 unit normalization -> vector(768) with HNSW cosine similarity index.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enable pgvector Extension & Domain Enums
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS vector;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_recommendation_type') THEN
    CREATE TYPE public.ai_recommendation_type AS ENUM (
      'classification',
      'priority',
      'duplicate_review'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_review_status') THEN
    CREATE TYPE public.ai_review_status AS ENUM (
      'pending',
      'accepted',
      'rejected',
      'overridden'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ai_processing_status') THEN
    CREATE TYPE public.ai_processing_status AS ENUM (
      'ready',
      'pending',
      'failed'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'complaint_relationship_type') THEN
    CREATE TYPE public.complaint_relationship_type AS ENUM (
      'potential_duplicate',
      'related_incident',
      'similar_issue',
      'uncertain'
    );
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 2. Isolated Semantic Embedding Storage (pgvector 768-dim, PII-Free Metadata)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.complaint_embeddings (
  complaint_id uuid PRIMARY KEY REFERENCES public.complaints (id) ON DELETE CASCADE,
  embedding_model text NOT NULL CHECK (char_length(trim(embedding_model)) BETWEEN 2 AND 120),
  embedding_version text NOT NULL DEFAULT 'v1-768-mrl-l2' CHECK (char_length(trim(embedding_version)) BETWEEN 2 AND 64),
  dimensions integer NOT NULL DEFAULT 768 CHECK (dimensions = 768),
  content_hash text NOT NULL CHECK (char_length(trim(content_hash)) BETWEEN 16 AND 128),
  embedding vector(768),
  status public.ai_processing_status NOT NULL DEFAULT 'ready',
  attempt_count integer NOT NULL DEFAULT 1 CHECK (attempt_count BETWEEN 1 AND 10),
  last_error text CHECK (last_error IS NULL OR char_length(trim(last_error)) <= 500),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_complaint_embeddings_ready_vector CHECK (
    (status = 'ready' AND embedding IS NOT NULL)
    OR (status <> 'ready')
  )
);

CREATE INDEX IF NOT EXISTS idx_complaint_embeddings_hnsw
  ON public.complaint_embeddings
  USING hnsw (embedding vector_cosine_ops)
  WHERE status = 'ready' AND embedding IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_complaint_embeddings_model_status
  ON public.complaint_embeddings (embedding_model, embedding_version, status);

CREATE INDEX IF NOT EXISTS idx_complaint_embeddings_status_updated
  ON public.complaint_embeddings (status, updated_at DESC);

DROP TRIGGER IF EXISTS trg_complaint_embeddings_updated_at ON public.complaint_embeddings;
CREATE TRIGGER trg_complaint_embeddings_updated_at
  BEFORE UPDATE ON public.complaint_embeddings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Auditable AI Recommendations & Human Review Decisions
-- Never stores API keys, raw prompts, or hidden reasoning.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints (id) ON DELETE CASCADE,
  recommendation_type public.ai_recommendation_type NOT NULL,
  model_identifier text NOT NULL CHECK (char_length(trim(model_identifier)) BETWEEN 2 AND 120),
  prompt_version text NOT NULL DEFAULT 'v1' CHECK (char_length(trim(prompt_version)) BETWEEN 1 AND 32),
  status public.ai_processing_status NOT NULL DEFAULT 'ready',
  suggested_category public.department_category,
  suggested_department_id uuid REFERENCES public.departments (id) ON DELETE SET NULL,
  suggested_priority public.complaint_priority,
  priority_score numeric(5, 2) CHECK (priority_score IS NULL OR (priority_score >= 0 AND priority_score <= 100)),
  confidence numeric(4, 3) CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  confidence_label text CHECK (confidence_label IS NULL OR confidence_label IN ('high', 'moderate', 'low')),
  explanation text NOT NULL CHECK (char_length(trim(explanation)) BETWEEN 5 AND 2000),
  supporting_evidence jsonb NOT NULL DEFAULT '[]'::jsonb,
  keywords text[] NOT NULL DEFAULT ARRAY[]::text[],
  requires_human_review boolean NOT NULL DEFAULT true,
  raw_structured_output jsonb NOT NULL DEFAULT '{}'::jsonb,
  review_status public.ai_review_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  override_reason text CHECK (override_reason IS NULL OR char_length(trim(override_reason)) <= 1000),
  error_message text CHECK (error_message IS NULL OR char_length(trim(error_message)) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_recommendations_complaint_created
  ON public.ai_recommendations (complaint_id, recommendation_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_recommendations_review_status
  ON public.ai_recommendations (review_status, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_ai_recommendations_updated_at ON public.ai_recommendations;
CREATE TRIGGER trg_ai_recommendations_updated_at
  BEFORE UPDATE ON public.ai_recommendations
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. Candidate & Verified Complaint Relationships (No Auto-Merge / Auto-Close)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.complaint_relationships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_complaint_id uuid NOT NULL REFERENCES public.complaints (id) ON DELETE CASCADE,
  target_complaint_id uuid NOT NULL REFERENCES public.complaints (id) ON DELETE CASCADE,
  relationship_kind public.complaint_relationship_type NOT NULL,
  similarity_score numeric(5, 4) CHECK (similarity_score IS NULL OR (similarity_score >= 0 AND similarity_score <= 1)),
  distance_meters double precision CHECK (distance_meters IS NULL OR distance_meters >= 0),
  explanation text NOT NULL CHECK (char_length(trim(explanation)) BETWEEN 5 AND 1000),
  model_identifier text CHECK (model_identifier IS NULL OR char_length(trim(model_identifier)) <= 120),
  review_status public.ai_review_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  review_notes text CHECK (review_notes IS NULL OR char_length(trim(review_notes)) <= 500),
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_complaint_relationships_distinct CHECK (source_complaint_id <> target_complaint_id),
  CONSTRAINT uq_complaint_relationships_pair UNIQUE (source_complaint_id, target_complaint_id)
);

CREATE INDEX IF NOT EXISTS idx_complaint_relationships_source
  ON public.complaint_relationships (source_complaint_id, review_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaint_relationships_target
  ON public.complaint_relationships (target_complaint_id, review_status, created_at DESC);

DROP TRIGGER IF EXISTS trg_complaint_relationships_updated_at ON public.complaint_relationships;
CREATE TRIGGER trg_complaint_relationships_updated_at
  BEFORE UPDATE ON public.complaint_relationships
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Row Level Security Policies (Strict Least-Privilege; RPCs Enforce Writes)
-- -----------------------------------------------------------------------------
ALTER TABLE public.complaint_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_relationships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS complaint_embeddings_select_authorized ON public.complaint_embeddings;
CREATE POLICY complaint_embeddings_select_authorized
  ON public.complaint_embeddings
  FOR SELECT
  TO authenticated
  USING (public.can_view_complaint(complaint_id));

DROP POLICY IF EXISTS ai_recommendations_select_authorized ON public.ai_recommendations;
CREATE POLICY ai_recommendations_select_authorized
  ON public.ai_recommendations
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.complaints c
      JOIN public.profiles p ON p.id = auth.uid()
      WHERE c.id = ai_recommendations.complaint_id
        AND p.is_active = true
        AND (
          p.role = 'administrator'
          OR (p.role = 'department_officer' AND public.is_active_department_officer(c.department_id))
          OR (c.reporter_id = p.id AND ai_recommendations.recommendation_type = 'classification' AND ai_recommendations.status = 'ready')
        )
    )
  );

DROP POLICY IF EXISTS complaint_relationships_select_authorized ON public.complaint_relationships;
CREATE POLICY complaint_relationships_select_authorized
  ON public.complaint_relationships
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = true
        AND (
          p.role = 'administrator'
          OR (
            p.role = 'department_officer'
            AND EXISTS (
              SELECT 1 FROM public.complaints cs
              WHERE cs.id = complaint_relationships.source_complaint_id
                AND public.is_active_department_officer(cs.department_id)
            )
            AND EXISTS (
              SELECT 1 FROM public.complaints ct
              WHERE ct.id = complaint_relationships.target_complaint_id
                AND public.is_active_department_officer(ct.department_id)
            )
          )
        )
    )
  );

-- -----------------------------------------------------------------------------
-- 6. Embedding Upsert RPC (Deduplicated Atomic Storage + Failure Tracking)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.upsert_complaint_embedding(
  p_complaint_id uuid,
  p_embedding_model text,
  p_embedding_version text,
  p_content_hash text,
  p_embedding vector(768) DEFAULT NULL,
  p_status public.ai_processing_status DEFAULT 'ready',
  p_last_error text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS public.complaint_embeddings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_complaint public.complaints%ROWTYPE;
  v_row public.complaint_embeddings%ROWTYPE;
  v_clean_error text;
  v_clean_hash text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Forbidden: inactive or missing user profile.';
  END IF;

  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint % does not exist.', p_complaint_id;
  END IF;

  IF NOT (
    v_actor.role = 'administrator'
    OR v_complaint.reporter_id = v_actor.id
    OR (v_actor.role = 'department_officer' AND public.is_active_department_officer(v_complaint.department_id))
  ) THEN
    RAISE EXCEPTION 'Forbidden: not authorized to manage embeddings for this complaint.';
  END IF;

  v_clean_hash := NULLIF(trim(COALESCE(p_content_hash, '')), '');
  IF v_clean_hash IS NULL OR char_length(v_clean_hash) < 16 THEN
    RAISE EXCEPTION 'A valid SHA-256 content hash is required.';
  END IF;

  IF p_status = 'ready' AND p_embedding IS NULL THEN
    RAISE EXCEPTION 'Ready embedding records require a 768-dimension vector.';
  END IF;

  v_clean_error := NULLIF(left(trim(COALESCE(p_last_error, '')), 500), '');

  INSERT INTO public.complaint_embeddings (
    complaint_id,
    embedding_model,
    embedding_version,
    dimensions,
    content_hash,
    embedding,
    status,
    attempt_count,
    last_error,
    metadata,
    generated_at
  )
  VALUES (
    p_complaint_id,
    trim(p_embedding_model),
    trim(COALESCE(p_embedding_version, 'v1-768-mrl-l2')),
    768,
    v_clean_hash,
    CASE WHEN p_status = 'ready' THEN p_embedding ELSE NULL END,
    p_status,
    1,
    v_clean_error,
    COALESCE(p_metadata, '{}'::jsonb),
    now()
  )
  ON CONFLICT (complaint_id) DO UPDATE
  SET
    embedding_model = EXCLUDED.embedding_model,
    embedding_version = EXCLUDED.embedding_version,
    content_hash = EXCLUDED.content_hash,
    embedding = CASE
      WHEN EXCLUDED.status = 'ready' THEN EXCLUDED.embedding
      WHEN public.complaint_embeddings.embedding_model = EXCLUDED.embedding_model
        AND public.complaint_embeddings.embedding_version = EXCLUDED.embedding_version
      THEN public.complaint_embeddings.embedding
      ELSE NULL
    END,
    status = EXCLUDED.status,
    attempt_count = CASE
      WHEN public.complaint_embeddings.content_hash = EXCLUDED.content_hash
        AND EXCLUDED.status <> 'ready'
      THEN LEAST(10, public.complaint_embeddings.attempt_count + 1)
      ELSE 1
    END,
    last_error = EXCLUDED.last_error,
    metadata = EXCLUDED.metadata,
    generated_at = CASE WHEN EXCLUDED.status = 'ready' THEN now() ELSE public.complaint_embeddings.generated_at END,
    updated_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Semantic Similarity & Related Complaint Search RPC (Strictly Authorized)
-- Enforces role visibility, department isolation, model/version match, and
-- clamped similarity threshold directly in PostgreSQL.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_similar_complaints(
  p_query_embedding vector(768),
  p_embedding_model text,
  p_embedding_version text DEFAULT 'v1-768-mrl-l2',
  p_exclude_complaint_id uuid DEFAULT NULL,
  p_department_id uuid DEFAULT NULL,
  p_latitude double precision DEFAULT NULL,
  p_longitude double precision DEFAULT NULL,
  p_similarity_threshold double precision DEFAULT 0.72,
  p_limit integer DEFAULT 8
)
RETURNS TABLE (
  complaint_id uuid,
  reference_number text,
  title text,
  status public.complaint_status,
  priority public.complaint_priority,
  department_id uuid,
  department_code text,
  department_name text,
  category public.department_category,
  ward text,
  created_at timestamptz,
  similarity_score double precision,
  distance_meters double precision
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_threshold double precision := GREATEST(0.55::double precision, LEAST(0.95::double precision, COALESCE(p_similarity_threshold, 0.72)));
  v_limit integer := LEAST(20, GREATEST(1, COALESCE(p_limit, 8)));
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Forbidden: inactive or missing user profile.';
  END IF;

  IF p_query_embedding IS NULL THEN
    RAISE EXCEPTION 'Query embedding vector is required.';
  END IF;

  IF v_actor.role = 'department_officer' AND p_department_id IS NOT NULL THEN
    IF NOT public.is_active_department_officer(p_department_id) THEN
      RAISE EXCEPTION 'Forbidden: officer is not assigned to the requested department.';
    END IF;
  END IF;

  RETURN QUERY
  SELECT
    c.id AS complaint_id,
    c.reference_number,
    c.title,
    c.status,
    c.priority,
    c.department_id,
    d.code AS department_code,
    d.name AS department_name,
    c.category,
    c.ward,
    c.created_at,
    (1.0::double precision - (e.embedding <=> p_query_embedding)) AS similarity_score,
    CASE
      WHEN p_latitude IS NOT NULL AND p_longitude IS NOT NULL AND c.latitude IS NOT NULL AND c.longitude IS NOT NULL THEN
        (
          2.0::double precision * 6371000.0::double precision * asin(
            SQRT(
              LEAST(
                1.0::double precision,
                power(sin(radians(c.latitude - p_latitude) / 2.0), 2)
                + cos(radians(p_latitude)) * cos(radians(c.latitude))
                * power(sin(radians(c.longitude - p_longitude) / 2.0), 2)
              )
            )
          )
        )
      ELSE NULL
    END AS distance_meters
  FROM public.complaint_embeddings e
  JOIN public.complaints c ON c.id = e.complaint_id
  JOIN public.departments d ON d.id = c.department_id
  WHERE e.status = 'ready'
    AND e.embedding IS NOT NULL
    AND e.embedding_model = trim(p_embedding_model)
    AND e.embedding_version = trim(COALESCE(p_embedding_version, 'v1-768-mrl-l2'))
    AND (p_exclude_complaint_id IS NULL OR c.id <> p_exclude_complaint_id)
    AND (p_department_id IS NULL OR c.department_id = p_department_id)
    AND (
      CASE
        WHEN v_actor.role = 'citizen' THEN c.reporter_id = v_actor.id
        WHEN v_actor.role = 'department_officer' THEN public.is_active_department_officer(c.department_id)
        WHEN v_actor.role = 'administrator' THEN true
        ELSE false
      END
    )
    AND (1.0::double precision - (e.embedding <=> p_query_embedding)) >= v_threshold
  ORDER BY e.embedding <=> p_query_embedding ASC, c.created_at DESC
  LIMIT v_limit;
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. AI Recommendation Recording & Authorized Human Review Workflow RPCs
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_ai_recommendation(
  p_complaint_id uuid,
  p_recommendation_type public.ai_recommendation_type,
  p_model_identifier text,
  p_status public.ai_processing_status DEFAULT 'ready',
  p_suggested_category public.department_category DEFAULT NULL,
  p_suggested_department_id uuid DEFAULT NULL,
  p_suggested_priority public.complaint_priority DEFAULT NULL,
  p_priority_score numeric DEFAULT NULL,
  p_confidence numeric DEFAULT NULL,
  p_confidence_label text DEFAULT NULL,
  p_explanation text DEFAULT NULL,
  p_supporting_evidence jsonb DEFAULT '[]'::jsonb,
  p_keywords text[] DEFAULT ARRAY[]::text[],
  p_requires_human_review boolean DEFAULT true,
  p_raw_structured_output jsonb DEFAULT '{}'::jsonb,
  p_error_message text DEFAULT NULL
)
RETURNS public.ai_recommendations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_complaint public.complaints%ROWTYPE;
  v_row public.ai_recommendations%ROWTYPE;
  v_clean_explanation text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Forbidden: inactive or missing user profile.';
  END IF;

  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint % does not exist.', p_complaint_id;
  END IF;

  IF NOT (
    v_actor.role = 'administrator'
    OR v_complaint.reporter_id = v_actor.id
    OR (v_actor.role = 'department_officer' AND public.is_active_department_officer(v_complaint.department_id))
  ) THEN
    RAISE EXCEPTION 'Forbidden: not authorized to record AI recommendations for this complaint.';
  END IF;

  v_clean_explanation := COALESCE(
    NULLIF(left(trim(COALESCE(p_explanation, '')), 2000), ''),
    'AI recommendation generation recorded for human triage.'
  );

  INSERT INTO public.ai_recommendations (
    complaint_id,
    recommendation_type,
    model_identifier,
    status,
    suggested_category,
    suggested_department_id,
    suggested_priority,
    priority_score,
    confidence,
    confidence_label,
    explanation,
    supporting_evidence,
    keywords,
    requires_human_review,
    raw_structured_output,
    review_status,
    error_message
  )
  VALUES (
    p_complaint_id,
    p_recommendation_type,
    trim(p_model_identifier),
    p_status,
    p_suggested_category,
    p_suggested_department_id,
    p_suggested_priority,
    p_priority_score,
    p_confidence,
    p_confidence_label,
    v_clean_explanation,
    COALESCE(p_supporting_evidence, '[]'::jsonb),
    COALESCE(p_keywords, ARRAY[]::text[]),
    COALESCE(p_requires_human_review, true),
    COALESCE(p_raw_structured_output, '{}'::jsonb),
    'pending',
    NULLIF(left(trim(COALESCE(p_error_message, '')), 500), '')
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_ai_recommendation(
  p_recommendation_id uuid,
  p_decision public.ai_review_status,
  p_override_reason text DEFAULT NULL,
  p_apply_priority boolean DEFAULT false,
  p_override_priority public.complaint_priority DEFAULT NULL
)
RETURNS public.ai_recommendations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_rec public.ai_recommendations%ROWTYPE;
  v_complaint public.complaints%ROWTYPE;
  v_updated public.ai_recommendations%ROWTYPE;
  v_clean_reason text;
  v_target_priority public.complaint_priority;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Forbidden: inactive or missing user profile.';
  END IF;

  IF v_actor.role NOT IN ('department_officer', 'administrator') THEN
    RAISE EXCEPTION 'Forbidden: only department officers and administrators may review AI recommendations.';
  END IF;

  IF p_decision = 'pending' THEN
    RAISE EXCEPTION 'Review decision must be accepted, rejected, or overridden.';
  END IF;

  SELECT * INTO v_rec
  FROM public.ai_recommendations
  WHERE id = p_recommendation_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'AI recommendation % does not exist.', p_recommendation_id;
  END IF;

  IF v_rec.review_status <> 'pending' THEN
    RAISE EXCEPTION 'AI recommendation % has already been reviewed (%). Regenerate a new recommendation to submit another decision.', p_recommendation_id, v_rec.review_status;
  END IF;

  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = v_rec.complaint_id
  FOR UPDATE;

  IF NOT (
    v_actor.role = 'administrator'
    OR public.is_active_department_officer(v_complaint.department_id)
  ) THEN
    RAISE EXCEPTION 'Forbidden: officer is not assigned to this complaint department.';
  END IF;

  IF COALESCE(p_apply_priority, false) AND p_decision IN ('accepted', 'overridden') AND v_complaint.status = 'Resolved' THEN
    RAISE EXCEPTION 'Forbidden: cannot apply AI priority changes to a Resolved complaint.';
  END IF;

  v_clean_reason := NULLIF(trim(COALESCE(p_override_reason, '')), '');
  IF p_decision IN ('rejected', 'overridden') AND (v_clean_reason IS NULL OR char_length(v_clean_reason) < 5) THEN
    RAISE EXCEPTION 'An explanation of at least 5 characters is required when rejecting or overriding an AI recommendation.';
  END IF;

  UPDATE public.ai_recommendations
  SET
    review_status = p_decision,
    reviewed_by = v_actor.id,
    reviewed_at = now(),
    override_reason = v_clean_reason
  WHERE id = v_rec.id
  RETURNING * INTO v_updated;

  -- Human-authorized priority application only (AI itself never mutates complaint priority automatically)
  IF COALESCE(p_apply_priority, false) AND p_decision IN ('accepted', 'overridden') THEN
    v_target_priority := COALESCE(
      CASE WHEN p_decision = 'overridden' THEN p_override_priority ELSE v_rec.suggested_priority END,
      v_rec.suggested_priority
    );

    IF v_target_priority IS NOT NULL AND v_target_priority IS DISTINCT FROM v_complaint.priority THEN
      PERFORM set_config('app.complaint_rpc_active', 'true', true);

      UPDATE public.complaints
      SET priority = v_target_priority
      WHERE id = v_complaint.id;

      PERFORM set_config('app.complaint_rpc_active', 'false', true);

      INSERT INTO public.complaint_status_history (
        complaint_id,
        from_status,
        to_status,
        changed_by,
        reason,
        metadata
      )
      VALUES (
        v_complaint.id,
        v_complaint.status,
        v_complaint.status,
        v_actor.id,
        COALESCE(v_clean_reason, 'Human reviewer accepted AI priority recommendation.'),
        jsonb_build_object(
          'event', 'ai_priority_reviewed',
          'recommendationId', v_rec.id,
          'decision', p_decision,
          'previousPriority', v_complaint.priority,
          'newPriority', v_target_priority
        )
      );
    END IF;
  END IF;

  INSERT INTO public.admin_audit_logs (
    actor_id,
    actor_role,
    action,
    target_department_id,
    metadata
  )
  VALUES (
    v_actor.id,
    v_actor.role,
    'ai.recommendation_reviewed',
    v_complaint.department_id,
    jsonb_build_object(
      'recommendationId', v_rec.id,
      'complaintId', v_complaint.id,
      'referenceNumber', v_complaint.reference_number,
      'recommendationType', v_rec.recommendation_type,
      'decision', p_decision,
      'appliedPriority', COALESCE(p_apply_priority, false),
      'reason', v_clean_reason
    )
  );

  RETURN v_updated;
END;
$$;

-- -----------------------------------------------------------------------------
-- 9. Administrator AI Intelligence Governance Telemetry RPC
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_ai_governance_overview()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_rec_summary jsonb;
  v_embed_summary jsonb;
  v_rel_summary jsonb;
  v_recent_failures jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Forbidden: inactive or missing user profile.';
  END IF;

  IF v_actor.role <> 'administrator' THEN
    RAISE EXCEPTION 'Forbidden: AI governance overview is restricted to administrators.';
  END IF;

  SELECT jsonb_build_object(
    'total', count(*)::integer,
    'ready', count(*) FILTER (WHERE status = 'ready')::integer,
    'failed', count(*) FILTER (WHERE status = 'failed')::integer,
    'pendingReview', count(*) FILTER (WHERE review_status = 'pending' AND status = 'ready')::integer,
    'accepted', count(*) FILTER (WHERE review_status = 'accepted')::integer,
    'rejected', count(*) FILTER (WHERE review_status = 'rejected')::integer,
    'overridden', count(*) FILTER (WHERE review_status = 'overridden')::integer
  )
  INTO v_rec_summary
  FROM public.ai_recommendations;

  SELECT jsonb_build_object(
    'totalEmbeddings', count(*)::integer,
    'ready', count(*) FILTER (WHERE status = 'ready')::integer,
    'pending', count(*) FILTER (WHERE status = 'pending')::integer,
    'failed', count(*) FILTER (WHERE status = 'failed')::integer
  )
  INTO v_embed_summary
  FROM public.complaint_embeddings;

  SELECT jsonb_build_object(
    'totalLinks', count(*)::integer,
    'potentialDuplicates', count(*) FILTER (WHERE relationship_kind = 'potential_duplicate')::integer,
    'pendingDuplicateReviews', count(*) FILTER (WHERE relationship_kind = 'potential_duplicate' AND review_status = 'pending')::integer,
    'acceptedLinks', count(*) FILTER (WHERE review_status = 'accepted')::integer
  )
  INTO v_rel_summary
  FROM public.complaint_relationships;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'complaintId', r.complaint_id,
        'referenceNumber', r.reference_number,
        'source', r.source,
        'modelIdentifier', r.model_identifier,
        'errorMessage', r.error_message,
        'updatedAt', r.updated_at
      )
    ),
    '[]'::jsonb
  )
  INTO v_recent_failures
  FROM (
    SELECT
      ce.complaint_id,
      c.reference_number,
      'embedding'::text AS source,
      ce.embedding_model AS model_identifier,
      COALESCE(ce.last_error, 'Embedding generation failed') AS error_message,
      ce.updated_at
    FROM public.complaint_embeddings ce
    JOIN public.complaints c ON c.id = ce.complaint_id
    WHERE ce.status = 'failed'
    UNION ALL
    SELECT
      ar.complaint_id,
      c.reference_number,
      ar.recommendation_type::text AS source,
      ar.model_identifier,
      COALESCE(ar.error_message, 'Recommendation generation failed') AS error_message,
      ar.updated_at
    FROM public.ai_recommendations ar
    JOIN public.complaints c ON c.id = ar.complaint_id
    WHERE ar.status = 'failed'
    ORDER BY updated_at DESC
    LIMIT 15
  ) AS r;

  RETURN jsonb_build_object(
    'generatedAt', now(),
    'recommendations', COALESCE(v_rec_summary, '{}'::jsonb),
    'embeddings', COALESCE(v_embed_summary, '{}'::jsonb),
    'relationships', COALESCE(v_rel_summary, '{}'::jsonb),
    'recentFailures', v_recent_failures
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_complaint_relationship(
  p_source_complaint_id uuid,
  p_target_complaint_id uuid,
  p_relationship_kind public.complaint_relationship_type,
  p_similarity_score numeric DEFAULT NULL,
  p_distance_meters double precision DEFAULT NULL,
  p_explanation text DEFAULT NULL,
  p_model_identifier text DEFAULT NULL,
  p_review_status public.ai_review_status DEFAULT 'pending',
  p_review_notes text DEFAULT NULL
)
RETURNS public.complaint_relationships
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_source public.complaints%ROWTYPE;
  v_target public.complaints%ROWTYPE;
  v_row public.complaint_relationships%ROWTYPE;
  v_clean_explanation text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Forbidden: inactive or missing user profile.';
  END IF;

  IF v_actor.role NOT IN ('department_officer', 'administrator') THEN
    RAISE EXCEPTION 'Forbidden: only active department officers or administrators may record complaint relationships.';
  END IF;

  IF p_source_complaint_id = p_target_complaint_id THEN
    RAISE EXCEPTION 'Source and target complaints must be distinct.';
  END IF;

  SELECT * INTO v_source FROM public.complaints WHERE id = p_source_complaint_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source complaint % does not exist.', p_source_complaint_id;
  END IF;

  SELECT * INTO v_target FROM public.complaints WHERE id = p_target_complaint_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target complaint % does not exist.', p_target_complaint_id;
  END IF;

  IF NOT (
    v_actor.role = 'administrator'
    OR (
      public.is_active_department_officer(v_source.department_id)
      AND public.is_active_department_officer(v_target.department_id)
    )
  ) THEN
    RAISE EXCEPTION 'Forbidden: officer must hold active membership for both related complaints.';
  END IF;

  v_clean_explanation := COALESCE(
    NULLIF(left(trim(COALESCE(p_explanation, '')), 1000), ''),
    'Semantic similarity candidate identified for human triage.'
  );

  INSERT INTO public.complaint_relationships (
    source_complaint_id,
    target_complaint_id,
    relationship_kind,
    similarity_score,
    distance_meters,
    explanation,
    model_identifier,
    review_status,
    reviewed_by,
    reviewed_at,
    review_notes,
    created_by
  )
  VALUES (
    p_source_complaint_id,
    p_target_complaint_id,
    p_relationship_kind,
    p_similarity_score,
    p_distance_meters,
    v_clean_explanation,
    NULLIF(trim(COALESCE(p_model_identifier, '')), ''),
    COALESCE(p_review_status, 'pending'),
    CASE WHEN COALESCE(p_review_status, 'pending') <> 'pending' THEN v_actor.id ELSE NULL END,
    CASE WHEN COALESCE(p_review_status, 'pending') <> 'pending' THEN now() ELSE NULL END,
    NULLIF(trim(COALESCE(p_review_notes, '')), ''),
    v_actor.id
  )
  ON CONFLICT (source_complaint_id, target_complaint_id) DO UPDATE
  SET
    relationship_kind = EXCLUDED.relationship_kind,
    similarity_score = COALESCE(EXCLUDED.similarity_score, public.complaint_relationships.similarity_score),
    distance_meters = COALESCE(EXCLUDED.distance_meters, public.complaint_relationships.distance_meters),
    explanation = EXCLUDED.explanation,
    model_identifier = COALESCE(EXCLUDED.model_identifier, public.complaint_relationships.model_identifier),
    review_status = EXCLUDED.review_status,
    reviewed_by = CASE WHEN EXCLUDED.review_status <> 'pending' THEN v_actor.id ELSE public.complaint_relationships.reviewed_by END,
    reviewed_at = CASE WHEN EXCLUDED.review_status <> 'pending' THEN now() ELSE public.complaint_relationships.reviewed_at END,
    review_notes = COALESCE(EXCLUDED.review_notes, public.complaint_relationships.review_notes),
    updated_at = now()
  RETURNING * INTO v_row;

  INSERT INTO public.admin_audit_logs (
    actor_id,
    actor_role,
    action,
    target_department_id,
    metadata
  )
  VALUES (
    v_actor.id,
    v_actor.role,
    'ai.relationship_recorded',
    v_source.department_id,
    jsonb_build_object(
      'relationshipId', v_row.id,
      'sourceComplaintId', p_source_complaint_id,
      'targetComplaintId', p_target_complaint_id,
      'relationshipKind', p_relationship_kind,
      'reviewStatus', v_row.review_status
    )
  );

  RETURN v_row;
END;
$$;

-- -----------------------------------------------------------------------------
-- 10. Explicit Function Grants (No PUBLIC or anon Execution Permitted)
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.upsert_complaint_embedding(uuid, text, text, text, vector, public.ai_processing_status, text, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.upsert_complaint_embedding(uuid, text, text, text, vector, public.ai_processing_status, text, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.upsert_complaint_embedding(uuid, text, text, text, vector, public.ai_processing_status, text, jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.search_similar_complaints(vector, text, text, uuid, uuid, double precision, double precision, double precision, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.search_similar_complaints(vector, text, text, uuid, uuid, double precision, double precision, double precision, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.search_similar_complaints(vector, text, text, uuid, uuid, double precision, double precision, double precision, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.record_ai_recommendation(uuid, public.ai_recommendation_type, text, public.ai_processing_status, public.department_category, uuid, public.complaint_priority, numeric, numeric, text, text, jsonb, text[], boolean, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_ai_recommendation(uuid, public.ai_recommendation_type, text, public.ai_processing_status, public.department_category, uuid, public.complaint_priority, numeric, numeric, text, text, jsonb, text[], boolean, jsonb, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.record_ai_recommendation(uuid, public.ai_recommendation_type, text, public.ai_processing_status, public.department_category, uuid, public.complaint_priority, numeric, numeric, text, text, jsonb, text[], boolean, jsonb, text) TO authenticated;

REVOKE ALL ON FUNCTION public.review_ai_recommendation(uuid, public.ai_review_status, text, boolean, public.complaint_priority) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.review_ai_recommendation(uuid, public.ai_review_status, text, boolean, public.complaint_priority) FROM anon;
GRANT EXECUTE ON FUNCTION public.review_ai_recommendation(uuid, public.ai_review_status, text, boolean, public.complaint_priority) TO authenticated;

REVOKE ALL ON FUNCTION public.get_ai_governance_overview() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_ai_governance_overview() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_ai_governance_overview() TO authenticated;

REVOKE ALL ON FUNCTION public.upsert_complaint_relationship(uuid, uuid, public.complaint_relationship_type, numeric, double precision, text, text, public.ai_review_status, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.upsert_complaint_relationship(uuid, uuid, public.complaint_relationship_type, numeric, double precision, text, text, public.ai_review_status, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.upsert_complaint_relationship(uuid, uuid, public.complaint_relationship_type, numeric, double precision, text, text, public.ai_review_status, text) TO authenticated;
