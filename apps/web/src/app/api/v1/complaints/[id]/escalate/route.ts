import { complaintEscalateInputSchema, uuidSchema } from '@civiclens/validation';
import {
  assertDepartmentAccess,
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';
import {
  mapComplaintRow,
  parseJsonRequestBody,
  requireAuthorizedComplaintRow,
  translateDatabaseError,
} from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withRouteApiHandler(async ({ request, params, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'department:manage_records');

  const complaintId = uuidSchema.parse(params.id);
  const rawBody = await parseJsonRequestBody(request);
  const parsed = complaintEscalateInputSchema.parse(rawBody);

  const existing = await requireAuthorizedComplaintRow({
    supabase,
    authContext,
    complaintId,
  });

  assertDepartmentAccess(authContext, existing.department_id);

  const { data: updatedRow, error: rpcError } = await supabase.rpc('escalate_complaint', {
    p_complaint_id: complaintId,
    p_priority: parsed.priority ?? null,
    p_reason: parsed.reason,
  });

  if (rpcError || !updatedRow) {
    throw translateDatabaseError(
      rpcError?.message ?? 'Failed to escalate complaint.',
      'Complaint escalation failed.',
    );
  }

  logApiEvent('info', 'complaint.escalated', {
    requestId,
    complaintId,
    previousPriority: existing.priority,
    newPriority: updatedRow.priority,
    escalationLevel: updatedRow.escalation_level,
  });

  return {
    status: 200,
    data: {
      complaint: mapComplaintRow(updatedRow),
    },
  };
});
