import { getDepartmentBySlug } from '@civiclens/business-logic';
import { DepartmentDashboardFoundation } from '@/components/PortalShells';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function TrafficDashboardPage() {
  const dept = getDepartmentBySlug('traffic');
  await requireServerPageAccess({
    allowedRoles: ['department_officer', 'administrator'],
    departmentId: dept?.id,
    redirectTo: '/dashboard/traffic',
  });
  return <DepartmentDashboardFoundation slug="traffic" />;
}
