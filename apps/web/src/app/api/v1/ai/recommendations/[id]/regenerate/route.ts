import { aiRecommendationRegenerateSchema, uuidSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import {
  assertDepartmentAccess,
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withRouteApiHandler,
} from '@/lib/api-handler';
import {
  enforceAiActorRateLimit,
  generateAndPersistComplaintEmbedding,
  getServerGeminiProvider,
  loadActiveDepartmentsForAi,
  mapAiErrorToApiError,
  mapRecommendationRow,
  runClassificationWithPersistence,
  runPriorityWithPersistence,
} from '@/lib/ai-server';
import { parseJsonRequestBody, requireAuthorizedComplaintRow } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withRouteApiHandler(async ({ request, params, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'department:manage_records');

  const recommendationId = uuidSchema.parse(params.id);
  const rawBody = await parseJsonRequestBody(request).catch(() => ({}));
  const parsed = aiRecommendationRegenerateSchema.parse(rawBody ?? {});

  const { data: existingRec } = await supabase
    .from('ai_recommendations')
    .select('id, complaint_id, recommendation_type')
    .eq('id', recommendationId)
    .maybeSingle();

  if (!existingRec) {
    throw new AppApiError('NOT_FOUND', 'AI recommendation not found or inaccessible.');
  }

  const complaint = await requireAuthorizedComplaintRow({
    supabase,
    authContext,
    complaintId: existingRec.complaint_id,
  });
  assertDepartmentAccess(authContext, complaint.department_id);

  enforceAiActorRateLimit(authContext.userId, 'infer');

  const departments = await loadActiveDepartmentsForAi(supabase);
  const provider = getServerGeminiProvider();
  const matchedDept = departments.find((d) => d.id === complaint.department_id);

  try {
    let newRecId: string | undefined;
    if (existingRec.recommendation_type === 'priority') {
      const priorityResult = await runPriorityWithPersistence({
        supabase,
        provider,
        input: {
          complaintId: complaint.id,
          title: complaint.title,
          description: complaint.description,
          category: complaint.category,
          departmentId: complaint.department_id,
          departmentName: matchedDept?.name,
          ward: complaint.ward,
          address: complaint.address,
        },
        persist: true,
      });
      newRecId = priorityResult.recommendationId;
    } else {
      const classResult = await runClassificationWithPersistence({
        supabase,
        provider,
        departments,
        input: {
          complaintId: complaint.id,
          title: complaint.title,
          description: complaint.description,
          ward: complaint.ward,
          address: complaint.address,
          hasAttachments: false,
        },
        persist: true,
      });
      newRecId = classResult.recommendationId;
    }

    let embeddingStatus: string | undefined;
    if (parsed.refreshEmbedding) {
      const embedRes = await generateAndPersistComplaintEmbedding({
        supabase,
        provider,
        complaint: {
          id: complaint.id,
          title: complaint.title,
          description: complaint.description,
          category: complaint.category,
          ward: complaint.ward,
          departmentCode: matchedDept?.code,
        },
      });
      embeddingStatus = embedRes.ok ? 'ready' : 'failed';
    }

    const { data: freshRec, error: fetchErr } = await supabase
      .from('ai_recommendations')
      .select(
        'id, complaint_id, recommendation_type, model_identifier, prompt_version, status, suggested_category, suggested_department_id, suggested_priority, priority_score, confidence, confidence_label, explanation, supporting_evidence, keywords, requires_human_review, review_status, reviewed_by, reviewed_at, override_reason, error_message, created_at, updated_at',
      )
      .eq('id', newRecId ?? recommendationId)
      .single();

    if (fetchErr || !freshRec) {
      throw new AppApiError(
        'INTERNAL_ERROR',
        'Regenerated AI recommendation could not be retrieved.',
      );
    }

    logApiEvent('info', 'ai.recommendation.regenerated', {
      requestId,
      previousRecommendationId: recommendationId,
      newRecommendationId: freshRec.id,
      complaintId: complaint.id,
    });

    return {
      status: 200,
      data: {
        recommendation: mapRecommendationRow(freshRec),
        embeddingStatus,
      },
    };
  } catch (error) {
    await Promise.resolve(
      supabase.rpc('record_ai_recommendation', {
        p_complaint_id: complaint.id,
        p_recommendation_type: existingRec.recommendation_type,
        p_model_identifier: provider.model,
        p_status: 'failed',
        p_explanation: 'AI regeneration failed safely; complaint data unchanged.',
        p_error_message:
          error instanceof Error ? error.message.slice(0, 480) : 'Regeneration error',
      }),
    ).catch(() => undefined);

    throw mapAiErrorToApiError(error);
  }
});
