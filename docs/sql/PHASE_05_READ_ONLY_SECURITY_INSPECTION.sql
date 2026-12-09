-- =============================================================================
-- CivicLens — Phase 05 Read-Only Deployed Security & pgvector Inspection Queries
-- Target Project: lkegsiijfkvykyyhqmwj
-- Usage: Paste and run in Supabase Dashboard -> SQL Editor (READ-ONLY SELECTs)
-- Safety: Strictly SELECT queries only. Zero DDL, DML, or DCL mutations.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. pgvector Extension & Domain Enums
-- -----------------------------------------------------------------------------
SELECT
  e.extname,
  e.extversion,
  n.nspname AS installed_schema
FROM pg_extension e
JOIN pg_namespace n ON n.oid = e.extnamespace
WHERE e.extname = 'vector';

SELECT
  t.typname AS enum_name,
  e.enumsortorder,
  e.enumlabel
FROM pg_type t
JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
  AND t.typname IN (
    'ai_recommendation_type',
    'ai_review_status',
    'ai_processing_status',
    'complaint_relationship_type'
  )
ORDER BY t.typname, e.enumsortorder;

-- -----------------------------------------------------------------------------
-- 2. Phase 05 Tables, Vector Column Dimension, Constraints & HNSW Indexes
-- -----------------------------------------------------------------------------
SELECT
  c.table_name,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name IN ('complaint_embeddings', 'ai_recommendations', 'complaint_relationships')
ORDER BY c.table_name, c.ordinal_position;

SELECT
  i.tablename,
  i.indexname,
  i.indexdef
FROM pg_indexes i
WHERE i.schemaname = 'public'
  AND i.tablename IN ('complaint_embeddings', 'ai_recommendations', 'complaint_relationships')
ORDER BY i.tablename, i.indexname;

-- -----------------------------------------------------------------------------
-- 3. Phase 05 Function Properties, search_path & prosrc (avoids pg_get_functiondef)
-- -----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  p.prosecdef AS is_security_definer,
  CASE p.provolatile
    WHEN 'i' THEN 'IMMUTABLE'
    WHEN 's' THEN 'STABLE'
    WHEN 'v' THEN 'VOLATILE'
  END AS volatility,
  r.rolname AS owner_role,
  p.proconfig AS config_settings,
  array_to_string(p.proconfig, ', ') AS configured_search_paths,
  p.prosrc AS function_source_body
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
LEFT JOIN pg_catalog.pg_roles r ON r.oid = p.proowner
WHERE n.nspname = 'public'
  AND p.proname IN (
    'upsert_complaint_embedding',
    'search_similar_complaints',
    'record_ai_recommendation',
    'review_ai_recommendation',
    'get_ai_governance_overview',
    'upsert_complaint_relationship'
  )
ORDER BY p.proname;

-- -----------------------------------------------------------------------------
-- 4. Explicit EXECUTE Grants Verification (PUBLIC = false, anon = false)
-- -----------------------------------------------------------------------------
SELECT
  p.proname AS function_name,
  has_function_privilege('public', p.oid, 'EXECUTE') AS public_can_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_can_execute,
  p.proconfig AS search_path_config,
  COALESCE(array_to_string(p.proacl, '; '), '<default_public_acl>') AS raw_acl
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'upsert_complaint_embedding',
    'search_similar_complaints',
    'record_ai_recommendation',
    'review_ai_recommendation',
    'get_ai_governance_overview',
    'upsert_complaint_relationship'
  )
ORDER BY p.proname;

-- -----------------------------------------------------------------------------
-- 5. RLS Enablement & pg_policies Expressions
-- -----------------------------------------------------------------------------
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('complaint_embeddings', 'ai_recommendations', 'complaint_relationships')
ORDER BY c.relname;

SELECT
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual AS using_expression,
  with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('complaint_embeddings', 'ai_recommendations', 'complaint_relationships')
ORDER BY tablename, policyname;
