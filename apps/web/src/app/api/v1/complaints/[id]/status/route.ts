import { canRoleTransitionStatus } from '@civiclens/business-logic';
import { updateComplaintStatusInputSchema, uuidSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import {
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

export const PATCH = withRouteApiHandler(async ({ request, params, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const complaintId = uuidSchema.parse(params.id);
  const rawBody = await parseJsonRequestBody(request);
  const parsed = updateComplaintStatusInputSchema.parse(rawBody);

  const existing = await requireAuthorizedComplaintRow({
    supabase,
    authContext,
    complaintId,
  });

  if (existing.status === parsed.toStatus) {
    throw new AppApiError('VALIDATION_ERROR', `Complaint is already in status ${parsed.toStatus}.`);
  }

  if (!canRoleTransitionStatus(authContext.role, existing.status, parsed.toStatus)) {
    throw new AppApiError(
      authContext.role === 'citizen' ? 'FORBIDDEN' : 'VALIDATION_ERROR',
      `Role ${authContext.role} cannot transition complaint from ${existing.status} to ${parsed.toStatus}.`,
    );
  }

  const { data: updatedRow, error: rpcError } = await supabase.rpc('transition_complaint_status', {
    p_complaint_id: complaintId,
    p_to_status: parsed.toStatus,
    p_reason: parsed.reason ?? null,
  });

  if (rpcError || !updatedRow) {
    throw translateDatabaseError(
      rpcError?.message ?? 'Failed to update complaint status.',
      'Status transition failed.',
    );
  }

  logApiEvent('info', 'complaint.status_updated', {
    requestId,
    complaintId,
    fromStatus: existing.status,
    toStatus: parsed.toStatus,
  });

  return {
    data: {
      complaint: mapComplaintRow(updatedRow),
    },
  };
});
