import { AdminDepartmentsView } from '@/components/AdminConsole';
import { CommandShell } from '@/components/PortalShells';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminDepartmentsPage() {
  await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin/departments',
  });

  return (
    <CommandShell
      title="Department Staffing"
      subtitle="Municipal departments and active officer assignments"
      badgeLabel="Administrator"
    >
      <AdminDepartmentsView />
    </CommandShell>
  );
}
