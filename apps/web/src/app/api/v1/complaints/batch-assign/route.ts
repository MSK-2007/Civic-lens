import type { AssignmentDetail, OfficerWorkloadSummary } from '@civiclens/types';
import { batchAssignInputSchema } from '@civiclens/validation';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';
import { parseJsonRequestBody, translateDatabaseError } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async ({ request, requestId }) => {
  const { authContext, user, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:assign');

  const rawBody = await parseJsonRequestBody(request);
  const parsed = batchAssignInputSchema.parse(rawBody);

  const { data: assignmentRows, error: rpcError } = await supabase.rpc('batch_assign_complaints', {
    p_complaint_ids: parsed.complaintIds,
    p_assignee_id: parsed.assigneeId,
    p_notes: parsed.notes ?? null,
  });

  if (rpcError || !Array.isArray(assignmentRows)) {
    throw translateDatabaseError(
      rpcError?.message ?? 'Batch complaint assignment failed.',
      'Batch assignment failed.',
    );
  }

  // Resolve officer display names safely using caller-authorized workload RPC (zero service_role usage).
  const workloadsRes = await Promise.resolve(
    supabase.rpc('get_department_officer_workloads', { p_department_id: null }),
  ).catch(() => ({ data: null }));

  const nameByUserId = new Map<string, string>();
  nameByUserId.set(user.id, user.fullName);
  if (Array.isArray(workloadsRes?.data)) {
    for (const item of workloadsRes.data as unknown as OfficerWorkloadSummary[]) {
      if (item && typeof item.userId === 'string' && typeof item.fullName === 'string') {
        nameByUserId.set(item.userId, item.fullName);
      }
    }
  }

  const assignments: AssignmentDetail[] = assignmentRows.map((row) => ({
    id: row.id,
    complaintId: row.complaint_id,
    departmentId: row.department_id,
    assigneeId: row.assignee_id,
    assignedBy: row.assigned_by,
    notes: row.notes,
    isActive: row.is_active,
    assignedAt: row.assigned_at,
    unassignedAt: row.unassigned_at,
    assigneeName: nameByUserId.get(row.assignee_id) ?? 'Assigned Officer',
    assigneeEmail: '',
    assignedByName: nameByUserId.get(row.assigned_by) ?? 'Command Operator',
  }));

  logApiEvent('info', 'complaint.batch_assigned', {
    requestId,
    count: assignments.length,
    assigneeId: parsed.assigneeId,
  });

  return {
    status: 200,
    data: {
      assignments,
      count: assignments.length,
    },
  };
});
