-- =============================================================================
-- CivicLens Phase 02: Authentication, Authorization, Audit & Admin Bootstrap
-- Reuses: profiles, departments, user_departments
-- Adds: admin_audit_logs, user_security_events, officer assignment active flag
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Enhance user_departments to support auditable assignment deactivation
-- -----------------------------------------------------------------------------
ALTER TABLE public.user_departments
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

DROP INDEX IF EXISTS public.idx_user_departments_single_primary;
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_departments_single_primary
  ON public.user_departments (user_id)
  WHERE is_primary = true AND is_active = true;

CREATE INDEX IF NOT EXISTS idx_user_departments_active
  ON public.user_departments (is_active);

-- -----------------------------------------------------------------------------
-- 2. Admin Audit Logs (append-only governance trail)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  actor_role public.user_role,
  action text NOT NULL CHECK (char_length(trim(action)) >= 3),
  target_user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  target_department_id uuid REFERENCES public.departments (id) ON DELETE SET NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_actor_id ON public.admin_audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_target_user_id ON public.admin_audit_logs (target_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_action ON public.admin_audit_logs (action);
CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at ON public.admin_audit_logs (created_at DESC);

-- -----------------------------------------------------------------------------
-- 3. User Security Events (login, logout, recovery, profile & status events)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_security_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (char_length(trim(event_type)) >= 3),
  provider text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_security_events_user_id
  ON public.user_security_events (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_security_events_type
  ON public.user_security_events (event_type);

-- -----------------------------------------------------------------------------
-- 4. Update handle_new_user() to capture phone/avatar safely, ALWAYS citizen
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  derived_name text;
  derived_phone text;
  derived_avatar text;
BEGIN
  derived_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'CivicLens User'
  );

  derived_phone := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'phone', NEW.phone, '')), '');
  derived_avatar := NULLIF(
    trim(COALESCE(NEW.raw_user_meta_data ->> 'avatar_url', NEW.raw_user_meta_data ->> 'picture', '')),
    ''
  );

  INSERT INTO public.profiles (id, email, full_name, phone, avatar_url, role, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    derived_name,
    derived_phone,
    derived_avatar,
    'citizen',
    true
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Tighten Self-Update Policy & Prevent Self-Activation After Suspension
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (
    (auth.uid() = id AND is_active = true)
    OR public.is_administrator()
  )
  WITH CHECK (
    (auth.uid() = id AND is_active = true)
    OR public.is_administrator()
  );

-- -----------------------------------------------------------------------------
-- 6. Helper Functions for Department Membership & One-Time Admin Bootstrap
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_department_officer(dept_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_departments ud ON ud.user_id = p.id
    WHERE p.id = auth.uid()
      AND p.is_active = true
      AND (
        p.role = 'administrator'
        OR (p.role = 'department_officer' AND ud.department_id = dept_id AND ud.is_active = true)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.bootstrap_first_administrator(
  target_user_id uuid,
  bootstrap_note text DEFAULT 'One-time CLI administrator bootstrap'
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_admin_count integer;
  promoted_profile public.profiles;
BEGIN
  -- Serialize bootstrap calls to prevent race conditions
  LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE;

  SELECT count(*) INTO existing_admin_count
  FROM public.profiles
  WHERE role = 'administrator';

  IF existing_admin_count > 0 THEN
    RAISE EXCEPTION 'Bootstrap refused: an administrator account already exists.';
  END IF;

  UPDATE public.profiles
  SET role = 'administrator',
      is_active = true,
      updated_at = now()
  WHERE id = target_user_id
  RETURNING * INTO promoted_profile;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target profile % does not exist.', target_user_id;
  END IF;

  INSERT INTO public.admin_audit_logs (
    actor_id,
    actor_role,
    action,
    target_user_id,
    metadata
  )
  VALUES (
    target_user_id,
    'administrator',
    'admin.bootstrap',
    target_user_id,
    jsonb_build_object('note', COALESCE(bootstrap_note, 'One-time bootstrap'))
  );

  INSERT INTO public.user_security_events (
    user_id,
    event_type,
    provider,
    metadata
  )
  VALUES (
    target_user_id,
    'admin.bootstrap_promoted',
    'cli',
    jsonb_build_object('note', COALESCE(bootstrap_note, 'One-time bootstrap'))
  );

  RETURN promoted_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.bootstrap_first_administrator(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.bootstrap_first_administrator(uuid, text) FROM anon;
REVOKE ALL ON FUNCTION public.bootstrap_first_administrator(uuid, text) FROM authenticated;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security for Audit & Security Event Tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_security_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_audit_logs_select_admin_only ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_select_admin_only
  ON public.admin_audit_logs
  FOR SELECT
  TO authenticated
  USING (public.is_administrator());

DROP POLICY IF EXISTS admin_audit_logs_insert_admin_only ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_insert_admin_only
  ON public.admin_audit_logs
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_administrator());

DROP POLICY IF EXISTS user_security_events_select_own_or_admin ON public.user_security_events;
CREATE POLICY user_security_events_select_own_or_admin
  ON public.user_security_events
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_administrator());

DROP POLICY IF EXISTS user_security_events_insert_own_or_admin ON public.user_security_events;
CREATE POLICY user_security_events_insert_own_or_admin
  ON public.user_security_events
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id OR public.is_administrator());
