-- =============================================================================
-- CivicLens — Phase 03 Read-Only Deployed Security Inspection Queries
-- Target Project: lkegsiijfkvykyyhqmwj
-- Usage: Paste and run in Supabase Dashboard -> SQL Editor (READ-ONLY SELECTs)
-- Safety: Strictly SELECT queries only. Zero DDL, DML, or DCL mutations.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. pg_proc Security Properties, search_path & Source Bodies (pg_proc.prosrc)
--    Avoids pg_get_functiondef() and pg_get_triggerdef() to prevent
--    missing-type catalog deparse errors.
-- -----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  p.oid AS function_oid,
  p.proargnames AS parameter_names,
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
    'is_administrator',
    'is_active_department_officer',
    'is_valid_complaint_status_transition',
    'prepare_complaint_before_insert',
    'protect_complaint_fields_on_update',
    'protect_notification_fields_on_update',
    'can_view_complaint',
    'can_access_complaint_storage_object',
    'can_delete_complaint_storage_object',
    'create_complaint_with_history',
    'assign_complaint_to_officer',
    'transition_complaint_status',
    'finalize_complaint_attachment',
    'cleanup_abandoned_complaint_uploads'
  )
ORDER BY p.proname;

-- -----------------------------------------------------------------------------
-- 2. Explicit EXECUTE Grants Check (PUBLIC, anon, authenticated, service_role)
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
    'is_valid_complaint_status_transition',
    'can_view_complaint',
    'can_access_complaint_storage_object',
    'can_delete_complaint_storage_object',
    'create_complaint_with_history',
    'assign_complaint_to_officer',
    'transition_complaint_status',
    'finalize_complaint_attachment',
    'cleanup_abandoned_complaint_uploads'
  )
ORDER BY p.proname;

-- -----------------------------------------------------------------------------
-- 3. Remediated Security Guard Verification (Reads pg_get_functiondef Text)
-- -----------------------------------------------------------------------------
SELECT
  p.proname AS function_name,
  CASE p.proname
    WHEN 'can_access_complaint_storage_object' THEN
      (pg_get_functiondef(p.oid) ILIKE '%^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$%'
       AND pg_get_functiondef(p.oid) ILIKE '%array_length(v_folders, 1) IS DISTINCT FROM 2%'
       AND pg_get_functiondef(p.oid) ILIKE '%AND department_id = v_dept_id%'
       AND pg_get_functiondef(p.oid) ILIKE '%AND is_active = true%')
    WHEN 'can_delete_complaint_storage_object' THEN
      (pg_get_functiondef(p.oid) ILIKE '%can_access_complaint_storage_object(p_object_name)%'
       AND pg_get_functiondef(p.oid) ILIKE '%p_object_owner IS DISTINCT FROM auth.uid()%'
       AND pg_get_functiondef(p.oid) ILIKE '%v_status = ''Reported''%')
    WHEN 'protect_complaint_fields_on_update' THEN
      (pg_get_functiondef(p.oid) ILIKE '%current_user NOT IN (''anon'', ''authenticated'')%'
       AND pg_get_functiondef(p.oid) ILIKE '%NEW.status IS DISTINCT FROM OLD.status%'
       AND pg_get_functiondef(p.oid) ILIKE '%NEW.current_assignee_id IS DISTINCT FROM OLD.current_assignee_id%'
       AND pg_get_functiondef(p.oid) ILIKE '%NEW.resolved_at IS DISTINCT FROM OLD.resolved_at%')
    WHEN 'is_valid_complaint_status_transition' THEN
      (p.proconfig @> ARRAY['search_path=public'])
    WHEN 'can_view_complaint' THEN
      (NOT has_function_privilege('public', p.oid, 'EXECUTE')
       AND NOT has_function_privilege('anon', p.oid, 'EXECUTE')
       AND has_function_privilege('authenticated', p.oid, 'EXECUTE'))
    ELSE NULL
  END AS passes_remediated_guard_check
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN (
    'can_access_complaint_storage_object',
    'can_delete_complaint_storage_object',
    'protect_complaint_fields_on_update',
    'is_valid_complaint_status_transition',
    'can_view_complaint'
  )
ORDER BY p.proname;

-- -----------------------------------------------------------------------------
-- 4. pg_trigger Definitions on Phase 03 Tables
-- -----------------------------------------------------------------------------
SELECT
  n.nspname AS schema_name,
  c.relname AS table_name,
  t.tgname AS trigger_name,
  CASE t.tgenabled
    WHEN 'O' THEN 'ENABLED'
    WHEN 'D' THEN 'DISABLED'
    WHEN 'R' THEN 'REPLICA'
    WHEN 'A' THEN 'ALWAYS'
  END AS trigger_status,
  pg_get_triggerdef(t.oid) AS trigger_definition
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE NOT t.tgisinternal
  AND n.nspname = 'public'
  AND c.relname IN ('complaints', 'notifications')
ORDER BY c.relname, t.tgname;

-- -----------------------------------------------------------------------------
-- 5. pg_policies Definitions (Complaints, Attachments, History, Notifications & Storage)
-- -----------------------------------------------------------------------------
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
WHERE (
  schemaname = 'public'
  AND tablename IN (
    'complaints',
    'complaint_assignments',
    'complaint_attachments',
    'complaint_status_history',
    'notifications'
  )
) OR (
  schemaname = 'storage'
  AND tablename = 'objects'
  AND policyname LIKE 'storage_complaint_attachments_%'
)
ORDER BY schemaname, tablename, policyname;

-- -----------------------------------------------------------------------------
-- 6. Storage Bucket Privacy & Upload Restrictions
-- -----------------------------------------------------------------------------
SELECT
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types,
  created_at,
  updated_at
FROM storage.buckets
WHERE id = 'complaint-attachments';

-- -----------------------------------------------------------------------------
-- 7. Realtime Publication Membership
-- -----------------------------------------------------------------------------
SELECT
  pubname,
  schemaname,
  tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
  AND tablename IN ('complaints', 'complaint_status_history', 'notifications')
ORDER BY tablename;

-- -----------------------------------------------------------------------------
-- Note: supabase_migrations.schema_migrations is omitted because that
-- relation does not exist on the remote project (ERROR 42P01 in SQL Editor).
-- Deployed security state is verified directly from pg_catalog and storage.buckets
-- via Queries 1 through 7 above.
-- -----------------------------------------------------------------------------
