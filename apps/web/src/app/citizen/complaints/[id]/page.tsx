import { CitizenShell } from '@/components/PortalShells';
import { ComplaintDetailWorkbench } from '@/components/ComplaintWorkflowViews';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function CitizenComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireServerPageAccess({ redirectTo: '/citizen/complaints' });
  const { id } = await params;

  return (
    <CitizenShell
      title="Complaint Detail"
      subtitle="Full tracking, evidence gallery, and audit timeline"
    >
      <ComplaintDetailWorkbench
        portalMode="citizen"
        complaintId={id}
        backHref="/citizen/complaints"
      />
    </CitizenShell>
  );
}
