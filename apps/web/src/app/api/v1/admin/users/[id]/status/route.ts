import { canManageTargetUser } from '@civiclens/business-logic';
import { adminUpdateUserStatusSchema, uuidSchema } from '@civiclens/validation';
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
  assertPermission(authContext, 'admin:users_manage');

  const targetUserId = uuidSchema.parse(params.id);
  const manageCheck = canManageTargetUser(authContext, targetUserId);
  if (!manageCheck.allowed) {
    throw new AppApiError('FORBIDDEN', manageCheck.reason ?? 'Cannot modify target user status.');
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    throw new AppApiError('BAD_REQUEST', 'Request body must be valid JSON.');
  }

  const parsed = adminUpdateUserStatusSchema.parse(rawBody);
  const admin = createAdminSupabaseClient();

  const { data: existing, error: fetchError } = await admin
    .from('profiles')
    .select('id, is_active')
    .eq('id', targetUserId)
    .single();

  if (fetchError || !existing) {
    throw new AppApiError('NOT_FOUND', 'Target user not found.');
  }

  const { data: updated, error: updateError } = await admin
    .from('profiles')
    .update({ is_active: parsed.isActive })
    .eq('id', targetUserId)
    .select('id, email, full_name, phone, avatar_url, role, is_active, created_at, updated_at')
    .single();

  if (updateError || !updated) {
    throw new AppApiError(
      'INTERNAL_ERROR',
      `Failed to update user status: ${updateError?.message}`,
    );
  }

  await Promise.all([
    recordAdminAuditLog({
      actorId: authContext.userId,
      actorRole: authContext.role,
      action: parsed.isActive ? 'user.status.activated' : 'user.status.suspended',
      targetUserId,
      metadata: {
        previousIsActive: existing.is_active,
        newIsActive: parsed.isActive,
        reason: parsed.reason,
      },
      request,
    }),
    recordUserSecurityEvent({
      userId: targetUserId,
      eventType: parsed.isActive ? 'account.activated' : 'account.suspended',
      metadata: {
        reason: parsed.reason,
        changedBy: authContext.userId,
      },
    }),
  ]);

  return {
    data: {
      user: {
        id: updated.id,
        email: updated.email,
        fullName: updated.full_name,
        phone: updated.phone,
        avatarUrl: updated.avatar_url,
        role: updated.role,
        isActive: updated.is_active,
        createdAt: updated.created_at,
        updatedAt: updated.updated_at,
      },
    },
  };
});
