import { aiDuplicatesRequestSchema } from '@civiclens/validation';
import { buildComplaintEmbeddingText, formatPgVectorLiteral } from '@civiclens/shared/ai';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';
import {
  enforceAiActorRateLimit,
  getServerGeminiProvider,
  mapAiErrorToApiError,
  runSimilarComplaintsSearch,
} from '@/lib/ai-server';
import { parseJsonRequestBody, requireAuthorizedComplaintRow } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async ({ request, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:create');

  const rawBody = await parseJsonRequestBody(request);
  const parsed = aiDuplicatesRequestSchema.parse(rawBody);

  let sourceTitle = parsed.title ?? '';
  let sourceDescription = parsed.description ?? '';
  let sourceCategory = parsed.category ?? null;
  let sourceDepartmentId: string | null = null;
  let sourceWard = parsed.ward ?? null;
  let sourceLat = parsed.latitude ?? null;
  let sourceLng = parsed.longitude ?? null;
  let sourceCreatedAt: string | undefined;

  if (parsed.complaintId) {
    const existing = await requireAuthorizedComplaintRow({
      supabase,
      authContext,
      complaintId: parsed.complaintId,
    });
    sourceTitle = existing.title;
    sourceDescription = existing.description;
    sourceCategory = existing.category;
    sourceDepartmentId = existing.department_id;
    sourceWard = existing.ward;
    sourceLat = existing.latitude;
    sourceLng = existing.longitude;
    sourceCreatedAt = existing.created_at;
  }

  enforceAiActorRateLimit(authContext.userId, 'search');

  const provider = getServerGeminiProvider();
  try {
    const embeddingText = buildComplaintEmbeddingText({
      title: sourceTitle,
      description: sourceDescription,
      category: sourceCategory,
      ward: sourceWard,
    });
    const embedding = await provider.generateEmbedding({
      text: embeddingText,
      taskType: 'RETRIEVAL_QUERY',
    });
    const queryVectorLiteral = formatPgVectorLiteral(embedding.vector, embedding.dimensions);

    const candidates = await runSimilarComplaintsSearch({
      supabase,
      authContext,
      provider,
      queryVectorLiteral,
      embeddingModel: embedding.modelId,
      excludeComplaintId: parsed.complaintId ?? null,
      sourceDepartmentId,
      sourceCategory,
      latitude: sourceLat,
      longitude: sourceLng,
      sourceCreatedAtIso: sourceCreatedAt,
      threshold: parsed.threshold,
      limit: parsed.limit,
    });

    if (
      parsed.persistCandidates &&
      parsed.complaintId &&
      (authContext.role === 'administrator' || authContext.role === 'department_officer')
    ) {
      for (const candidate of candidates.slice(0, 5)) {
        const { error: relError } = await supabase.rpc('upsert_complaint_relationship', {
          p_source_complaint_id: parsed.complaintId,
          p_target_complaint_id: candidate.complaintId,
          p_relationship_kind: candidate.relationshipKind,
          p_similarity_score: candidate.similarityScore,
          p_distance_meters: candidate.distanceMeters,
          p_explanation: candidate.explanation,
          p_model_identifier: embedding.modelId,
          p_review_status: 'pending',
          p_review_notes: null,
        });
        if (relError) {
          logApiEvent('warn', 'ai.relationship.persist_failed', {
            requestId,
            sourceComplaintId: parsed.complaintId,
            targetComplaintId: candidate.complaintId,
            reason: relError.message,
          });
        }
      }
    }

    logApiEvent('info', 'ai.duplicates.searched', {
      requestId,
      complaintId: parsed.complaintId ?? null,
      candidateCount: candidates.length,
      modelId: embedding.modelId,
    });

    return {
      status: 200,
      data: {
        candidates,
        embeddingModel: embedding.modelId,
        threshold: parsed.threshold,
      },
    };
  } catch (error) {
    throw mapAiErrorToApiError(error);
  }
});
