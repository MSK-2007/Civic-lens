import { assignComplaintInputSchema, uuidSchema } from '@civiclens/validation';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import {
  assertDepartmentAccess,
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';
import {
  parseJsonRequestBody,
  requireAuthorizedComplaintRow,
  translateDatabaseError,
} from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withRouteApiHandler(async ({ request, params, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:assign');

  const complaintId = uuidSchema.parse(params.id);
  const rawBody = await parseJsonRequestBody(request);
  const parsed = assignComplaintInputSchema.parse(rawBody);

  const complaintRow = await requireAuthorizedComplaintRow({
    supabase,
    authContext,
    complaintId,
  });

  assertDepartmentAccess(authContext, complaintRow.department_id);

  const { data: assignmentRow, error: rpcError } = await supabase.rpc(
    'assign_complaint_to_officer',
    {
      p_complaint_id: complaintId,
      p_assignee_id: parsed.assigneeId,
      p_notes: parsed.notes ?? null,
    },
  );

  if (rpcError || !assignmentRow) {
    throw translateDatabaseError(
      rpcError?.message ?? 'Failed to assign complaint.',
      'Complaint assignment failed.',
    );
  }

  const admin = createAdminSupabaseClient();
  const { data: profiles } = await admin
    .from('profiles')
    .select('id, full_name, email')
    .in('id', [assignmentRow.assignee_id, assignmentRow.assigned_by]);

  const profMap = new Map((profiles ?? []).map((p) => [p.id, p]));
  const assignee = profMap.get(assignmentRow.assignee_id);
  const assigner = profMap.get(assignmentRow.assigned_by);

  logApiEvent('info', 'complaint.assigned', {
    requestId,
    complaintId,
    assigneeId: assignmentRow.assignee_id,
    departmentId: assignmentRow.department_id,
  });

  return {
    status: 201,
    data: {
      assignment: {
        id: assignmentRow.id,
        complaintId: assignmentRow.complaint_id,
        departmentId: assignmentRow.department_id,
        assigneeId: assignmentRow.assignee_id,
        assignedBy: assignmentRow.assigned_by,
        notes: assignmentRow.notes,
        isActive: assignmentRow.is_active,
        assignedAt: assignmentRow.assigned_at,
        unassignedAt: assignmentRow.unassigned_at,
        assigneeName: assignee?.full_name ?? 'Assigned Officer',
        assigneeEmail: assignee?.email ?? '',
        assignedByName: assigner?.full_name ?? 'Administrator',
      },
    },
  };
});
