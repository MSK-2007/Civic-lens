import { CitizenShell } from '@/components/PortalShells';
import { ComplaintSubmissionForm } from '@/components/ComplaintWorkflowViews';
import { requireServerPageAccess } from '@/lib/server-auth';

export const dynamic = 'force-dynamic';

export default async function NewCitizenComplaintPage() {
  await requireServerPageAccess({ redirectTo: '/citizen/complaints/new' });

  return (
    <CitizenShell
      title="Report Civic Issue"
      subtitle="Submit a real public complaint to municipal teams"
    >
      <ComplaintSubmissionForm />
    </CitizenShell>
  );
}
