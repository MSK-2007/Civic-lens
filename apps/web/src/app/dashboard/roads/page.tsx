import { getDepartmentBySlug } from '@civiclens/business-logic';
import { DepartmentDashboardFoundation } from '@/components/PortalShells';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function RoadsDashboardPage() {
  const dept = getDepartmentBySlug('roads');
  await requireServerPageAccess({
    allowedRoles: ['department_officer', 'administrator'],
    departmentId: dept?.id,
    redirectTo: '/dashboard/roads',
  });
  return <DepartmentDashboardFoundation slug="roads" />;
}
