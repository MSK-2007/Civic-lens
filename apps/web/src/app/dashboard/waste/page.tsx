import { getDepartmentBySlug } from '@civiclens/business-logic';
import { DepartmentDashboardFoundation } from '@/components/PortalShells';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function WasteDashboardPage() {
  const dept = getDepartmentBySlug('waste');
  await requireServerPageAccess({
    allowedRoles: ['department_officer', 'administrator'],
    departmentId: dept?.id,
    redirectTo: '/dashboard/waste',
  });
  return <DepartmentDashboardFoundation slug="waste" />;
}
