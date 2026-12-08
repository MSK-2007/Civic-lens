import type { UserSecurityEvent } from '@civiclens/types';
import { updateProfileInputSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import {
  recordUserSecurityEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(async ({ request }) => {
  const { user, authContext, departmentMemberships, supabase } =
    await requireAuthenticatedUser(request);

  const { data: eventsData } = await supabase
    .from('user_security_events')
    .select('id, user_id, event_type, provider, metadata, created_at')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(15);

  const securityEvents: UserSecurityEvent[] = (eventsData ?? []).map((row) => ({
    id: row.id,
    userId: row.user_id,
    eventType: row.event_type,
    provider: row.provider,
    metadata: (row.metadata as Record<string, unknown>) ?? {},
    createdAt: row.created_at,
  }));

  return {
    data: {
      user,
      departmentIds: [...authContext.departmentIds],
      departmentMemberships,
      securityEvents,
    },
  };
});

export const PATCH = withApiHandler(async ({ request }) => {
  const { user, authContext, departmentMemberships, supabase } =
    await requireAuthenticatedUser(request);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    throw new AppApiError('BAD_REQUEST', 'Request body must be valid JSON.');
  }

  const parsed = updateProfileInputSchema.parse(rawBody);

  const updateFields: {
    full_name?: string;
    phone?: string | null;
    avatar_url?: string | null;
  } = {};
  if (parsed.fullName !== undefined) updateFields.full_name = parsed.fullName;
  if (parsed.phone !== undefined) updateFields.phone = parsed.phone;
  if (parsed.avatarUrl !== undefined) updateFields.avatar_url = parsed.avatarUrl;

  if (Object.keys(updateFields).length === 0) {
    return {
      data: {
        user,
        departmentIds: [...authContext.departmentIds],
        departmentMemberships,
      },
    };
  }

  const { data: updated, error } = await supabase
    .from('profiles')
    .update(updateFields)
    .eq('id', user.id)
    .select('id, email, full_name, phone, avatar_url, role, is_active, created_at, updated_at')
    .single();

  if (error || !updated) {
    throw new AppApiError('INTERNAL_ERROR', 'Failed to update profile.');
  }

  await recordUserSecurityEvent({
    userId: user.id,
    eventType: 'profile.updated',
    metadata: { updatedFields: Object.keys(updateFields) },
  });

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
      departmentIds: [...authContext.departmentIds],
      departmentMemberships,
    },
  };
});
