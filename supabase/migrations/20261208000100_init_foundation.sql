-- =============================================================================
-- CivicLens Phase 01: Initial Foundation Schema
-- Entities: profiles, departments, user_departments
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Domain Enums (idempotent creation)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM (
      'citizen',
      'department_officer',
      'administrator'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'department_category') THEN
    CREATE TYPE public.department_category AS ENUM (
      'roads_infrastructure',
      'waste_management',
      'water_drainage',
      'electricity_streetlights',
      'public_spaces_environment',
      'traffic_public_safety'
    );
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 2. Timestamp Maintenance Trigger Function
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Core Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  phone text,
  avatar_url text,
  role public.user_role NOT NULL DEFAULT 'citizen',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);
CREATE INDEX IF NOT EXISTS idx_profiles_active ON public.profiles (is_active);

CREATE TABLE IF NOT EXISTS public.departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category public.department_category NOT NULL UNIQUE,
  slug text NOT NULL UNIQUE CHECK (slug IN ('roads', 'waste', 'water', 'electricity', 'environment', 'traffic')),
  name text NOT NULL CHECK (char_length(trim(name)) >= 2),
  code text NOT NULL UNIQUE CHECK (char_length(trim(code)) BETWEEN 2 AND 16),
  description text NOT NULL CHECK (char_length(trim(description)) >= 10),
  sla_target_hours integer NOT NULL CHECK (sla_target_hours > 0 AND sla_target_hours <= 720),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_departments_slug ON public.departments (slug);
CREATE INDEX IF NOT EXISTS idx_departments_active ON public.departments (is_active);

CREATE TABLE IF NOT EXISTS public.user_departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES public.departments (id) ON DELETE CASCADE,
  is_primary boolean NOT NULL DEFAULT false,
  assigned_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_departments_unique_membership UNIQUE (user_id, department_id)
);

CREATE INDEX IF NOT EXISTS idx_user_departments_user_id ON public.user_departments (user_id);
CREATE INDEX IF NOT EXISTS idx_user_departments_department_id ON public.user_departments (department_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_departments_single_primary
  ON public.user_departments (user_id)
  WHERE is_primary = true;

-- -----------------------------------------------------------------------------
-- 4. Triggers for updated_at
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_departments_updated_at ON public.departments;
CREATE TRIGGER trg_departments_updated_at
  BEFORE UPDATE ON public.departments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_departments_updated_at ON public.user_departments;
CREATE TRIGGER trg_user_departments_updated_at
  BEFORE UPDATE ON public.user_departments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Security Helper Functions & Privilege Escalation Guards
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_administrator()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'administrator'
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.prevent_self_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow server/service_role or SQL migrations (when auth.uid() is NULL)
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active) THEN
    IF NOT public.is_administrator() THEN
      RAISE EXCEPTION 'Forbidden: only active administrators may change profile role or active status.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_self_role_escalation();

-- Provision citizen profile automatically on auth.users signup.
-- Client-provided role metadata is intentionally ignored; every signup starts as 'citizen'.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  derived_name text;
BEGIN
  derived_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'CivicLens User'
  );

  INSERT INTO public.profiles (id, email, full_name, role, is_active)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    derived_name,
    'citizen',
    true
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 6. Row Level Security (RLS)
-- -----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_departments ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_administrator());

DROP POLICY IF EXISTS profiles_update_own_or_admin ON public.profiles;
CREATE POLICY profiles_update_own_or_admin
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = id OR public.is_administrator())
  WITH CHECK (auth.uid() = id OR public.is_administrator());

DROP POLICY IF EXISTS profiles_insert_admin_only ON public.profiles;
CREATE POLICY profiles_insert_admin_only
  ON public.profiles
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_administrator());

DROP POLICY IF EXISTS profiles_delete_admin_only ON public.profiles;
CREATE POLICY profiles_delete_admin_only
  ON public.profiles
  FOR DELETE
  TO authenticated
  USING (public.is_administrator());

-- Departments Policies
DROP POLICY IF EXISTS departments_select_public ON public.departments;
CREATE POLICY departments_select_public
  ON public.departments
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true OR public.is_administrator());

DROP POLICY IF EXISTS departments_insert_admin_only ON public.departments;
CREATE POLICY departments_insert_admin_only
  ON public.departments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_administrator());

DROP POLICY IF EXISTS departments_update_admin_only ON public.departments;
CREATE POLICY departments_update_admin_only
  ON public.departments
  FOR UPDATE
  TO authenticated
  USING (public.is_administrator())
  WITH CHECK (public.is_administrator());

DROP POLICY IF EXISTS departments_delete_admin_only ON public.departments;
CREATE POLICY departments_delete_admin_only
  ON public.departments
  FOR DELETE
  TO authenticated
  USING (public.is_administrator());

-- User Departments Policies
DROP POLICY IF EXISTS user_departments_select_own_or_admin ON public.user_departments;
CREATE POLICY user_departments_select_own_or_admin
  ON public.user_departments
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR public.is_administrator());

DROP POLICY IF EXISTS user_departments_insert_admin_only ON public.user_departments;
CREATE POLICY user_departments_insert_admin_only
  ON public.user_departments
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_administrator());

DROP POLICY IF EXISTS user_departments_update_admin_only ON public.user_departments;
CREATE POLICY user_departments_update_admin_only
  ON public.user_departments
  FOR UPDATE
  TO authenticated
  USING (public.is_administrator())
  WITH CHECK (public.is_administrator());

DROP POLICY IF EXISTS user_departments_delete_admin_only ON public.user_departments;
CREATE POLICY user_departments_delete_admin_only
  ON public.user_departments
  FOR DELETE
  TO authenticated
  USING (public.is_administrator());
