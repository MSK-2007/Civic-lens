-- =============================================================================
-- CivicLens Phase 03: Core Complaint Management, Storage, History & Notifications
-- Preserves all Phase 01 and Phase 02 tables, data, triggers, and RLS policies.
-- Safe & idempotent migration.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Domain Enums & Reference Number Sequence
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'complaint_status') THEN
    CREATE TYPE public.complaint_status AS ENUM (
      'Reported',
      'Under Review',
      'Assigned',
      'In Progress',
      'Awaiting External Action',
      'Resolved',
      'Reopened'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'complaint_priority') THEN
    CREATE TYPE public.complaint_priority AS ENUM (
      'Critical',
      'High',
      'Medium',
      'Low'
    );
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type') THEN
    CREATE TYPE public.notification_type AS ENUM (
      'complaint_submitted',
      'complaint_assigned',
      'complaint_status_changed',
      'complaint_reopened'
    );
  END IF;
END
$$;

CREATE SEQUENCE IF NOT EXISTS public.complaint_ref_seq
  AS bigint
  INCREMENT BY 1
  START WITH 1
  NO MAXVALUE
  NO CYCLE;

-- -----------------------------------------------------------------------------
-- 2. Workflow State Machine Helper (mirrors @civiclens/business-logic)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_valid_complaint_status_transition(
  p_from public.complaint_status,
  p_to public.complaint_status
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE p_from
    WHEN 'Reported' THEN p_to IN ('Under Review', 'Assigned')
    WHEN 'Under Review' THEN p_to IN ('Assigned', 'In Progress', 'Awaiting External Action', 'Resolved')
    WHEN 'Assigned' THEN p_to IN ('In Progress', 'Awaiting External Action', 'Under Review')
    WHEN 'In Progress' THEN p_to IN ('Awaiting External Action', 'Resolved', 'Assigned')
    WHEN 'Awaiting External Action' THEN p_to IN ('In Progress', 'Resolved')
    WHEN 'Resolved' THEN p_to IN ('Reopened')
    WHEN 'Reopened' THEN p_to IN ('Under Review', 'Assigned', 'In Progress')
    ELSE false
  END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Core Tables
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_number text NOT NULL UNIQUE CHECK (reference_number ~ '^CL-\d{4}-\d{6,}$'),
  reporter_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  department_id uuid NOT NULL REFERENCES public.departments (id) ON DELETE RESTRICT,
  category public.department_category NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 5 AND 160),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 15 AND 4000),
  status public.complaint_status NOT NULL DEFAULT 'Reported',
  priority public.complaint_priority NOT NULL DEFAULT 'Medium',
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  address text CHECK (address IS NULL OR char_length(trim(address)) <= 300),
  ward text CHECK (ward IS NULL OR char_length(trim(ward)) <= 100),
  current_assignee_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  sla_due_at timestamptz NOT NULL DEFAULT (now() + interval '48 hours'),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_complaints_reporter_created
  ON public.complaints (reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_department_status_created
  ON public.complaints (department_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_assignee_status
  ON public.complaints (current_assignee_id, status)
  WHERE current_assignee_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_complaints_status_priority_created
  ON public.complaints (status, priority, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_sla_due
  ON public.complaints (sla_due_at ASC)
  WHERE status <> 'Resolved';
CREATE INDEX IF NOT EXISTS idx_complaints_search_fts
  ON public.complaints
  USING gin (
    to_tsvector(
      'english',
      reference_number || ' ' || title || ' ' || description || ' ' || COALESCE(address, '') || ' ' || COALESCE(ward, '')
    )
  );

CREATE TABLE IF NOT EXISTS public.complaint_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints (id) ON DELETE CASCADE,
  department_id uuid NOT NULL REFERENCES public.departments (id) ON DELETE RESTRICT,
  assignee_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  notes text CHECK (notes IS NULL OR char_length(trim(notes)) <= 1000),
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  unassigned_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_complaint_assignments_complaint
  ON public.complaint_assignments (complaint_id, assigned_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaint_assignments_assignee_active
  ON public.complaint_assignments (assignee_id, is_active);
CREATE UNIQUE INDEX IF NOT EXISTS idx_complaint_assignments_single_active
  ON public.complaint_assignments (complaint_id)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.complaint_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints (id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  storage_bucket text NOT NULL DEFAULT 'complaint-attachments' CHECK (storage_bucket = 'complaint-attachments'),
  storage_path text NOT NULL CHECK (char_length(trim(storage_path)) BETWEEN 5 AND 500),
  original_filename text NOT NULL CHECK (char_length(trim(original_filename)) BETWEEN 1 AND 255),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 26214400),
  caption text CHECK (caption IS NULL OR char_length(trim(caption)) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT complaint_attachments_unique_path UNIQUE (storage_bucket, storage_path)
);

CREATE INDEX IF NOT EXISTS idx_complaint_attachments_complaint
  ON public.complaint_attachments (complaint_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.complaint_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id uuid NOT NULL REFERENCES public.complaints (id) ON DELETE CASCADE,
  from_status public.complaint_status,
  to_status public.complaint_status NOT NULL,
  changed_by uuid NOT NULL REFERENCES public.profiles (id) ON DELETE RESTRICT,
  reason text CHECK (reason IS NULL OR char_length(trim(reason)) <= 1000),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_complaint_status_history_complaint
  ON public.complaint_status_history (complaint_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  complaint_id uuid REFERENCES public.complaints (id) ON DELETE CASCADE,
  type public.notification_type NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 160),
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 2 AND 500),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_read boolean NOT NULL DEFAULT false,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient_unread
  ON public.notifications (recipient_id, is_read, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. Complaint Reference, Field Protection & Immutability Triggers
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.prepare_complaint_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dept public.departments%ROWTYPE;
BEGIN
  SELECT * INTO v_dept
  FROM public.departments
  WHERE id = NEW.department_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target department is inactive or does not exist.';
  END IF;

  IF NEW.category IS DISTINCT FROM v_dept.category THEN
    RAISE EXCEPTION 'Complaint category % does not match department % category %.', NEW.category, v_dept.code, v_dept.category;
  END IF;

  IF NEW.reference_number IS NULL OR trim(NEW.reference_number) = '' THEN
    NEW.reference_number :=
      'CL-' || to_char(COALESCE(NEW.created_at, now()) AT TIME ZONE 'UTC', 'YYYY') || '-' ||
      lpad(nextval('public.complaint_ref_seq')::text, 6, '0');
  END IF;

  NEW.sla_due_at := COALESCE(NEW.created_at, now()) + make_interval(hours => v_dept.sla_target_hours);
  NEW.title := trim(NEW.title);
  NEW.description := trim(NEW.description);
  NEW.address := NULLIF(trim(COALESCE(NEW.address, '')), '');
  NEW.ward := NULLIF(trim(COALESCE(NEW.ward, '')), '');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_prepare_insert ON public.complaints;
CREATE TRIGGER trg_complaints_prepare_insert
  BEFORE INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.prepare_complaint_before_insert();

CREATE OR REPLACE FUNCTION public.protect_complaint_fields_on_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
BEGIN
  -- Always preserve immutable identity/provenance columns
  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.reference_number IS DISTINCT FROM OLD.reference_number
    OR NEW.reporter_id IS DISTINCT FROM OLD.reporter_id
    OR NEW.department_id IS DISTINCT FROM OLD.department_id
    OR NEW.category IS DISTINCT FROM OLD.category
    OR NEW.sla_due_at IS DISTINCT FROM OLD.sla_due_at
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Forbidden: immutable complaint fields (reference, reporter, department, category, SLA) cannot be modified.';
  END IF;

  -- Enforce status transitions whenever status changes
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF NOT public.is_valid_complaint_status_transition(OLD.status, NEW.status) THEN
      RAISE EXCEPTION 'Invalid complaint status transition from % to %.', OLD.status, NEW.status;
    END IF;
  END IF;

  -- Only allow workflow mutations when running inside a privileged server/RPC role (never 'anon' or 'authenticated'),
  -- eliminating any client-controlled app.complaint_rpc_active bypass.
  IF current_user NOT IN ('anon', 'authenticated')
    AND (current_setting('app.complaint_rpc_active', true) = 'true' OR auth.uid() IS NULL)
  THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Forbidden: inactive or unknown user.';
  END IF;

  -- Reject all direct PostgREST mutations to workflow-managed columns so status history,
  -- assignments, resolved_at, and notifications stay strictly consistent via transactional RPCs.
  IF NEW.status IS DISTINCT FROM OLD.status
    OR NEW.current_assignee_id IS DISTINCT FROM OLD.current_assignee_id
    OR NEW.resolved_at IS DISTINCT FROM OLD.resolved_at
  THEN
    RAISE EXCEPTION 'Forbidden: status, current_assignee_id, and resolved_at mutations must execute via transactional workflow RPCs.';
  END IF;

  IF v_actor.role = 'citizen' THEN
    IF OLD.reporter_id <> v_actor.id THEN
      RAISE EXCEPTION 'Forbidden: citizens can only access their own complaints.';
    END IF;

    IF NEW.priority IS DISTINCT FROM OLD.priority
      OR NEW.title IS DISTINCT FROM OLD.title
      OR NEW.description IS DISTINCT FROM OLD.description
      OR NEW.latitude IS DISTINCT FROM OLD.latitude
      OR NEW.longitude IS DISTINCT FROM OLD.longitude
      OR NEW.address IS DISTINCT FROM OLD.address
      OR NEW.ward IS DISTINCT FROM OLD.ward
    THEN
      RAISE EXCEPTION 'Forbidden: citizens cannot modify protected complaint fields.';
    END IF;
  ELSIF v_actor.role = 'department_officer' THEN
    IF NOT public.is_active_department_officer(OLD.department_id) THEN
      RAISE EXCEPTION 'Forbidden: officer is not assigned to this complaint department.';
    END IF;

    IF NEW.priority IS DISTINCT FROM OLD.priority THEN
      RAISE EXCEPTION 'Forbidden: priority changes are reserved for authorized workflows.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_protect_fields ON public.complaints;
CREATE TRIGGER trg_complaints_protect_fields
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_complaint_fields_on_update();

CREATE OR REPLACE FUNCTION public.protect_notification_fields_on_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.recipient_id IS DISTINCT FROM OLD.recipient_id
    OR NEW.complaint_id IS DISTINCT FROM OLD.complaint_id
    OR NEW.type IS DISTINCT FROM OLD.type
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.body IS DISTINCT FROM OLD.body
    OR NEW.metadata IS DISTINCT FROM OLD.metadata
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  THEN
    RAISE EXCEPTION 'Forbidden: notification content fields are immutable.';
  END IF;

  IF NEW.is_read = true AND NEW.read_at IS NULL THEN
    NEW.read_at := now();
  ELSIF NEW.is_read = false THEN
    NEW.read_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_protect_fields ON public.notifications;
CREATE TRIGGER trg_notifications_protect_fields
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_notification_fields_on_update();

-- -----------------------------------------------------------------------------
-- 5. Authorization Helper Functions
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.can_view_complaint(target_complaint_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.complaints c
    JOIN public.profiles p ON p.id = auth.uid()
    WHERE c.id = target_complaint_id
      AND p.is_active = true
      AND (
        c.reporter_id = auth.uid()
        OR public.is_administrator()
        OR public.is_active_department_officer(c.department_id)
      )
  );
$$;

-- Safe short-circuiting Storage path validator: enforces canonical <department_id>/<complaint_id>/<filename>
-- structure with strict RFC-4122 UUID regex checks BEFORE casting ::uuid.
CREATE OR REPLACE FUNCTION public.can_access_complaint_storage_object(p_object_name text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_uuid_regex constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_folders text[];
  v_dept_id uuid;
  v_complaint_id uuid;
  v_actor public.profiles%ROWTYPE;
  v_complaint public.complaints%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR p_object_name IS NULL THEN
    RETURN false;
  END IF;

  v_folders := storage.foldername(p_object_name);
  IF v_folders IS NULL OR array_length(v_folders, 1) IS DISTINCT FROM 2 THEN
    RETURN false;
  END IF;

  IF NULLIF(trim(split_part(p_object_name, '/', 3)), '') IS NULL THEN
    RETURN false;
  END IF;

  IF NOT (v_folders[1] ~* v_uuid_regex AND v_folders[2] ~* v_uuid_regex) THEN
    RETURN false;
  END IF;

  v_dept_id := v_folders[1]::uuid;
  v_complaint_id := v_folders[2]::uuid;

  SELECT * INTO v_actor
  FROM public.profiles
  WHERE id = auth.uid() AND is_active = true;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = v_complaint_id
    AND department_id = v_dept_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  RETURN (
    v_actor.role = 'administrator'
    OR v_complaint.reporter_id = v_actor.id
    OR public.is_active_department_officer(v_complaint.department_id)
  );
END;
$$;

-- Safe short-circuiting Storage DELETE validator: eliminates inline ::uuid casts in policy expressions.
CREATE OR REPLACE FUNCTION public.can_delete_complaint_storage_object(
  p_object_name text,
  p_object_owner uuid
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_folders text[];
  v_complaint_id uuid;
  v_status public.complaint_status;
BEGIN
  IF NOT public.can_access_complaint_storage_object(p_object_name) THEN
    RETURN false;
  END IF;

  IF public.is_administrator() THEN
    RETURN true;
  END IF;

  IF p_object_owner IS DISTINCT FROM auth.uid() THEN
    RETURN false;
  END IF;

  v_folders := storage.foldername(p_object_name);
  v_complaint_id := v_folders[2]::uuid;

  SELECT c.status INTO v_status
  FROM public.complaints c
  WHERE c.id = v_complaint_id;

  RETURN v_status = 'Reported';
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Transactional PostgreSQL RPCs (Create, Assign, Status Transition, Attachment)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_complaint_with_history(
  p_category public.department_category,
  p_title text,
  p_description text,
  p_latitude double precision,
  p_longitude double precision,
  p_address text DEFAULT NULL,
  p_ward text DEFAULT NULL
)
RETURNS public.complaints
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_dept public.departments%ROWTYPE;
  v_complaint public.complaints%ROWTYPE;
  v_officer_count integer := 0;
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

  SELECT * INTO v_dept
  FROM public.departments
  WHERE category = p_category AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target department for category % is inactive or does not exist.', p_category;
  END IF;

  PERFORM set_config('app.complaint_rpc_active', 'true', true);

  INSERT INTO public.complaints (
    reporter_id,
    department_id,
    category,
    title,
    description,
    status,
    priority,
    latitude,
    longitude,
    address,
    ward
  )
  VALUES (
    v_actor.id,
    v_dept.id,
    v_dept.category,
    p_title,
    p_description,
    'Reported',
    'Medium',
    p_latitude,
    p_longitude,
    p_address,
    p_ward
  )
  RETURNING * INTO v_complaint;

  -- Exactly one initial history entry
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
    NULL,
    'Reported',
    v_actor.id,
    'Complaint submitted',
    jsonb_build_object('referenceNumber', v_complaint.reference_number, 'departmentCode', v_dept.code)
  );

  -- Reporter confirmation notification
  INSERT INTO public.notifications (
    recipient_id,
    complaint_id,
    type,
    title,
    body,
    metadata
  )
  VALUES (
    v_actor.id,
    v_complaint.id,
    'complaint_submitted',
    'Complaint ' || v_complaint.reference_number || ' submitted',
    'Your issue "' || left(v_complaint.title, 90) || '" was routed to ' || v_dept.name || '.',
    jsonb_build_object('referenceNumber', v_complaint.reference_number, 'departmentId', v_dept.id, 'status', 'Reported')
  );

  -- Notify active officers assigned to target department (excluding reporter if self-officer)
  INSERT INTO public.notifications (
    recipient_id,
    complaint_id,
    type,
    title,
    body,
    metadata
  )
  SELECT DISTINCT
    ud.user_id,
    v_complaint.id,
    'complaint_submitted',
    'New ' || v_dept.code || ' complaint ' || v_complaint.reference_number,
    left(v_complaint.title, 120),
    jsonb_build_object('referenceNumber', v_complaint.reference_number, 'departmentId', v_dept.id, 'status', 'Reported')
  FROM public.user_departments ud
  JOIN public.profiles p ON p.id = ud.user_id
  WHERE ud.department_id = v_dept.id
    AND ud.is_active = true
    AND p.is_active = true
    AND p.role IN ('department_officer', 'administrator')
    AND ud.user_id <> v_actor.id;

  GET DIAGNOSTICS v_officer_count = ROW_COUNT;

  -- If no department officers are currently assigned, notify active administrators
  IF v_officer_count = 0 THEN
    INSERT INTO public.notifications (
      recipient_id,
      complaint_id,
      type,
      title,
      body,
      metadata
    )
    SELECT
      p.id,
      v_complaint.id,
      'complaint_submitted',
      'Unstaffed ' || v_dept.code || ' complaint ' || v_complaint.reference_number,
      left(v_complaint.title, 120),
      jsonb_build_object('referenceNumber', v_complaint.reference_number, 'departmentId', v_dept.id, 'status', 'Reported')
    FROM public.profiles p
    WHERE p.role = 'administrator'
      AND p.is_active = true
      AND p.id <> v_actor.id;
  END IF;

  RETURN v_complaint;
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_complaint_to_officer(
  p_complaint_id uuid,
  p_assignee_id uuid,
  p_notes text DEFAULT NULL
)
RETURNS public.complaint_assignments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_complaint public.complaints%ROWTYPE;
  v_assignee public.profiles%ROWTYPE;
  v_assignment public.complaint_assignments%ROWTYPE;
  v_clean_notes text;
  v_next_status public.complaint_status;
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

  -- Lock target complaint row to serialize concurrent assignments
  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint % does not exist.', p_complaint_id;
  END IF;

  IF NOT (
    v_actor.role = 'administrator'
    OR (v_actor.role = 'department_officer' AND public.is_active_department_officer(v_complaint.department_id))
  ) THEN
    RAISE EXCEPTION 'Forbidden: not authorized to assign complaints for this department.';
  END IF;

  SELECT * INTO v_assignee
  FROM public.profiles
  WHERE id = p_assignee_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assignee profile % is inactive or does not exist.', p_assignee_id;
  END IF;

  IF NOT (
    v_assignee.role = 'administrator'
    OR EXISTS (
      SELECT 1
      FROM public.user_departments ud
      WHERE ud.user_id = p_assignee_id
        AND ud.department_id = v_complaint.department_id
        AND ud.is_active = true
    )
  ) THEN
    RAISE EXCEPTION 'Forbidden: assignee does not hold an active membership in the complaint department.';
  END IF;

  v_clean_notes := NULLIF(trim(COALESCE(p_notes, '')), '');

  -- Deactivate any active assignment cleanly inside the lock
  UPDATE public.complaint_assignments
  SET is_active = false,
      unassigned_at = now()
  WHERE complaint_id = p_complaint_id
    AND is_active = true;

  INSERT INTO public.complaint_assignments (
    complaint_id,
    department_id,
    assignee_id,
    assigned_by,
    notes,
    is_active
  )
  VALUES (
    v_complaint.id,
    v_complaint.department_id,
    p_assignee_id,
    v_actor.id,
    v_clean_notes,
    true
  )
  RETURNING * INTO v_assignment;

  v_next_status := CASE
    WHEN v_complaint.status IN ('Reported', 'Under Review', 'Reopened') THEN 'Assigned'::public.complaint_status
    ELSE v_complaint.status
  END;

  PERFORM set_config('app.complaint_rpc_active', 'true', true);

  UPDATE public.complaints
  SET current_assignee_id = p_assignee_id,
      status = v_next_status,
      resolved_at = CASE WHEN v_next_status = 'Assigned' AND v_complaint.status = 'Reopened' THEN NULL ELSE resolved_at END
  WHERE id = v_complaint.id;

  IF v_next_status IS DISTINCT FROM v_complaint.status THEN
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
      v_next_status,
      v_actor.id,
      COALESCE(v_clean_notes, 'Assigned to ' || v_assignee.full_name),
      jsonb_build_object('assigneeId', p_assignee_id, 'assignmentId', v_assignment.id)
    );
  END IF;

  -- Notify assignee (avoid duplicate notification if assigning to self)
  IF p_assignee_id <> v_actor.id THEN
    INSERT INTO public.notifications (
      recipient_id,
      complaint_id,
      type,
      title,
      body,
      metadata
    )
    VALUES (
      p_assignee_id,
      v_complaint.id,
      'complaint_assigned',
      'Assigned complaint ' || v_complaint.reference_number,
      'You have been assigned: "' || left(v_complaint.title, 100) || '".',
      jsonb_build_object('referenceNumber', v_complaint.reference_number, 'assignmentId', v_assignment.id, 'status', v_next_status)
    );
  END IF;

  -- Notify reporter (avoid duplicate if reporter is actor or assignee)
  IF v_complaint.reporter_id <> v_actor.id AND v_complaint.reporter_id <> p_assignee_id THEN
    INSERT INTO public.notifications (
      recipient_id,
      complaint_id,
      type,
      title,
      body,
      metadata
    )
    VALUES (
      v_complaint.reporter_id,
      v_complaint.id,
      'complaint_assigned',
      'Officer assigned to ' || v_complaint.reference_number,
      'Your complaint has been assigned to ' || v_assignee.full_name || '.',
      jsonb_build_object('referenceNumber', v_complaint.reference_number, 'assigneeId', p_assignee_id, 'status', v_next_status)
    );
  END IF;

  IF v_actor.role = 'administrator' THEN
    INSERT INTO public.admin_audit_logs (
      actor_id,
      actor_role,
      action,
      target_user_id,
      target_department_id,
      metadata
    )
    VALUES (
      v_actor.id,
      v_actor.role,
      'complaint.assigned',
      p_assignee_id,
      v_complaint.department_id,
      jsonb_build_object(
        'complaintId', v_complaint.id,
        'referenceNumber', v_complaint.reference_number,
        'assignmentId', v_assignment.id,
        'notes', v_clean_notes
      )
    );
  END IF;

  RETURN v_assignment;
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_complaint_status(
  p_complaint_id uuid,
  p_to_status public.complaint_status,
  p_reason text DEFAULT NULL
)
RETURNS public.complaints
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_complaint public.complaints%ROWTYPE;
  v_updated public.complaints%ROWTYPE;
  v_clean_reason text;
  v_notif_type public.notification_type;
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

  -- Lock complaint row to serialize concurrent status updates
  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint % does not exist.', p_complaint_id;
  END IF;

  IF v_complaint.status = p_to_status THEN
    RAISE EXCEPTION 'Complaint is already in status %.', p_to_status;
  END IF;

  IF NOT public.is_valid_complaint_status_transition(v_complaint.status, p_to_status) THEN
    RAISE EXCEPTION 'Invalid complaint status transition from % to %.', v_complaint.status, p_to_status;
  END IF;

  v_clean_reason := NULLIF(trim(COALESCE(p_reason, '')), '');

  IF v_actor.role = 'citizen' THEN
    IF v_complaint.reporter_id <> v_actor.id THEN
      RAISE EXCEPTION 'Forbidden: citizens can only modify their own complaints.';
    END IF;
    IF NOT (v_complaint.status = 'Resolved' AND p_to_status = 'Reopened') THEN
      RAISE EXCEPTION 'Forbidden: citizens may only reopen Resolved complaints.';
    END IF;
    IF v_clean_reason IS NULL OR char_length(v_clean_reason) < 5 THEN
      RAISE EXCEPTION 'A reason of at least 5 characters is required to reopen a resolved complaint.';
    END IF;
  ELSIF v_actor.role = 'department_officer' THEN
    IF NOT public.is_active_department_officer(v_complaint.department_id) THEN
      RAISE EXCEPTION 'Forbidden: officer is not assigned to this complaint department.';
    END IF;
    IF p_to_status IN ('Reopened', 'Awaiting External Action') AND (v_clean_reason IS NULL OR char_length(v_clean_reason) < 5) THEN
      RAISE EXCEPTION 'A reason of at least 5 characters is required for status %.', p_to_status;
    END IF;
  ELSIF v_actor.role = 'administrator' THEN
    IF p_to_status IN ('Reopened', 'Awaiting External Action') AND (v_clean_reason IS NULL OR char_length(v_clean_reason) < 5) THEN
      RAISE EXCEPTION 'A reason of at least 5 characters is required for status %.', p_to_status;
    END IF;
  ELSE
    RAISE EXCEPTION 'Forbidden: unrecognized role.';
  END IF;

  PERFORM set_config('app.complaint_rpc_active', 'true', true);

  UPDATE public.complaints
  SET status = p_to_status,
      resolved_at = CASE
        WHEN p_to_status = 'Resolved' THEN now()
        WHEN p_to_status = 'Reopened' THEN NULL
        ELSE resolved_at
      END
  WHERE id = v_complaint.id
  RETURNING * INTO v_updated;

  -- Exactly one status history row per transition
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
    p_to_status,
    v_actor.id,
    v_clean_reason,
    jsonb_build_object('actorRole', v_actor.role)
  );

  v_notif_type := CASE
    WHEN p_to_status = 'Reopened' THEN 'complaint_reopened'::public.notification_type
    ELSE 'complaint_status_changed'::public.notification_type
  END;

  -- Notify reporter if someone else changed status
  IF v_complaint.reporter_id <> v_actor.id THEN
    INSERT INTO public.notifications (
      recipient_id,
      complaint_id,
      type,
      title,
      body,
      metadata
    )
    VALUES (
      v_complaint.reporter_id,
      v_complaint.id,
      v_notif_type,
      'Complaint ' || v_complaint.reference_number || ' is now ' || p_to_status::text,
      COALESCE(v_clean_reason, 'Status updated from ' || v_complaint.status::text || ' to ' || p_to_status::text || '.'),
      jsonb_build_object('referenceNumber', v_complaint.reference_number, 'fromStatus', v_complaint.status, 'toStatus', p_to_status)
    );
  END IF;

  -- Notify active assignee if someone else changed status (and avoid duplicate if reporter == assignee)
  IF v_complaint.current_assignee_id IS NOT NULL
    AND v_complaint.current_assignee_id <> v_actor.id
    AND v_complaint.current_assignee_id <> v_complaint.reporter_id
  THEN
    INSERT INTO public.notifications (
      recipient_id,
      complaint_id,
      type,
      title,
      body,
      metadata
    )
    VALUES (
      v_complaint.current_assignee_id,
      v_complaint.id,
      v_notif_type,
      'Complaint ' || v_complaint.reference_number || ' moved to ' || p_to_status::text,
      COALESCE(v_clean_reason, 'Status updated from ' || v_complaint.status::text || ' to ' || p_to_status::text || '.'),
      jsonb_build_object('referenceNumber', v_complaint.reference_number, 'fromStatus', v_complaint.status, 'toStatus', p_to_status)
    );
  ELSIF p_to_status = 'Reopened' AND v_complaint.current_assignee_id IS NULL THEN
    -- If reopened and currently unassigned, notify active department officers
    INSERT INTO public.notifications (
      recipient_id,
      complaint_id,
      type,
      title,
      body,
      metadata
    )
    SELECT DISTINCT
      ud.user_id,
      v_complaint.id,
      'complaint_reopened'::public.notification_type,
      'Reopened complaint ' || v_complaint.reference_number,
      COALESCE(v_clean_reason, 'Citizen reopened resolved complaint.'),
      jsonb_build_object('referenceNumber', v_complaint.reference_number, 'fromStatus', v_complaint.status, 'toStatus', p_to_status)
    FROM public.user_departments ud
    JOIN public.profiles p ON p.id = ud.user_id
    WHERE ud.department_id = v_complaint.department_id
      AND ud.is_active = true
      AND p.is_active = true
      AND ud.user_id <> v_actor.id;
  END IF;

  IF v_actor.role = 'administrator' THEN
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
      'complaint.status.updated',
      v_complaint.department_id,
      jsonb_build_object(
        'complaintId', v_complaint.id,
        'referenceNumber', v_complaint.reference_number,
        'fromStatus', v_complaint.status,
        'toStatus', p_to_status,
        'reason', v_clean_reason
      )
    );
  END IF;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_complaint_attachment(
  p_attachment_id uuid,
  p_complaint_id uuid,
  p_storage_path text,
  p_original_filename text,
  p_mime_type text,
  p_size_bytes integer,
  p_caption text DEFAULT NULL
)
RETURNS public.complaint_attachments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_complaint public.complaints%ROWTYPE;
  v_existing_count integer;
  v_expected_prefix text;
  v_storage_size bigint;
  v_storage_mime text;
  v_attachment public.complaint_attachments%ROWTYPE;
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

  -- Lock complaint row to enforce attachment cap atomically
  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint % does not exist.', p_complaint_id;
  END IF;

  IF NOT (
    v_complaint.reporter_id = v_actor.id
    OR v_actor.role = 'administrator'
    OR public.is_active_department_officer(v_complaint.department_id)
  ) THEN
    RAISE EXCEPTION 'Forbidden: not authorized to attach files to this complaint.';
  END IF;

  v_expected_prefix := v_complaint.department_id::text || '/' || v_complaint.id::text || '/' || p_attachment_id::text || '_';
  IF left(p_storage_path, char_length(v_expected_prefix)) <> v_expected_prefix
    OR strpos(substr(p_storage_path, char_length(v_expected_prefix) + 1), '/') > 0
  THEN
    RAISE EXCEPTION 'Invalid storage path prefix or folder depth for complaint attachment.';
  END IF;

  SELECT count(*) INTO v_existing_count
  FROM public.complaint_attachments
  WHERE complaint_id = v_complaint.id;

  IF v_existing_count >= 5 THEN
    RAISE EXCEPTION 'Maximum of 5 attachments per complaint reached.';
  END IF;

  -- Verify uploaded object exists in storage.objects and validate actual size/MIME
  SELECT
    NULLIF((o.metadata ->> 'size'), '')::bigint,
    NULLIF((o.metadata ->> 'mimetype'), '')
  INTO v_storage_size, v_storage_mime
  FROM storage.objects o
  WHERE o.bucket_id = 'complaint-attachments'
    AND o.name = p_storage_path;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Uploaded file was not found in private complaint-attachments storage.';
  END IF;

  v_storage_size := COALESCE(v_storage_size, p_size_bytes::bigint);
  v_storage_mime := COALESCE(v_storage_mime, p_mime_type);

  IF v_storage_size < 1 OR v_storage_size > 26214400 THEN
    RAISE EXCEPTION 'Uploaded file size % exceeds permitted 25 MiB limit.', v_storage_size;
  END IF;

  IF v_storage_mime NOT IN ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') THEN
    RAISE EXCEPTION 'Uploaded MIME type % is not permitted.', v_storage_mime;
  END IF;

  IF p_mime_type IS DISTINCT FROM v_storage_mime THEN
    RAISE EXCEPTION 'Declared MIME type % does not match stored object MIME %.', p_mime_type, v_storage_mime;
  END IF;

  INSERT INTO public.complaint_attachments (
    id,
    complaint_id,
    uploaded_by,
    storage_bucket,
    storage_path,
    original_filename,
    mime_type,
    size_bytes,
    caption
  )
  VALUES (
    p_attachment_id,
    v_complaint.id,
    v_actor.id,
    'complaint-attachments',
    p_storage_path,
    trim(p_original_filename),
    v_storage_mime,
    v_storage_size::integer,
    NULLIF(trim(COALESCE(p_caption, '')), '')
  )
  RETURNING * INTO v_attachment;

  RETURN v_attachment;
END;
$$;

CREATE OR REPLACE FUNCTION public.cleanup_abandoned_complaint_uploads(
  p_older_than interval DEFAULT interval '24 hours'
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $$
DECLARE
  v_deleted_count integer := 0;
BEGIN
  DELETE FROM storage.objects o
  WHERE o.bucket_id = 'complaint-attachments'
    AND o.created_at < (now() - p_older_than)
    AND NOT EXISTS (
      SELECT 1
      FROM public.complaint_attachments a
      WHERE a.storage_bucket = 'complaint-attachments'
        AND a.storage_path = o.name
    );

  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;
  RETURN v_deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.is_valid_complaint_status_transition(public.complaint_status, public.complaint_status) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_valid_complaint_status_transition(public.complaint_status, public.complaint_status) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_valid_complaint_status_transition(public.complaint_status, public.complaint_status) TO authenticated;

REVOKE ALL ON FUNCTION public.can_view_complaint(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_view_complaint(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.can_view_complaint(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.can_access_complaint_storage_object(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_access_complaint_storage_object(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.can_access_complaint_storage_object(text) TO authenticated;

REVOKE ALL ON FUNCTION public.can_delete_complaint_storage_object(text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.can_delete_complaint_storage_object(text, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.can_delete_complaint_storage_object(text, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.create_complaint_with_history(public.department_category, text, text, double precision, double precision, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_complaint_with_history(public.department_category, text, text, double precision, double precision, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.create_complaint_with_history(public.department_category, text, text, double precision, double precision, text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.assign_complaint_to_officer(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.assign_complaint_to_officer(uuid, uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.assign_complaint_to_officer(uuid, uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.transition_complaint_status(uuid, public.complaint_status, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.transition_complaint_status(uuid, public.complaint_status, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.transition_complaint_status(uuid, public.complaint_status, text) TO authenticated;

REVOKE ALL ON FUNCTION public.finalize_complaint_attachment(uuid, uuid, text, text, text, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finalize_complaint_attachment(uuid, uuid, text, text, text, integer, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.finalize_complaint_attachment(uuid, uuid, text, text, text, integer, text) TO authenticated;

REVOKE ALL ON FUNCTION public.cleanup_abandoned_complaint_uploads(interval) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.cleanup_abandoned_complaint_uploads(interval) FROM anon;
REVOKE ALL ON FUNCTION public.cleanup_abandoned_complaint_uploads(interval) FROM authenticated;

-- -----------------------------------------------------------------------------
-- 7. Row Level Security Policies (Tables)
-- -----------------------------------------------------------------------------
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- complaints policies
DROP POLICY IF EXISTS complaints_select_authorized ON public.complaints;
CREATE POLICY complaints_select_authorized
  ON public.complaints
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = true
        AND (
          reporter_id = auth.uid()
          OR public.is_administrator()
          OR public.is_active_department_officer(department_id)
        )
    )
  );

-- Inserts go through transactional create_complaint_with_history RPC so initial status history & notifications are always atomic
DROP POLICY IF EXISTS complaints_insert_own_active ON public.complaints;

DROP POLICY IF EXISTS complaints_update_authorized ON public.complaints;
CREATE POLICY complaints_update_authorized
  ON public.complaints
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = true
        AND (
          reporter_id = auth.uid()
          OR public.is_administrator()
          OR public.is_active_department_officer(department_id)
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.is_active = true
        AND (
          reporter_id = auth.uid()
          OR public.is_administrator()
          OR public.is_active_department_officer(department_id)
        )
    )
  );

DROP POLICY IF EXISTS complaints_delete_admin_only ON public.complaints;
CREATE POLICY complaints_delete_admin_only
  ON public.complaints
  FOR DELETE
  TO authenticated
  USING (public.is_administrator());

-- complaint_assignments policies (mutations go through assign_complaint_to_officer RPC)
DROP POLICY IF EXISTS complaint_assignments_select_authorized ON public.complaint_assignments;
CREATE POLICY complaint_assignments_select_authorized
  ON public.complaint_assignments
  FOR SELECT
  TO authenticated
  USING (public.can_view_complaint(complaint_id));

DROP POLICY IF EXISTS complaint_assignments_delete_admin_only ON public.complaint_assignments;
CREATE POLICY complaint_assignments_delete_admin_only
  ON public.complaint_assignments
  FOR DELETE
  TO authenticated
  USING (public.is_administrator());

-- complaint_attachments policies (inserts go through finalize_complaint_attachment RPC)
DROP POLICY IF EXISTS complaint_attachments_select_authorized ON public.complaint_attachments;
CREATE POLICY complaint_attachments_select_authorized
  ON public.complaint_attachments
  FOR SELECT
  TO authenticated
  USING (public.can_view_complaint(complaint_id));

DROP POLICY IF EXISTS complaint_attachments_insert_authorized ON public.complaint_attachments;

DROP POLICY IF EXISTS complaint_attachments_delete_authorized ON public.complaint_attachments;
CREATE POLICY complaint_attachments_delete_authorized
  ON public.complaint_attachments
  FOR DELETE
  TO authenticated
  USING (
    public.is_administrator()
    OR (
      uploaded_by = auth.uid()
      AND EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = auth.uid() AND p.is_active = true
      )
      AND EXISTS (
        SELECT 1
        FROM public.complaints c
        WHERE c.id = complaint_id
          AND c.status = 'Reported'
          AND (
            c.reporter_id = auth.uid()
            OR public.is_active_department_officer(c.department_id)
          )
      )
    )
  );

-- complaint_status_history policies (append-only via RPCs; SELECT only for authorized viewers)
DROP POLICY IF EXISTS complaint_status_history_select_authorized ON public.complaint_status_history;
CREATE POLICY complaint_status_history_select_authorized
  ON public.complaint_status_history
  FOR SELECT
  TO authenticated
  USING (public.can_view_complaint(complaint_id));

DROP POLICY IF EXISTS complaint_status_history_insert_authorized ON public.complaint_status_history;

-- notifications policies (suspended users excluded cleanly via active profile check)
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own
  ON public.notifications
  FOR SELECT
  TO authenticated
  USING (
    recipient_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_active = true
    )
  );

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own
  ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (
    recipient_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_active = true
    )
  )
  WITH CHECK (
    recipient_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.is_active = true
    )
  );

-- -----------------------------------------------------------------------------
-- 8. Private Supabase Storage Bucket & storage.objects RLS Policies
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'complaint-attachments',
  'complaint-attachments',
  false,
  26214400,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS storage_complaint_attachments_select ON storage.objects;
CREATE POLICY storage_complaint_attachments_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'complaint-attachments'
    AND public.can_access_complaint_storage_object(name)
  );

DROP POLICY IF EXISTS storage_complaint_attachments_insert ON storage.objects;
CREATE POLICY storage_complaint_attachments_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'complaint-attachments'
    AND public.can_access_complaint_storage_object(name)
  );

DROP POLICY IF EXISTS storage_complaint_attachments_delete ON storage.objects;
CREATE POLICY storage_complaint_attachments_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'complaint-attachments'
    AND public.can_delete_complaint_storage_object(name, owner)
  );

-- -----------------------------------------------------------------------------
-- 9. Supabase Realtime Publication Registration
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'complaints'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.complaints;
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'complaint_status_history'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.complaint_status_history;
    END IF;
  END IF;
END
$$;
