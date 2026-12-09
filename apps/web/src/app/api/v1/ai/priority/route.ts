import { aiPriorityRequestSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import {
  assertDepartmentAccess,
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';
import {
  enforceAiActorRateLimit,
  getServerGeminiProvider,
  loadActiveDepartmentsForAi,
  mapAiErrorToApiError,
  runPriorityWithPersistence,
} from '@/lib/ai-server';
import { parseJsonRequestBody, requireAuthorizedComplaintRow } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async ({ request, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:create');

  const rawBody = await parseJsonRequestBody(request);
  const parsed = aiPriorityRequestSchema.parse(rawBody);

  let complaintTitle = parsed.title ?? '';
  let complaintDescription = parsed.description ?? '';
  let complaintCategory = parsed.category;
  let complaintDepartmentId: string | undefined;
  let complaintWard = parsed.ward ?? null;
  let complaintAddress = parsed.address ?? null;

  if (parsed.complaintId) {
    const row = await requireAuthorizedComplaintRow({
      supabase,
      authContext,
      complaintId: parsed.complaintId,
    });
    if (parsed.persist) {
      assertPermission(authContext, 'department:manage_records');
      assertDepartmentAccess(authContext, row.department_id);
    }
    complaintTitle = row.title;
    complaintDescription = row.description;
    complaintCategory = row.category;
    complaintDepartmentId = row.department_id;
    complaintWard = row.ward;
    complaintAddress = row.address;
  } else if (parsed.persist) {
    throw new AppApiError(
      'VALIDATION_ERROR',
      'complaintId is required when persisting a priority recommendation.',
    );
  }

  enforceAiActorRateLimit(authContext.userId, 'infer');

  const departments = await loadActiveDepartmentsForAi(supabase);
  const matchedDept = departments.find(
    (d) =>
      (complaintDepartmentId && d.id === complaintDepartmentId) ||
      (complaintCategory && d.category === complaintCategory),
  );

  const provider = getServerGeminiProvider();
  try {
    const recommendation = await runPriorityWithPersistence({
      supabase,
      provider,
      input: {
        complaintId: parsed.complaintId,
        title: complaintTitle,
        description: complaintDescription,
        category: complaintCategory,
        departmentId: matchedDept?.id ?? complaintDepartmentId,
        departmentName: matchedDept?.name,
        affectedPeopleEstimate: parsed.affectedPeopleEstimate,
        ward: complaintWard,
        address: complaintAddress,
      },
      persist: Boolean(parsed.persist && parsed.complaintId),
    });

    logApiEvent('info', 'ai.priority.completed', {
      requestId,
      complaintId: parsed.complaintId ?? null,
      suggestedPriority: recommendation.suggestedPriority,
      confidenceLabel: recommendation.confidenceLabel,
      modelId: recommendation.modelId,
    });

    return {
      status: 200,
      data: { recommendation },
    };
  } catch (error) {
    throw mapAiErrorToApiError(error);
  }
});
