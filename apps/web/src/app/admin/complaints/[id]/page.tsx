import { CommandShell } from '@/components/PortalShells';
import { ComplaintDetailWorkbench } from '@/components/ComplaintWorkflowViews';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function AdminComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireServerPageAccess({
    allowedRoles: ['administrator'],
    redirectTo: '/admin/complaints',
  });
  const { id } = await params;

  return (
    <CommandShell
      title="Administrator Complaint Intervention"
      subtitle="Full oversight, reassignment, status override, and audit history"
      badgeLabel="Administrator"
    >
      <ComplaintDetailWorkbench portalMode="admin" complaintId={id} backHref="/admin/complaints" />
    </CommandShell>
  );
}
