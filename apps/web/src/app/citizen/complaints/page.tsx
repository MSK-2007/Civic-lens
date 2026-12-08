import { CitizenShell } from '@/components/PortalShells';
import { ComplaintDirectoryView } from '@/components/ComplaintWorkflowViews';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function CitizenComplaintsPage() {
  await requireServerPageAccess({ redirectTo: '/citizen/complaints' });

  return (
    <CitizenShell
      title="My Complaints"
      subtitle="Track submissions, status timelines, and evidence"
    >
      <ComplaintDirectoryView
        mode="citizen"
        detailBasePath="/citizen/complaints"
        title="My Submitted Complaints"
        description="Search by reference number, filter by status, or open any issue to inspect its timeline or reopen resolved complaints."
        showCreateButton
      />
    </CitizenShell>
  );
}
