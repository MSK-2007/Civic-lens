import { redirect } from 'next/navigation';
import { getDepartmentById } from '@civiclens/business-logic';
import { uuidSchema } from '@civiclens/validation';
import { CommandShell } from '@/components/PortalShells';
import { ComplaintDetailWorkbench } from '@/components/ComplaintWorkflowViews';
import { createRequestSupabaseClient } from '@/lib/api-handler';
import { requireServerPageAccess } from '@/lib/server-auth';
import { canViewComplaintRecord } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export default async function OfficerComplaintDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireServerPageAccess({
    allowedRoles: ['department_officer', 'administrator'],
    redirectTo: '/dashboard',
  });
  const { id } = await params;

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    redirect('/dashboard?error=not_found');
  }

  const supabase = await createRequestSupabaseClient();
  const { data: row } = await supabase
    .from('complaints')
    .select('id, reporter_id, department_id')
    .eq('id', parsedId.data)
    .maybeSingle();

  if (!row || !canViewComplaintRecord(session.authContext, row)) {
    redirect('/dashboard?error=unauthorized_department');
  }

  const dept = getDepartmentById(row.department_id);
  const backHref = dept ? `/dashboard/${dept.slug}` : '/dashboard';

  return (
    <CommandShell
      title={`${dept?.name ?? 'Department'} Complaint`}
      subtitle="Investigate, assign officers, transition status, and attach evidence"
      badgeLabel={dept?.code ?? 'Command'}
    >
      <ComplaintDetailWorkbench
        portalMode={session.user.role === 'administrator' ? 'admin' : 'officer'}
        complaintId={parsedId.data}
        backHref={backHref}
      />
    </CommandShell>
  );
}
