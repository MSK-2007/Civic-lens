import { uuidSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { assertPermission, requireAuthenticatedUser, withRouteApiHandler } from '@/lib/api-handler';
import { translateDatabaseError } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const PATCH = withRouteApiHandler(async ({ request, params }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'notifications:read_own');

  const notificationId = uuidSchema.parse(params.id);

  const { data: existing, error: fetchErr } = await supabase
    .from('notifications')
    .select('id, recipient_id, is_read')
    .eq('id', notificationId)
    .maybeSingle();

  if (fetchErr) {
    throw translateDatabaseError(fetchErr.message, 'Failed to load notification.');
  }
  if (!existing || existing.recipient_id !== authContext.userId) {
    throw new AppApiError('NOT_FOUND', 'Notification not found.');
  }

  if (!existing.is_read) {
    const { error: updateErr } = await supabase
      .from('notifications')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('recipient_id', authContext.userId);

    if (updateErr) {
      throw translateDatabaseError(updateErr.message, 'Failed to mark notification as read.');
    }
  }

  return { data: { updated: true } };
});
