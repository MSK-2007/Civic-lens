import { getDefaultHomeRouteForRole, getPermissionsForRole } from '@civiclens/business-logic';
import { requireAuthenticatedUser, withApiHandler } from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(async ({ request }) => {
  const { user, authContext, departmentMemberships } = await requireAuthenticatedUser(request);

  return {
    data: {
      user,
      role: user.role,
      permissions: [...getPermissionsForRole(user.role)],
      departmentIds: [...authContext.departmentIds],
      departmentMemberships,
      defaultHomeRoute: getDefaultHomeRouteForRole(user.role),
    },
  };
});
