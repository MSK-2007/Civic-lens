import { createComplaintInputSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';
import {
  listComplaintsScoped,
  mapComplaintRow,
  mapDepartmentRow,
  parseJsonRequestBody,
  translateDatabaseError,
} from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(async ({ request }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const sp = request.nextUrl.searchParams;
  const rawQuery: Record<string, string | undefined> = {
    search: sp.get('search') ?? undefined,
    scope: sp.get('scope') ?? undefined,
    status: sp.get('status') ?? undefined,
    priority: sp.get('priority') ?? undefined,
    departmentId: sp.get('departmentId') ?? undefined,
    category: sp.get('category') ?? undefined,
    assignedToMe: sp.get('assignedToMe') ?? undefined,
    unassignedOnly: sp.get('unassignedOnly') ?? undefined,
    dateFrom: sp.get('dateFrom') ?? undefined,
    dateTo: sp.get('dateTo') ?? undefined,
    sortBy: sp.get('sortBy') ?? undefined,
    sortOrder: sp.get('sortOrder') ?? undefined,
    page: sp.get('page') ?? undefined,
    pageSize: sp.get('pageSize') ?? undefined,
  };

  const data = await listComplaintsScoped({ supabase, authContext, rawQuery });
  return { data };
});

export const POST = withApiHandler(async ({ request, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:create');

  const rawBody = await parseJsonRequestBody(request);
  const parsed = createComplaintInputSchema.parse(rawBody);

  const { data: createdRow, error: rpcError } = await supabase.rpc(
    'create_complaint_with_history',
    {
      p_category: parsed.category,
      p_title: parsed.title,
      p_description: parsed.description,
      p_latitude: parsed.location.latitude,
      p_longitude: parsed.location.longitude,
      p_address: parsed.location.address ?? null,
      p_ward: parsed.location.ward ?? null,
    },
  );

  if (rpcError || !createdRow) {
    throw translateDatabaseError(
      rpcError?.message ?? 'Unknown error creating complaint.',
      'Failed to create complaint.',
    );
  }

  const { data: deptRow, error: deptError } = await supabase
    .from('departments')
    .select(
      'id, category, slug, name, code, description, sla_target_hours, is_active, created_at, updated_at',
    )
    .eq('id', createdRow.department_id)
    .single();

  if (deptError || !deptRow) {
    throw new AppApiError('INTERNAL_ERROR', 'Complaint created, but department lookup failed.');
  }

  logApiEvent('info', 'complaint.created', {
    requestId,
    complaintId: createdRow.id,
    referenceNumber: createdRow.reference_number,
    departmentCode: deptRow.code,
  });

  return {
    status: 201,
    data: {
      complaint: mapComplaintRow(createdRow),
      department: mapDepartmentRow(deptRow),
    },
  };
});
