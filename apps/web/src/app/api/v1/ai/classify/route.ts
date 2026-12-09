import { aiClassifyRequestSchema } from '@civiclens/validation';
import {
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
  runClassificationWithPersistence,
} from '@/lib/ai-server';
import { parseJsonRequestBody, requireAuthorizedComplaintRow } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async ({ request, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:create');

  const rawBody = await parseJsonRequestBody(request);
  const parsed = aiClassifyRequestSchema.parse(rawBody);

  if (parsed.complaintId) {
    await requireAuthorizedComplaintRow({
      supabase,
      authContext,
      complaintId: parsed.complaintId,
    });
  }

  enforceAiActorRateLimit(authContext.userId, 'infer');

  const departments = await loadActiveDepartmentsForAi(supabase);
  const provider = getServerGeminiProvider();

  try {
    const classification = await runClassificationWithPersistence({
      supabase,
      provider,
      departments,
      input: parsed,
      persist: Boolean(parsed.persist && parsed.complaintId),
    });

    logApiEvent('info', 'ai.classification.completed', {
      requestId,
      complaintId: parsed.complaintId ?? null,
      suggestedCategory: classification.suggestedCategory,
      suggestedPriority: classification.suggestedPriority,
      confidenceLabel: classification.confidenceLabel,
      modelId: classification.modelId,
    });

    return {
      status: 200,
      data: { classification },
    };
  } catch (error) {
    throw mapAiErrorToApiError(error);
  }
});
