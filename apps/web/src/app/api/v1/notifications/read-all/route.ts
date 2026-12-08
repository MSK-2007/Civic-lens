import { assertPermission, requireAuthenticatedUser, withApiHandler } from '@/lib/api-handler';
import { translateDatabaseError } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async ({ request }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'notifications:read_own');

  const { data: updatedRows, error } = await supabase
    .from('notifications')
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq('recipient_id', authContext.userId)
    .eq('is_read', false)
    .select('id');

  if (error) {
    throw translateDatabaseError(error.message, 'Failed to mark notifications as read.');
  }

  return {
    data: {
      updatedCount: updatedRows?.length ?? 0,
    },
  };
});
