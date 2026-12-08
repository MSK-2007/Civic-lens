import { uuidSchema } from '@civiclens/validation';
import { assertPermission, requireAuthenticatedUser, withRouteApiHandler } from '@/lib/api-handler';
import { buildComplaintDetailAuthorized } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const GET = withRouteApiHandler(async ({ request, params }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const complaintId = uuidSchema.parse(params.id);
  const data = await buildComplaintDetailAuthorized({
    supabase,
    authContext,
    complaintId,
  });

  return { data };
});
