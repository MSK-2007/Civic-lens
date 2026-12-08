import { adminAssignDepartmentSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { createAdminSupabaseClient } from '@civiclens/shared/supabase-server';
import {
  assertPermission,
  recordAdminAuditLog,
  recordUserSecurityEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async ({ request }) => {
  const { authContext } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'admin:departments_assign');

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    throw new AppApiError('BAD_REQUEST', 'Request body must be valid JSON.');
  }

  const parsed = adminAssignDepartmentSchema.parse(rawBody);
  const admin = createAdminSupabaseClient();

  const [{ data: targetUser, error: userErr }, { data: dept, error: deptErr }] = await Promise.all([
    admin.from('profiles').select('id, role, is_active').eq('id', parsed.userId).single(),
    admin
      .from('departments')
      .select('id, name, code, slug, is_active')
      .eq('id', parsed.departmentId)
      .single(),
  ]);

  if (userErr || !targetUser) {
    throw new AppApiError('NOT_FOUND', 'Target user not found.');
  }
  if (deptErr || !dept || !dept.is_active) {
    throw new AppApiError('NOT_FOUND', 'Active target department not found.');
  }

  if (parsed.isPrimary) {
    await admin
      .from('user_departments')
      .update({ is_primary: false })
      .eq('user_id', parsed.userId)
      .eq('is_primary', true);
  }

  const { data: membership, error: upsertErr } = await admin
    .from('user_departments')
    .upsert(
      {
        user_id: parsed.userId,
        department_id: parsed.departmentId,
        is_primary: parsed.isPrimary,
        is_active: true,
        assigned_by: authContext.userId,
      },
      { onConflict: 'user_id,department_id' },
    )
    .select(
      'id, user_id, department_id, is_primary, is_active, assigned_by, created_at, updated_at',
    )
    .single();

  if (upsertErr || !membership) {
    throw new AppApiError(
      'INTERNAL_ERROR',
      `Failed to assign department: ${upsertErr?.message ?? 'Unknown error'}`,
    );
  }

  let promotedRole: string | null = null;
  if (parsed.promoteToOfficerIfCitizen && targetUser.role === 'citizen') {
    const { error: promoteErr } = await admin
      .from('profiles')
      .update({ role: 'department_officer' })
      .eq('id', parsed.userId);

    if (!promoteErr) {
      promotedRole = 'department_officer';
    }
  }

  await Promise.all([
    recordAdminAuditLog({
      actorId: authContext.userId,
      actorRole: authContext.role,
      action: 'officer.department.assigned',
      targetUserId: parsed.userId,
      targetDepartmentId: parsed.departmentId,
      metadata: {
        isPrimary: parsed.isPrimary,
        promotedRole,
        reason: parsed.reason ?? null,
      },
      request,
    }),
    recordUserSecurityEvent({
      userId: parsed.userId,
      eventType: 'department.assigned',
      metadata: {
        departmentId: dept.id,
        departmentCode: dept.code,
        isPrimary: parsed.isPrimary,
        promotedRole,
      },
    }),
  ]);

  return {
    status: 201,
    data: {
      membership: {
        id: membership.id,
        userId: membership.user_id,
        departmentId: membership.department_id,
        isPrimary: membership.is_primary,
        isActive: membership.is_active,
        assignedBy: membership.assigned_by,
        createdAt: membership.created_at,
        updatedAt: membership.updated_at,
        departmentName: dept.name,
        departmentCode: dept.code,
        departmentSlug: dept.slug,
      },
    },
  };
});
