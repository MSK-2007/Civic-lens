import { CommandShell } from '@/components/PortalShells';
import { ComplaintDirectoryView } from '@/components/ComplaintWorkflowViews';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminComplaintsOversightPage() {
  await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin/complaints',
  });

  return (
    <CommandShell
      title="Global Complaint Oversight"
      subtitle="Monitor complaints, SLAs, assignments, and escalations across all six departments"
      badgeLabel="Administrator"
    >
      <ComplaintDirectoryView
        mode="admin"
        detailBasePath="/admin/complaints"
        title="Cross-Department Complaint Registry"
        description="Filter by department, priority, status, assignment, or search terms with audited intervention controls."
      />
    </CommandShell>
  );
}
