import type { CommandOperationalMetrics } from '@civiclens/types';
import { operationsScopeQuerySchema } from '@civiclens/validation';
import {
  assertDepartmentAccess,
  assertPermission,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';
import { translateDatabaseError } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(async ({ request }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'dashboard:view');

  const sp = request.nextUrl.searchParams;
  const { departmentId } = operationsScopeQuerySchema.parse({
    departmentId: sp.get('departmentId') ?? undefined,
  });

  if (departmentId) {
    assertDepartmentAccess(authContext, departmentId);
  }

  const { data, error } = await supabase.rpc('get_command_operational_metrics', {
    p_department_id: departmentId ?? null,
  });

  if (error || !data) {
    throw translateDatabaseError(
      error?.message ?? 'Failed to aggregate operational metrics.',
      'Operational telemetry query failed.',
    );
  }

  return {
    data: data as unknown as CommandOperationalMetrics,
  };
});
