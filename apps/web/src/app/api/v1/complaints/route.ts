import { after } from 'next/server';
import { createComplaintInputSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { AIError, BACKGROUND_AI_RETRY_POLICY } from '@civiclens/shared/ai';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';
import {
  generateAndPersistComplaintEmbedding,
  getServerGeminiProvider,
  loadActiveDepartmentsForAi,
  runClassificationWithPersistence,
} from '@/lib/ai-server';
import {
  listComplaintsScoped,
  mapComplaintRow,
  mapDepartmentRow,
  parseJsonRequestBody,
  translateDatabaseError,
} from '@/lib/complaints-server';

function scheduleBackgroundAiEnrichment(
  context: { requestId: string; complaintId: string },
  task: () => Promise<void>,
): void {
  const runSafe = async () => {
    try {
      await task();
    } catch (error) {
      logApiEvent('warn', 'ai.background_enrichment_failed', {
        requestId: context.requestId,
        complaintId: context.complaintId,
        errorCode: error instanceof AIError ? error.code : 'UNEXPECTED_ERROR',
      });
    }
  };

  try {
    after(runSafe);
  } catch {
    // Fallback strictly for non-request test harnesses (e.g., direct Vitest handler calls);
    // production Next.js App Router requests execute via after().
    void runSafe();
  }
}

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
    slaStatus: sp.get('slaStatus') ?? undefined,
    escalatedOnly: sp.get('escalatedOnly') ?? undefined,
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

  // Non-blocking Phase 05 AI enrichment: schedule via Next.js after() with a bounded
  // retry budget so HTTP 201 returns immediately and background tasks fit within serverless limits.
  let aiEmbeddingStatus: 'pending' | 'unconfigured' = 'unconfigured';
  const aiProvider = getServerGeminiProvider({ retryPolicy: BACKGROUND_AI_RETRY_POLICY });
  if (aiProvider.isConfigured()) {
    aiEmbeddingStatus = 'pending';
    scheduleBackgroundAiEnrichment({ requestId, complaintId: createdRow.id }, async () => {
      const activeDepts = await loadActiveDepartmentsForAi(supabase).catch(() => [
        mapDepartmentRow(deptRow),
      ]);

      const [embedResult, classifyResult] = await Promise.allSettled([
        generateAndPersistComplaintEmbedding({
          supabase,
          provider: aiProvider,
          complaint: {
            id: createdRow.id,
            title: createdRow.title,
            description: createdRow.description,
            category: createdRow.category,
            ward: createdRow.ward,
            departmentCode: deptRow.code,
          },
        }),
        runClassificationWithPersistence({
          supabase,
          provider: aiProvider,
          departments: activeDepts,
          input: {
            complaintId: createdRow.id,
            title: createdRow.title,
            description: createdRow.description,
            ward: createdRow.ward,
            address: createdRow.address,
            hasAttachments: false,
          },
          persist: true,
        }),
      ]);

      if (embedResult.status === 'fulfilled' && !embedResult.value.ok) {
        logApiEvent('warn', 'ai.background_embedding_failed', {
          requestId,
          complaintId: createdRow.id,
          errorCode: 'AI_EMBEDDING_FAILED',
        });
      } else if (embedResult.status === 'rejected') {
        logApiEvent('warn', 'ai.background_embedding_failed', {
          requestId,
          complaintId: createdRow.id,
          errorCode:
            embedResult.reason instanceof AIError ? embedResult.reason.code : 'UNEXPECTED_ERROR',
        });
      }

      if (classifyResult.status === 'rejected') {
        logApiEvent('warn', 'ai.background_classification_failed', {
          requestId,
          complaintId: createdRow.id,
          errorCode:
            classifyResult.reason instanceof AIError
              ? classifyResult.reason.code
              : 'UNEXPECTED_ERROR',
        });
      }
    });
  }

  return {
    status: 201,
    data: {
      complaint: mapComplaintRow(createdRow),
      department: mapDepartmentRow(deptRow),
      aiEmbeddingStatus,
    },
  };
});
