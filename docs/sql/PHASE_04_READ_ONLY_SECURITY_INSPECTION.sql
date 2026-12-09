-- =============================================================================
-- CivicLens — Phase 04 Read-Only Deployed Security Inspection Queries
-- Target Project: lkegsiijfkvykyyhqmwj
-- Usage: Paste and run in Supabase Dashboard -> SQL Editor (READ-ONLY SELECTs)
-- Safety: Strictly SELECT queries only. Zero DDL, DML, or DCL mutations.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Notification Enum & Additive Escalation Columns / Indexes
-- -----------------------------------------------------------------------------
SELECT
  t.typname AS enum_name,
  e.enumsortorder,
  e.enumlabel
FROM pg_type t
JOIN pg_enum e ON e.enumtypid = t.oid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public'
  AND t.typname = 'notification_type'
ORDER BY e.enumsortorder;

SELECT
  c.column_name,
  c.data_type,
  c.is_nullable,
  c.column_default
FROM information_schema.columns c
WHERE c.table_schema = 'public'
  AND c.table_name = 'complaints'
  AND c.column_name IN ('escalated_at', 'escalation_level', 'escalation_reason')
ORDER BY c.ordinal_position;

SELECT
  i.indexname,
  i.indexdef
FROM pg_indexes i
WHERE i.schemaname = 'public'
  AND i.tablename = 'complaints'
  AND i.indexname IN ('idx_complaints_open_sla_due', 'idx_complaints_escalation')
ORDER BY i.indexname;

-- -----------------------------------------------------------------------------
-- 2. Phase 04 & Hardened Phase 03 Functions (Security Properties & Body)
-- -----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  pg_get_function_identity_arguments(p.oid) AS arguments,
  p.prosecdef AS is_security_definer,
  CASE p.provolatile
    WHEN 'i' THEN 'IMMUTABLE'
    WHEN 's' THEN 'STABLE'
    WHEN 'v' THEN 'VOLATILE'
  END AS volatility,
  p.proconfig AS config_settings,
  pg_get_userbyid(p.proowner) AS owner_role,
  pg_get_functiondef(p.oid) AS deployed_definition
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'compute_complaint_sla_state',
    'protect_complaint_fields_on_update',
    'assign_complaint_to_officer',
    'batch_assign_complaints',
    'escalate_complaint',
    'get_command_operational_metrics',
    'get_department_officer_workloads',
    'list_complaints_with_sla_filter'
  )
ORDER BY p.proname;

-- -----------------------------------------------------------------------------
-- 3. Explicit EXECUTE Grants Verification (PUBLIC, anon, authenticated, service_role)
-- -----------------------------------------------------------------------------
SELECT
  p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' AS function_signature,
  has_function_privilege('public', p.oid, 'EXECUTE') AS public_can_execute,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_can_execute,
  p.proconfig AS search_path_config,
  COALESCE(array_to_string(p.proacl, '; '), '<default_public_acl>') AS raw_acl
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'compute_complaint_sla_state',
    'assign_complaint_to_officer',
    'batch_assign_complaints',
    'escalate_complaint',
    'get_command_operational_metrics',
    'get_department_officer_workloads',
    'list_complaints_with_sla_filter'
  )
ORDER BY p.proname;

-- -----------------------------------------------------------------------------
-- 4. Complaint Update Protection Trigger & Constraints
-- -----------------------------------------------------------------------------
SELECT
  c.relname AS table_name,
  t.tgname AS trigger_name,
  t.tgenabled AS enabled_mode,
  pg_get_triggerdef(t.oid) AS trigger_definition
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'complaints'
  AND NOT t.tgisinternal
ORDER BY t.tgname;

SELECT
  con.conname AS constraint_name,
  pg_get_constraintdef(con.oid) AS constraint_definition
FROM pg_constraint con
JOIN pg_class c ON c.oid = con.conrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname = 'complaints'
ORDER BY con.conname;
