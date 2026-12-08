import { notificationsQuerySchema } from '@civiclens/validation';
import { assertPermission, requireAuthenticatedUser, withApiHandler } from '@/lib/api-handler';
import { listNotificationsForUser } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(async ({ request }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'notifications:read_own');

  const sp = request.nextUrl.searchParams;
  const parsed = notificationsQuerySchema.parse({
    unreadOnly: sp.get('unreadOnly') ?? undefined,
    page: sp.get('page') ?? undefined,
    pageSize: sp.get('pageSize') ?? undefined,
  });

  const data = await listNotificationsForUser({
    supabase,
    userId: authContext.userId,
    unreadOnly: parsed.unreadOnly ?? false,
    page: parsed.page,
    pageSize: parsed.pageSize,
  });

  return { data };
});
