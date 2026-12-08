import { adminUpdateAssignmentStatusSchema, uuidSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import {
  assertPermission,
  recordAdminAuditLog,
  recordUserSecurityEvent,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const PATCH = withRouteApiHandler(async ({ request, params }) => {
  const { authContext } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'admin:departments_assign');

  const assignmentId = uuidSchema.parse(params.assignmentId);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    throw new AppApiError('BAD_REQUEST', 'Request body must be valid JSON.');
  }

  const parsed = adminUpdateAssignmentStatusSchema.parse(rawBody);
  const admin = createAdminSupabaseClient();

  const { data: existing, error: fetchErr } = await admin
    .from('user_departments')
    .select('id, user_id, department_id, is_primary, is_active')
    .eq('id', assignmentId)
    .single();

  if (fetchErr || !existing) {
    throw new AppApiError('NOT_FOUND', 'Department assignment not found.');
  }

  if (parsed.isPrimary && parsed.isActive) {
    await admin
      .from('user_departments')
      .update({ is_primary: false })
      .eq('user_id', existing.user_id)
      .eq('is_primary', true);
  }

  const { data: updated, error: updateErr } = await admin
    .from('user_departments')
    .update({
      is_active: parsed.isActive,
      is_primary: parsed.isActive ? (parsed.isPrimary ?? existing.is_primary) : false,
      assigned_by: authContext.userId,
    })
    .eq('id', assignmentId)
    .select(
      'id, user_id, department_id, is_primary, is_active, assigned_by, created_at, updated_at',
    )
    .single();

  if (updateErr || !updated) {
    throw new AppApiError(
      'INTERNAL_ERROR',
      `Failed to update assignment: ${updateErr?.message ?? 'Unknown error'}`,
    );
  }

  const { data: dept } = await admin
    .from('departments')
    .select('id, name, code, slug')
    .eq('id', updated.department_id)
    .single();

  await Promise.all([
    recordAdminAuditLog({
      actorId: authContext.userId,
      actorRole: authContext.role,
      action: parsed.isActive ? 'officer.department.activated' : 'officer.department.deactivated',
      targetUserId: updated.user_id,
      targetDepartmentId: updated.department_id,
      metadata: {
        assignmentId: updated.id,
        isPrimary: updated.is_primary,
        reason: parsed.reason ?? null,
      },
      request,
    }),
    recordUserSecurityEvent({
      userId: updated.user_id,
      eventType: parsed.isActive ? 'department.activated' : 'department.deactivated',
      metadata: {
        departmentId: updated.department_id,
        departmentCode: dept?.code ?? 'UNKNOWN',
      },
    }),
  ]);

  return {
    data: {
      membership: {
        id: updated.id,
        userId: updated.user_id,
        departmentId: updated.department_id,
        isPrimary: updated.is_primary,
        isActive: updated.is_active,
        assignedBy: updated.assigned_by,
        createdAt: updated.created_at,
        updatedAt: updated.updated_at,
        departmentName: dept?.name ?? 'Unknown',
        departmentCode: dept?.code ?? 'UNKNOWN',
        departmentSlug: dept?.slug ?? 'unknown',
      },
    },
  };
});
