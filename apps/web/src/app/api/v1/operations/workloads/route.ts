import type { OfficerWorkloadSummary } from '@civiclens/types';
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
  assertPermission(authContext, 'department:read_assigned');

  const sp = request.nextUrl.searchParams;
  const { departmentId } = operationsScopeQuerySchema.parse({
    departmentId: sp.get('departmentId') ?? undefined,
  });

  if (departmentId) {
    assertDepartmentAccess(authContext, departmentId);
  }

  const { data, error } = await supabase.rpc('get_department_officer_workloads', {
    p_department_id: departmentId ?? null,
  });

  if (error) {
    throw translateDatabaseError(error.message, 'Officer workload query failed.');
  }

  const rawList = Array.isArray(data) ? (data as unknown as OfficerWorkloadSummary[]) : [];
  // Defense-in-depth projection: strictly operational workload counters without emails or phones.
  const workloads: OfficerWorkloadSummary[] = rawList.map((row) => ({
    userId: String(row.userId ?? ''),
    fullName: String(row.fullName ?? 'Department Officer'),
    departmentId: String(row.departmentId ?? ''),
    departmentCode: String(row.departmentCode ?? ''),
    departmentName: String(row.departmentName ?? ''),
    isPrimary: Boolean(row.isPrimary),
    activeCount: Number(row.activeCount ?? 0),
    overdueCount: Number(row.overdueCount ?? 0),
    resolved30dCount: Number(row.resolved30dCount ?? 0),
  }));

  return {
    data: { workloads },
  };
});
