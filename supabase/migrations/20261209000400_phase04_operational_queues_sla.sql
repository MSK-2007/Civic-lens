-- =============================================================================
-- CivicLens Phase 04: Operational Queues, SLA Engine, Escalation & Batch Routing
-- Preserves all Phase 01, Phase 02, and Phase 03 tables, data, and RLS policies.
-- Safe, additive, and idempotent migration.
-- Trusted RPC transaction guard contract: app.complaint_rpc_active = 'true'
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Notification Enum Extension (55P04-safe: top-level ADD VALUE, no same-txn DML)
-- -----------------------------------------------------------------------------
ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'complaint_escalated';

-- -----------------------------------------------------------------------------
-- 2. Additive Escalation Columns & Indexes on public.complaints
-- -----------------------------------------------------------------------------
ALTER TABLE public.complaints
  ADD COLUMN IF NOT EXISTS escalated_at timestamptz,
  ADD COLUMN IF NOT EXISTS escalation_level smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS escalation_reason text;

ALTER TABLE public.complaints
  DROP CONSTRAINT IF EXISTS chk_complaints_escalation_level_range;
ALTER TABLE public.complaints
  ADD CONSTRAINT chk_complaints_escalation_level_range
  CHECK (escalation_level BETWEEN 0 AND 5);

ALTER TABLE public.complaints
  DROP CONSTRAINT IF EXISTS chk_complaints_escalation_reason_length;
ALTER TABLE public.complaints
  ADD CONSTRAINT chk_complaints_escalation_reason_length
  CHECK (escalation_reason IS NULL OR char_length(trim(escalation_reason)) <= 1000);

CREATE INDEX IF NOT EXISTS idx_complaints_open_sla_due
  ON public.complaints (department_id, sla_due_at ASC)
  WHERE status <> 'Resolved';

CREATE INDEX IF NOT EXISTS idx_complaints_escalation
  ON public.complaints (escalation_level DESC, sla_due_at ASC)
  WHERE escalation_level > 0;

-- -----------------------------------------------------------------------------
-- 3. Authoritative SLA Classification Contract (UTC & Null-Safe)
-- Mirrors @civiclens/business-logic computeSlaState():
--   resolved_within_sla | resolved_after_sla | breached | at_risk | on_track
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.compute_complaint_sla_state(
  p_status public.complaint_status,
  p_created_at timestamptz,
  p_sla_due_at timestamptz,
  p_resolved_at timestamptz,
  p_updated_at timestamptz,
  p_sla_target_hours integer DEFAULT 48,
  p_now timestamptz DEFAULT now()
)
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := COALESCE(p_now, now());
  v_deadline timestamptz;
  v_completion timestamptz;
  v_total_window interval;
  v_at_risk_threshold interval;
  v_remaining interval;
BEGIN
  v_deadline := COALESCE(
    p_sla_due_at,
    CASE
      WHEN p_created_at IS NOT NULL THEN
        p_created_at + make_interval(hours => GREATEST(1, COALESCE(p_sla_target_hours, 48)))
      ELSE NULL
    END
  );

  IF p_status = 'Resolved' THEN
    IF v_deadline IS NULL THEN
      RETURN 'resolved_within_sla';
    END IF;
    v_completion := COALESCE(p_resolved_at, p_updated_at, v_now);
    IF v_completion <= v_deadline THEN
      RETURN 'resolved_within_sla';
    END IF;
    RETURN 'resolved_after_sla';
  END IF;

  IF v_deadline IS NULL THEN
    RETURN 'on_track';
  END IF;

  IF v_now > v_deadline THEN
    RETURN 'breached';
  END IF;

  v_remaining := v_deadline - v_now;
  IF p_created_at IS NOT NULL AND v_deadline > p_created_at THEN
    v_total_window := v_deadline - p_created_at;
  ELSE
    v_total_window := make_interval(hours => GREATEST(1, COALESCE(p_sla_target_hours, 48)));
  END IF;

  v_at_risk_threshold := LEAST(interval '4 hours', v_total_window * 0.25);

  IF v_remaining <= v_at_risk_threshold THEN
    RETURN 'at_risk';
  END IF;

  RETURN 'on_track';
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Hardened Complaint Field Protection Trigger (All Interactive Roles)
-- Preserves all Phase 03 protections and closes direct PostgREST priority and
-- escalation field mutations for every interactive role including administrator.
-- -----------------------------------------------------------------------------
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

  -- Only allow workflow/priority/escalation mutations when running inside a privileged server/RPC role
  -- (never 'anon' or 'authenticated'), eliminating any client-controlled app.complaint_rpc_active bypass.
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

  -- Reject all direct PostgREST mutations to workflow-managed, priority, and escalation columns
  -- for every interactive role (including administrator) outside audited transactional RPCs.
  IF NEW.status IS DISTINCT FROM OLD.status
    OR NEW.current_assignee_id IS DISTINCT FROM OLD.current_assignee_id
    OR NEW.resolved_at IS DISTINCT FROM OLD.resolved_at
    OR NEW.priority IS DISTINCT FROM OLD.priority
    OR NEW.escalated_at IS DISTINCT FROM OLD.escalated_at
    OR NEW.escalation_level IS DISTINCT FROM OLD.escalation_level
    OR NEW.escalation_reason IS DISTINCT FROM OLD.escalation_reason
  THEN
    RAISE EXCEPTION 'Forbidden: status, current_assignee_id, resolved_at, priority, and escalation mutations must execute via transactional workflow RPCs.';
  END IF;

  IF v_actor.role = 'citizen' THEN
    IF OLD.reporter_id <> v_actor.id THEN
      RAISE EXCEPTION 'Forbidden: citizens can only access their own complaints.';
    END IF;

    IF NEW.title IS DISTINCT FROM OLD.title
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
  ELSIF v_actor.role <> 'administrator' THEN
    RAISE EXCEPTION 'Forbidden: unrecognized role.';
  END IF;

  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Single-Ticket & Atomic Batch Assignment RPCs
-- -----------------------------------------------------------------------------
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
  v_is_reassignment boolean;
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

  IF v_complaint.status = 'Resolved' THEN
    RAISE EXCEPTION 'Resolved complaints cannot be reassigned unless reopened first.';
  END IF;

  IF NOT (
    v_actor.role = 'administrator'
    OR (v_actor.role = 'department_officer' AND public.is_active_department_officer(v_complaint.department_id))
  ) THEN
    RAISE EXCEPTION 'Forbidden: not authorized to assign complaints for this department.';
  END IF;

  IF v_complaint.current_assignee_id = p_assignee_id THEN
    RAISE EXCEPTION 'Complaint is already assigned to the selected officer.';
  END IF;

  SELECT * INTO v_assignee
  FROM public.profiles
  WHERE id = p_assignee_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assignee profile % is inactive or does not exist.', p_assignee_id;
  END IF;

  IF NOT (
    v_assignee.role = 'administrator'
    OR (
      v_assignee.role = 'department_officer'
      AND EXISTS (
        SELECT 1
        FROM public.user_departments ud
        WHERE ud.user_id = p_assignee_id
          AND ud.department_id = v_complaint.department_id
          AND ud.is_active = true
      )
    )
  ) THEN
    RAISE EXCEPTION 'Forbidden: assignee does not hold an active membership in the complaint department.';
  END IF;

  v_clean_notes := NULLIF(trim(COALESCE(p_notes, '')), '');
  v_is_reassignment := v_complaint.current_assignee_id IS NOT NULL;

  IF v_is_reassignment AND (v_clean_notes IS NULL OR char_length(v_clean_notes) < 5) THEN
    RAISE EXCEPTION 'A reassignment note of at least 5 characters is required when replacing an existing assignee.';
  END IF;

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

  PERFORM set_config('app.complaint_rpc_active', 'false', true);

  IF v_next_status IS DISTINCT FROM v_complaint.status OR v_complaint.current_assignee_id IS NOT NULL THEN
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
      jsonb_build_object(
        'event', CASE WHEN v_complaint.current_assignee_id IS NOT NULL THEN 'complaint_reassigned' ELSE 'complaint_assigned' END,
        'assigneeId', p_assignee_id,
        'assignmentId', v_assignment.id,
        'previousAssigneeId', v_complaint.current_assignee_id
      )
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
        'previousAssigneeId', v_complaint.current_assignee_id,
        'notes', v_clean_notes
      )
    );
  END IF;

  RETURN v_assignment;
END;
$$;

CREATE OR REPLACE FUNCTION public.batch_assign_complaints(
  p_complaint_ids uuid[],
  p_assignee_id uuid,
  p_notes text DEFAULT NULL
)
RETURNS SETOF public.complaint_assignments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_assignee public.profiles%ROWTYPE;
  v_total_ids integer;
  v_distinct_ids integer;
  v_locked_count integer;
  v_clean_notes text;
  v_complaint public.complaints%ROWTYPE;
  v_assignment public.complaint_assignments%ROWTYPE;
  v_next_status public.complaint_status;
  v_locked_complaints public.complaints[];
  v_reassigned_refs text[] := ARRAY[]::text[];
  v_assigned_ids uuid[] := ARRAY[]::uuid[];
  v_dept_ids uuid[] := ARRAY[]::uuid[];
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
    RAISE EXCEPTION 'Forbidden: only active department officers or administrators may batch-assign complaints.';
  END IF;

  IF p_complaint_ids IS NULL OR cardinality(p_complaint_ids) = 0 THEN
    RAISE EXCEPTION 'At least one complaint ID is required for batch assignment.';
  END IF;

  v_total_ids := cardinality(p_complaint_ids);
  IF v_total_ids > 20 THEN
    RAISE EXCEPTION 'Batch assignment is limited to at most 20 complaints per transaction.';
  END IF;

  SELECT count(DISTINCT u) INTO v_distinct_ids
  FROM unnest(p_complaint_ids) AS u;

  IF v_distinct_ids <> v_total_ids THEN
    RAISE EXCEPTION 'Duplicate complaint IDs are not permitted in batch assignment.';
  END IF;

  SELECT * INTO v_assignee
  FROM public.profiles
  WHERE id = p_assignee_id AND is_active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assignee profile % is inactive or does not exist.', p_assignee_id;
  END IF;

  IF v_assignee.role NOT IN ('department_officer', 'administrator') THEN
    RAISE EXCEPTION 'Forbidden: assignee must hold an active officer or administrator role.';
  END IF;

  v_clean_notes := NULLIF(trim(COALESCE(p_notes, '')), '');

  -- Lock all target complaints in deterministic ascending UUID order to avoid lock-inversion deadlocks.
  SELECT array_agg(c ORDER BY c.id ASC) INTO v_locked_complaints
  FROM (
    SELECT *
    FROM public.complaints
    WHERE id = ANY(p_complaint_ids)
    ORDER BY id ASC
    FOR UPDATE
  ) AS c;

  v_locked_count := COALESCE(cardinality(v_locked_complaints), 0);
  IF v_locked_count <> v_total_ids THEN
    RAISE EXCEPTION 'One or more target complaints do not exist.';
  END IF;

  -- Strict pre-mutation validation pass across all locked rows (all-or-nothing rollback on failure).
  FOREACH v_complaint IN ARRAY v_locked_complaints
  LOOP
    IF v_complaint.status = 'Resolved' THEN
      RAISE EXCEPTION 'Complaint % is Resolved and cannot be batch-assigned.', v_complaint.reference_number;
    END IF;

    IF NOT (
      v_actor.role = 'administrator'
      OR public.is_active_department_officer(v_complaint.department_id)
    ) THEN
      RAISE EXCEPTION 'Forbidden: caller is not authorized to assign complaint % in its department.', v_complaint.reference_number;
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
      RAISE EXCEPTION 'Forbidden: assignee does not hold active department membership for complaint %.', v_complaint.reference_number;
    END IF;

    IF v_complaint.current_assignee_id = p_assignee_id THEN
      RAISE EXCEPTION 'Complaint % is already assigned to the selected officer.', v_complaint.reference_number;
    END IF;

    IF v_complaint.current_assignee_id IS NOT NULL
      AND (v_clean_notes IS NULL OR char_length(v_clean_notes) < 5)
    THEN
      RAISE EXCEPTION 'A reassignment note of at least 5 characters is required because complaint % already has an active assignee.', v_complaint.reference_number;
    END IF;
  END LOOP;

  -- Validation succeeded for all rows: execute atomic writes under trusted RPC guard.
  PERFORM set_config('app.complaint_rpc_active', 'true', true);

  FOREACH v_complaint IN ARRAY v_locked_complaints
  LOOP
    UPDATE public.complaint_assignments
    SET is_active = false,
        unassigned_at = now()
    WHERE complaint_id = v_complaint.id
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

    UPDATE public.complaints
    SET current_assignee_id = p_assignee_id,
        status = v_next_status,
        resolved_at = CASE WHEN v_next_status = 'Assigned' AND v_complaint.status = 'Reopened' THEN NULL ELSE resolved_at END
    WHERE id = v_complaint.id;

    IF v_next_status IS DISTINCT FROM v_complaint.status OR v_complaint.current_assignee_id IS NOT NULL THEN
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
        COALESCE(v_clean_notes, 'Batch assigned to ' || v_assignee.full_name),
        jsonb_build_object(
          'event', CASE WHEN v_complaint.current_assignee_id IS NOT NULL THEN 'complaint_reassigned' ELSE 'complaint_assigned' END,
          'assigneeId', p_assignee_id,
          'assignmentId', v_assignment.id,
          'previousAssigneeId', v_complaint.current_assignee_id,
          'batch', true
        )
      );
    END IF;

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
        jsonb_build_object(
          'referenceNumber', v_complaint.reference_number,
          'assignmentId', v_assignment.id,
          'status', v_next_status,
          'batch', true
        )
      );
    END IF;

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
        jsonb_build_object(
          'referenceNumber', v_complaint.reference_number,
          'assigneeId', p_assignee_id,
          'status', v_next_status,
          'batch', true
        )
      );
    END IF;

    v_assigned_ids := array_append(v_assigned_ids, v_complaint.id);
    v_reassigned_refs := array_append(v_reassigned_refs, v_complaint.reference_number);
    IF NOT (v_complaint.department_id = ANY(v_dept_ids)) THEN
      v_dept_ids := array_append(v_dept_ids, v_complaint.department_id);
    END IF;

    RETURN NEXT v_assignment;
  END LOOP;

  PERFORM set_config('app.complaint_rpc_active', 'false', true);

  IF v_actor.role = 'administrator' OR EXISTS (SELECT 1 FROM public.complaint_assignments WHERE complaint_id = ANY(v_assigned_ids) AND unassigned_at IS NOT NULL) THEN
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
      'complaint.batch_assigned',
      p_assignee_id,
      CASE WHEN cardinality(v_dept_ids) = 1 THEN v_dept_ids[1] ELSE NULL END,
      jsonb_build_object(
        'complaintIds', v_assigned_ids,
        'referenceNumbers', v_reassigned_refs,
        'count', cardinality(v_assigned_ids),
        'notes', v_clean_notes
      )
    );
  END IF;

  RETURN;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Complaint Escalation RPC (Auditable Priority & Escalation Level Workflow)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.escalate_complaint(
  p_complaint_id uuid,
  p_priority public.complaint_priority DEFAULT NULL,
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
  v_next_level smallint;
  v_next_priority public.complaint_priority;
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
    RAISE EXCEPTION 'Forbidden: citizens cannot escalate complaints.';
  END IF;

  -- Lock target row cleanly
  SELECT * INTO v_complaint
  FROM public.complaints
  WHERE id = p_complaint_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Complaint % does not exist.', p_complaint_id;
  END IF;

  IF NOT (
    v_actor.role = 'administrator'
    OR public.is_active_department_officer(v_complaint.department_id)
  ) THEN
    RAISE EXCEPTION 'Forbidden: officer is not assigned to this complaint department.';
  END IF;

  IF v_complaint.status = 'Resolved' THEN
    RAISE EXCEPTION 'Resolved complaints cannot be escalated.';
  END IF;

  v_clean_reason := NULLIF(trim(COALESCE(p_reason, '')), '');
  IF v_clean_reason IS NULL OR char_length(v_clean_reason) < 10 OR char_length(v_clean_reason) > 1000 THEN
    RAISE EXCEPTION 'An escalation reason between 10 and 1000 characters is required.';
  END IF;

  v_next_priority := COALESCE(p_priority, v_complaint.priority);

  IF v_complaint.escalation_level >= 5 AND v_next_priority = v_complaint.priority THEN
    RAISE EXCEPTION 'Complaint has reached maximum escalation level 5 and priority is unchanged.';
  END IF;

  v_next_level := LEAST(5, v_complaint.escalation_level + 1)::smallint;

  PERFORM set_config('app.complaint_rpc_active', 'true', true);

  UPDATE public.complaints
  SET priority = v_next_priority,
      escalated_at = now(),
      escalation_level = v_next_level,
      escalation_reason = v_clean_reason
  WHERE id = v_complaint.id
  RETURNING * INTO v_updated;

  PERFORM set_config('app.complaint_rpc_active', 'false', true);

  -- Append-only history entry (from_status = to_status permitted; escalation metadata tagged)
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
    v_clean_reason,
    jsonb_build_object(
      'event', 'complaint_escalated',
      'actorRole', v_actor.role,
      'previousPriority', v_complaint.priority,
      'newPriority', v_next_priority,
      'previousEscalationLevel', v_complaint.escalation_level,
      'newEscalationLevel', v_next_level
    )
  );

  -- Append governance audit entry with before/after priority and escalation metadata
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
    'complaint.escalated',
    v_complaint.current_assignee_id,
    v_complaint.department_id,
    jsonb_build_object(
      'complaintId', v_complaint.id,
      'referenceNumber', v_complaint.reference_number,
      'previousPriority', v_complaint.priority,
      'newPriority', v_next_priority,
      'previousEscalationLevel', v_complaint.escalation_level,
      'newEscalationLevel', v_next_level,
      'reason', v_clean_reason
    )
  );

  -- De-duplicated notification fan-out (active dept officers + active administrators + active assignee, excluding actor)
  INSERT INTO public.notifications (
    recipient_id,
    complaint_id,
    type,
    title,
    body,
    metadata
  )
  SELECT DISTINCT
    recipients.recipient_id,
    v_complaint.id,
    'complaint_escalated'::public.notification_type,
    'Escalated (L' || v_next_level || ') ' || v_complaint.reference_number,
    left(v_clean_reason, 480),
    jsonb_build_object(
      'event', 'complaint_escalated',
      'referenceNumber', v_complaint.reference_number,
      'escalationLevel', v_next_level,
      'priority', v_next_priority,
      'previousPriority', v_complaint.priority
    )
  FROM (
    SELECT ud.user_id AS recipient_id
    FROM public.user_departments ud
    JOIN public.profiles p ON p.id = ud.user_id
    WHERE ud.department_id = v_complaint.department_id
      AND ud.is_active = true
      AND p.is_active = true
      AND p.role IN ('department_officer', 'administrator')
    UNION
    SELECT p.id AS recipient_id
    FROM public.profiles p
    WHERE p.role = 'administrator'
      AND p.is_active = true
    UNION
    SELECT p.id AS recipient_id
    FROM public.profiles p
    WHERE p.id = v_complaint.current_assignee_id
      AND p.is_active = true
  ) AS recipients
  WHERE recipients.recipient_id <> v_actor.id;

  RETURN v_updated;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Server-Aggregated Operational Metrics & Officer Workloads RPCs
-- Strictly scoped by active profile & department authorization (never bypassing RLS role logic).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_command_operational_metrics(
  p_department_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_now timestamptz := now();
  v_summary jsonb;
  v_by_status jsonb;
  v_by_priority jsonb;
  v_by_department jsonb;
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
    RAISE EXCEPTION 'Forbidden: operational telemetry is restricted to department officers and administrators.';
  END IF;

  IF p_department_id IS NOT NULL THEN
    IF NOT (
      v_actor.role = 'administrator'
      OR public.is_active_department_officer(p_department_id)
    ) THEN
      RAISE EXCEPTION 'Forbidden: officer is not assigned to the requested department.';
    END IF;
  END IF;

  WITH scoped AS (
    SELECT
      c.*,
      d.sla_target_hours,
      public.compute_complaint_sla_state(
        c.status,
        c.created_at,
        c.sla_due_at,
        c.resolved_at,
        c.updated_at,
        d.sla_target_hours,
        v_now
      ) AS sla_state
    FROM public.complaints c
    JOIN public.departments d ON d.id = c.department_id
    WHERE d.is_active = true
      AND (p_department_id IS NULL OR c.department_id = p_department_id)
      AND (
        v_actor.role = 'administrator'
        OR public.is_active_department_officer(c.department_id)
      )
  )
  SELECT
    jsonb_build_object(
      'total', count(*)::integer,
      'open', count(*) FILTER (WHERE status <> 'Resolved')::integer,
      'unassigned', count(*) FILTER (WHERE status <> 'Resolved' AND current_assignee_id IS NULL)::integer,
      'onTrack', count(*) FILTER (WHERE sla_state = 'on_track')::integer,
      'atRisk', count(*) FILTER (WHERE sla_state = 'at_risk')::integer,
      'breached', count(*) FILTER (WHERE sla_state = 'breached')::integer,
      'escalated', count(*) FILTER (WHERE status <> 'Resolved' AND escalation_level > 0)::integer,
      'resolvedWithinSla', count(*) FILTER (WHERE sla_state = 'resolved_within_sla')::integer,
      'resolvedAfterSla', count(*) FILTER (WHERE sla_state = 'resolved_after_sla')::integer
    ),
    jsonb_build_object(
      'Reported', count(*) FILTER (WHERE status = 'Reported')::integer,
      'Under Review', count(*) FILTER (WHERE status = 'Under Review')::integer,
      'Assigned', count(*) FILTER (WHERE status = 'Assigned')::integer,
      'In Progress', count(*) FILTER (WHERE status = 'In Progress')::integer,
      'Awaiting External Action', count(*) FILTER (WHERE status = 'Awaiting External Action')::integer,
      'Resolved', count(*) FILTER (WHERE status = 'Resolved')::integer,
      'Reopened', count(*) FILTER (WHERE status = 'Reopened')::integer
    ),
    jsonb_build_object(
      'Critical', count(*) FILTER (WHERE priority = 'Critical')::integer,
      'High', count(*) FILTER (WHERE priority = 'High')::integer,
      'Medium', count(*) FILTER (WHERE priority = 'Medium')::integer,
      'Low', count(*) FILTER (WHERE priority = 'Low')::integer
    )
  INTO v_summary, v_by_status, v_by_priority
  FROM scoped;

  WITH dept_stats AS (
    SELECT
      d.id AS department_id,
      d.code,
      d.name,
      d.slug,
      d.sla_target_hours,
      count(c.id)::integer AS total,
      count(c.id) FILTER (WHERE c.status <> 'Resolved')::integer AS open,
      count(c.id) FILTER (WHERE c.status <> 'Resolved' AND c.current_assignee_id IS NULL)::integer AS unassigned,
      count(c.id) FILTER (
        WHERE c.id IS NOT NULL
          AND public.compute_complaint_sla_state(c.status, c.created_at, c.sla_due_at, c.resolved_at, c.updated_at, d.sla_target_hours, v_now) = 'on_track'
      )::integer AS on_track,
      count(c.id) FILTER (
        WHERE c.id IS NOT NULL
          AND public.compute_complaint_sla_state(c.status, c.created_at, c.sla_due_at, c.resolved_at, c.updated_at, d.sla_target_hours, v_now) = 'at_risk'
      )::integer AS at_risk,
      count(c.id) FILTER (
        WHERE c.id IS NOT NULL
          AND public.compute_complaint_sla_state(c.status, c.created_at, c.sla_due_at, c.resolved_at, c.updated_at, d.sla_target_hours, v_now) = 'breached'
      )::integer AS breached,
      count(c.id) FILTER (WHERE c.status <> 'Resolved' AND c.escalation_level > 0)::integer AS escalated,
      count(c.id) FILTER (
        WHERE c.id IS NOT NULL
          AND public.compute_complaint_sla_state(c.status, c.created_at, c.sla_due_at, c.resolved_at, c.updated_at, d.sla_target_hours, v_now) = 'resolved_within_sla'
      )::integer AS resolved_within_sla,
      count(c.id) FILTER (
        WHERE c.id IS NOT NULL
          AND public.compute_complaint_sla_state(c.status, c.created_at, c.sla_due_at, c.resolved_at, c.updated_at, d.sla_target_hours, v_now) = 'resolved_after_sla'
      )::integer AS resolved_after_sla
    FROM public.departments d
    LEFT JOIN public.complaints c ON c.department_id = d.id
    WHERE d.is_active = true
      AND (p_department_id IS NULL OR d.id = p_department_id)
      AND (
        v_actor.role = 'administrator'
        OR public.is_active_department_officer(d.id)
      )
    GROUP BY d.id, d.code, d.name, d.slug, d.sla_target_hours
    ORDER BY d.code ASC
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'departmentId', department_id,
        'code', code,
        'name', name,
        'slug', slug,
        'slaTargetHours', sla_target_hours,
        'total', total,
        'open', open,
        'unassigned', unassigned,
        'onTrack', on_track,
        'atRisk', at_risk,
        'breached', breached,
        'escalated', escalated,
        'resolvedWithinSla', resolved_within_sla,
        'resolvedAfterSla', resolved_after_sla
      )
    ),
    '[]'::jsonb
  )
  INTO v_by_department
  FROM dept_stats;

  RETURN jsonb_build_object(
    'generatedAt', v_now,
    'scopedDepartmentId', p_department_id,
    'total', COALESCE((v_summary ->> 'total')::integer, 0),
    'open', COALESCE((v_summary ->> 'open')::integer, 0),
    'unassigned', COALESCE((v_summary ->> 'unassigned')::integer, 0),
    'onTrack', COALESCE((v_summary ->> 'onTrack')::integer, 0),
    'atRisk', COALESCE((v_summary ->> 'atRisk')::integer, 0),
    'breached', COALESCE((v_summary ->> 'breached')::integer, 0),
    'escalated', COALESCE((v_summary ->> 'escalated')::integer, 0),
    'resolvedWithinSla', COALESCE((v_summary ->> 'resolvedWithinSla')::integer, 0),
    'resolvedAfterSla', COALESCE((v_summary ->> 'resolvedAfterSla')::integer, 0),
    'byStatus', v_by_status,
    'byPriority', v_by_priority,
    'byDepartment', v_by_department
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_department_officer_workloads(
  p_department_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_now timestamptz := now();
  v_result jsonb;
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
    RAISE EXCEPTION 'Forbidden: workload summaries are restricted to department officers and administrators.';
  END IF;

  IF p_department_id IS NOT NULL THEN
    IF NOT (
      v_actor.role = 'administrator'
      OR public.is_active_department_officer(p_department_id)
    ) THEN
      RAISE EXCEPTION 'Forbidden: officer is not assigned to the requested department.';
    END IF;
  END IF;

  -- Strictly excludes personal email, phone, and auth metadata from operational payload.
  WITH officer_rows AS (
    SELECT
      ud.user_id,
      p.full_name,
      ud.department_id,
      d.code AS department_code,
      d.name AS department_name,
      ud.is_primary,
      count(c.id) FILTER (WHERE c.status <> 'Resolved')::integer AS active_count,
      count(c.id) FILTER (
        WHERE c.status <> 'Resolved'
          AND public.compute_complaint_sla_state(c.status, c.created_at, c.sla_due_at, c.resolved_at, c.updated_at, d.sla_target_hours, v_now) = 'breached'
      )::integer AS overdue_count,
      count(c.id) FILTER (
        WHERE c.status = 'Resolved'
          AND COALESCE(c.resolved_at, c.updated_at) >= (v_now - interval '30 days')
      )::integer AS resolved_30d_count
    FROM public.user_departments ud
    JOIN public.profiles p ON p.id = ud.user_id
    JOIN public.departments d ON d.id = ud.department_id
    LEFT JOIN public.complaints c
      ON c.department_id = ud.department_id
      AND c.current_assignee_id = ud.user_id
    WHERE ud.is_active = true
      AND p.is_active = true
      AND p.role IN ('department_officer', 'administrator')
      AND d.is_active = true
      AND (p_department_id IS NULL OR ud.department_id = p_department_id)
      AND (
        v_actor.role = 'administrator'
        OR public.is_active_department_officer(ud.department_id)
      )
    GROUP BY ud.user_id, p.full_name, ud.department_id, d.code, d.name, ud.is_primary
    ORDER BY d.code ASC, ud.is_primary DESC, active_count ASC, p.full_name ASC
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'userId', user_id,
        'fullName', full_name,
        'departmentId', department_id,
        'departmentCode', department_code,
        'departmentName', department_name,
        'isPrimary', is_primary,
        'activeCount', active_count,
        'overdueCount', overdue_count,
        'resolved30dCount', resolved_30d_count
      )
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM officer_rows;

  RETURN v_result;
END;
$$;

-- -----------------------------------------------------------------------------
-- 8. Authoritative Scoped Complaint Listing & Export Query RPC (No 500-Row Cap or Hardcoded Cutoffs)
-- Evaluates public.compute_complaint_sla_state() directly inside PostgreSQL for all 5 SLA states.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.list_complaints_with_sla_filter(
  p_scope text DEFAULT 'auto',
  p_department_id uuid DEFAULT NULL,
  p_category public.department_category DEFAULT NULL,
  p_status text DEFAULT 'all',
  p_priority text DEFAULT 'all',
  p_sla_status text DEFAULT 'all',
  p_escalated_only boolean DEFAULT false,
  p_assigned_to_me boolean DEFAULT false,
  p_unassigned_only boolean DEFAULT false,
  p_date_from timestamptz DEFAULT NULL,
  p_date_to timestamptz DEFAULT NULL,
  p_search text DEFAULT NULL,
  p_sort_by text DEFAULT 'createdAt',
  p_sort_order text DEFAULT 'desc',
  p_limit integer DEFAULT 15,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  reference_number text,
  reporter_id uuid,
  department_id uuid,
  category public.department_category,
  title text,
  description text,
  status public.complaint_status,
  priority public.complaint_priority,
  latitude double precision,
  longitude double precision,
  address text,
  ward text,
  current_assignee_id uuid,
  sla_due_at timestamptz,
  escalated_at timestamptz,
  escalation_level smallint,
  escalation_reason text,
  resolved_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  sla_state text,
  dept_name text,
  dept_code text,
  dept_slug text,
  dept_sla_target_hours integer,
  reporter_name text,
  assignee_name text,
  attachment_count integer,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor public.profiles%ROWTYPE;
  v_now timestamptz := now();
  v_clean_search text;
  v_limit integer := LEAST(1001, GREATEST(1, COALESCE(p_limit, 15)));
  v_offset integer := GREATEST(0, COALESCE(p_offset, 0));
  v_sort_key text := COALESCE(p_sort_by, 'createdAt') || ':' || CASE WHEN lower(COALESCE(p_sort_order, 'desc')) = 'asc' THEN 'asc' ELSE 'desc' END;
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

  IF v_actor.role = 'citizen' THEN
    IF p_scope IN ('department', 'all') THEN
      RAISE EXCEPTION 'Forbidden: citizens cannot browse department-wide complaint queues.';
    END IF;
  ELSIF v_actor.role = 'department_officer' THEN
    IF p_scope = 'all' THEN
      RAISE EXCEPTION 'Forbidden: department officers cannot query complaints across unassigned departments.';
    END IF;
    IF p_department_id IS NOT NULL AND NOT public.is_active_department_officer(p_department_id) THEN
      RAISE EXCEPTION 'Forbidden: officer is not assigned to the requested department.';
    END IF;
  ELSIF v_actor.role <> 'administrator' THEN
    RAISE EXCEPTION 'Forbidden: unrecognized role.';
  END IF;

  v_clean_search := NULLIF(trim(regexp_replace(COALESCE(p_search, ''), '[,%*()]', ' ', 'g')), '');

  RETURN QUERY
  WITH base AS (
    SELECT
      c.id,
      c.reference_number,
      c.reporter_id,
      c.department_id,
      c.category,
      c.title,
      c.description,
      c.status,
      c.priority,
      c.latitude,
      c.longitude,
      c.address,
      c.ward,
      c.current_assignee_id,
      c.sla_due_at,
      c.escalated_at,
      c.escalation_level,
      c.escalation_reason,
      c.resolved_at,
      c.created_at,
      c.updated_at,
      public.compute_complaint_sla_state(
        c.status,
        c.created_at,
        c.sla_due_at,
        c.resolved_at,
        c.updated_at,
        d.sla_target_hours,
        v_now
      ) AS sla_state,
      d.name AS dept_name,
      d.code AS dept_code,
      d.slug AS dept_slug,
      d.sla_target_hours AS dept_sla_target_hours,
      COALESCE(rp.full_name, 'CivicLens Reporter') AS reporter_name,
      CASE
        WHEN c.current_assignee_id IS NULL THEN NULL
        ELSE COALESCE(ap.full_name, 'Assigned Officer')
      END AS assignee_name,
      (
        SELECT count(*)::integer
        FROM public.complaint_attachments ca
        WHERE ca.complaint_id = c.id
      ) AS attachment_count
    FROM public.complaints c
    JOIN public.departments d ON d.id = c.department_id
    LEFT JOIN public.profiles rp ON rp.id = c.reporter_id
    LEFT JOIN public.profiles ap ON ap.id = c.current_assignee_id
    WHERE (
      CASE
        WHEN v_actor.role = 'citizen' OR p_scope = 'mine' THEN c.reporter_id = v_actor.id
        WHEN v_actor.role = 'department_officer' THEN public.is_active_department_officer(c.department_id)
        ELSE true
      END
    )
      AND (p_department_id IS NULL OR c.department_id = p_department_id)
      AND (p_category IS NULL OR c.category = p_category)
      AND (p_status IS NULL OR p_status = 'all' OR c.status::text = p_status)
      AND (p_priority IS NULL OR p_priority = 'all' OR c.priority::text = p_priority)
      AND (NOT COALESCE(p_escalated_only, false) OR c.escalation_level > 0)
      AND (NOT COALESCE(p_assigned_to_me, false) OR c.current_assignee_id = v_actor.id)
      AND (NOT COALESCE(p_unassigned_only, false) OR c.current_assignee_id IS NULL)
      AND (p_date_from IS NULL OR c.created_at >= p_date_from)
      AND (p_date_to IS NULL OR c.created_at <= p_date_to)
      AND (
        v_clean_search IS NULL
        OR c.reference_number ILIKE ('%' || v_clean_search || '%')
        OR c.title ILIKE ('%' || v_clean_search || '%')
        OR c.description ILIKE ('%' || v_clean_search || '%')
        OR COALESCE(c.address, '') ILIKE ('%' || v_clean_search || '%')
        OR COALESCE(c.ward, '') ILIKE ('%' || v_clean_search || '%')
      )
  ),
  sla_filtered AS (
    SELECT b.*
    FROM base b
    WHERE p_sla_status IS NULL OR p_sla_status = 'all' OR b.sla_state = p_sla_status
  )
  SELECT
    s.*,
    count(*) OVER()::bigint AS total_count
  FROM sla_filtered s
  ORDER BY
    CASE WHEN v_sort_key = 'createdAt:asc' THEN s.created_at END ASC,
    CASE WHEN v_sort_key = 'createdAt:desc' THEN s.created_at END DESC,
    CASE WHEN v_sort_key = 'updatedAt:asc' THEN s.updated_at END ASC,
    CASE WHEN v_sort_key = 'updatedAt:desc' THEN s.updated_at END DESC,
    CASE WHEN v_sort_key = 'slaDueAt:asc' THEN s.sla_due_at END ASC,
    CASE WHEN v_sort_key = 'slaDueAt:desc' THEN s.sla_due_at END DESC,
    CASE WHEN v_sort_key = 'priority:asc' THEN s.priority::text END ASC,
    CASE WHEN v_sort_key = 'priority:desc' THEN s.priority::text END DESC,
    CASE WHEN v_sort_key = 'status:asc' THEN s.status::text END ASC,
    CASE WHEN v_sort_key = 'status:desc' THEN s.status::text END DESC,
    s.created_at DESC,
    s.id ASC
  LIMIT v_limit
  OFFSET v_offset;
END;
$$;

-- -----------------------------------------------------------------------------
-- 9. Explicit Function Grants (No PUBLIC or anon execution permitted)
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.compute_complaint_sla_state(public.complaint_status, timestamptz, timestamptz, timestamptz, timestamptz, integer, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.compute_complaint_sla_state(public.complaint_status, timestamptz, timestamptz, timestamptz, timestamptz, integer, timestamptz) FROM anon;
GRANT EXECUTE ON FUNCTION public.compute_complaint_sla_state(public.complaint_status, timestamptz, timestamptz, timestamptz, timestamptz, integer, timestamptz) TO authenticated;

REVOKE ALL ON FUNCTION public.assign_complaint_to_officer(uuid, uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.assign_complaint_to_officer(uuid, uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.assign_complaint_to_officer(uuid, uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.batch_assign_complaints(uuid[], uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.batch_assign_complaints(uuid[], uuid, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.batch_assign_complaints(uuid[], uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.escalate_complaint(uuid, public.complaint_priority, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.escalate_complaint(uuid, public.complaint_priority, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.escalate_complaint(uuid, public.complaint_priority, text) TO authenticated;

REVOKE ALL ON FUNCTION public.get_command_operational_metrics(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_command_operational_metrics(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_command_operational_metrics(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_department_officer_workloads(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_department_officer_workloads(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_department_officer_workloads(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.list_complaints_with_sla_filter(text, uuid, public.department_category, text, text, text, boolean, boolean, boolean, timestamptz, timestamptz, text, text, text, integer, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_complaints_with_sla_filter(text, uuid, public.department_category, text, text, text, boolean, boolean, boolean, timestamptz, timestamptz, text, text, text, integer, integer) FROM anon;
GRANT EXECUTE ON FUNCTION public.list_complaints_with_sla_filter(text, uuid, public.department_category, text, text, text, boolean, boolean, boolean, timestamptz, timestamptz, text, text, text, integer, integer) TO authenticated;
