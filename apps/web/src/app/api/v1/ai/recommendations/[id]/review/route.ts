import { aiRecommendationReviewSchema, uuidSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';
import { enforceAiActorRateLimit, mapRecommendationRow } from '@/lib/ai-server';
import { parseJsonRequestBody, translateDatabaseError } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withRouteApiHandler(async ({ request, params, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'department:manage_records');

  const recommendationId = uuidSchema.parse(params.id);
  const rawBody = await parseJsonRequestBody(request);
  const parsed = aiRecommendationReviewSchema.parse(rawBody);

  enforceAiActorRateLimit(authContext.userId, 'review');

  const { data: recRow, error: rpcError } = await supabase.rpc('review_ai_recommendation', {
    p_recommendation_id: recommendationId,
    p_decision: parsed.decision,
    p_override_reason: parsed.overrideReason ?? null,
    p_apply_priority: parsed.applyPriority,
    p_override_priority: parsed.overridePriority ?? null,
  });

  if (rpcError || !recRow) {
    if (rpcError?.message?.toLowerCase().includes('does not exist')) {
      throw new AppApiError('NOT_FOUND', 'AI recommendation not found.');
    }
    throw translateDatabaseError(
      rpcError?.message ?? 'Failed to review AI recommendation.',
      'AI recommendation review failed.',
    );
  }

  logApiEvent('info', 'ai.recommendation.reviewed', {
    requestId,
    recommendationId,
    decision: parsed.decision,
    applyPriority: parsed.applyPriority,
  });

  return {
    status: 200,
    data: {
      recommendation: mapRecommendationRow(recRow),
    },
  };
});
