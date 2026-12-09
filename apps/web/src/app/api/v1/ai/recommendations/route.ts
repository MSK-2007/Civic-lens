import { aiRecommendationListQuerySchema } from '@civiclens/validation';
import type {
  AiRecommendationRecord,
  ComplaintEmbeddingStatus,
  ComplaintRelationshipRecord,
  PaginatedResult,
} from '@civiclens/types';
import { AppApiError } from '@civiclens/shared';
import { assertPermission, requireAuthenticatedUser, withApiHandler } from '@/lib/api-handler';
import {
  buildAdminAiGovernanceOverview,
  getServerGeminiProvider,
  mapRecommendationRow,
} from '@/lib/ai-server';
import { requireAuthorizedComplaintRow } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler<unknown>(async ({ request }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const sp = request.nextUrl.searchParams;
  const query = aiRecommendationListQuerySchema.parse({
    complaintId: sp.get('complaintId') ?? undefined,
    recommendationType: sp.get('recommendationType') ?? undefined,
    reviewStatus: sp.get('reviewStatus') ?? undefined,
    status: sp.get('status') ?? undefined,
    overview: sp.get('overview') ?? undefined,
    page: sp.get('page') ?? undefined,
    pageSize: sp.get('pageSize') ?? undefined,
  });

  if (query.overview) {
    assertPermission(authContext, 'admin:portal');
    const overview = await buildAdminAiGovernanceOverview(supabase);
    return { data: overview };
  }

  const provider = getServerGeminiProvider();
  const aiStatus = await provider.healthCheck();

  if (query.complaintId) {
    await requireAuthorizedComplaintRow({
      supabase,
      authContext,
      complaintId: query.complaintId,
    });

    const canReviewLinks =
      authContext.role === 'administrator' || authContext.role === 'department_officer';

    const [recRes, embedRes, relRes] = await Promise.all([
      supabase
        .from('ai_recommendations')
        .select(
          'id, complaint_id, recommendation_type, model_identifier, prompt_version, status, suggested_category, suggested_department_id, suggested_priority, priority_score, confidence, confidence_label, explanation, supporting_evidence, keywords, requires_human_review, review_status, reviewed_by, reviewed_at, override_reason, error_message, created_at, updated_at',
        )
        .eq('complaint_id', query.complaintId)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('complaint_embeddings')
        .select(
          'complaint_id, embedding_model, embedding_version, dimensions, status, attempt_count, last_error, generated_at, updated_at',
        )
        .eq('complaint_id', query.complaintId)
        .maybeSingle(),
      canReviewLinks
        ? supabase
            .from('complaint_relationships')
            .select(
              'id, source_complaint_id, target_complaint_id, relationship_kind, similarity_score, distance_meters, explanation, model_identifier, review_status, reviewed_by, reviewed_at, review_notes, created_at',
            )
            .or(
              `source_complaint_id.eq.${query.complaintId},target_complaint_id.eq.${query.complaintId}`,
            )
            .order('created_at', { ascending: false })
            .limit(15)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (recRes.error) {
      throw new AppApiError(
        'INTERNAL_ERROR',
        `Failed to load AI recommendations: ${recRes.error.message}`,
      );
    }
    if (embedRes.error) {
      throw new AppApiError(
        'INTERNAL_ERROR',
        `Failed to load embedding status: ${embedRes.error.message}`,
      );
    }
    if (relRes.error) {
      throw new AppApiError(
        'INTERNAL_ERROR',
        `Failed to load complaint relationships: ${relRes.error.message}`,
      );
    }

    const recommendations: AiRecommendationRecord[] = (recRes.data ?? []).map((row) =>
      mapRecommendationRow(row),
    );

    const embeddingStatus: ComplaintEmbeddingStatus | null = embedRes.data
      ? {
          complaintId: embedRes.data.complaint_id,
          embeddingModel: embedRes.data.embedding_model,
          embeddingVersion: embedRes.data.embedding_version,
          dimensions: embedRes.data.dimensions,
          status: embedRes.data.status,
          attemptCount: embedRes.data.attempt_count,
          lastError: embedRes.data.last_error,
          generatedAt: embedRes.data.generated_at,
          updatedAt: embedRes.data.updated_at,
        }
      : null;

    const relationships: ComplaintRelationshipRecord[] = (relRes.data ?? []).map((rel) => ({
      id: rel.id,
      sourceComplaintId: rel.source_complaint_id,
      targetComplaintId: rel.target_complaint_id,
      relationshipKind: rel.relationship_kind,
      similarityScore: rel.similarity_score !== null ? Number(rel.similarity_score) : null,
      distanceMeters: rel.distance_meters !== null ? Math.round(Number(rel.distance_meters)) : null,
      explanation: rel.explanation,
      modelIdentifier: rel.model_identifier,
      reviewStatus: rel.review_status,
      reviewedBy: rel.reviewed_by,
      reviewedAt: rel.reviewed_at,
      reviewNotes: rel.review_notes,
      createdAt: rel.created_at,
    }));

    return {
      data: {
        recommendations,
        embeddingStatus,
        relationships,
        aiStatus: {
          configured: aiStatus.configured,
          model: aiStatus.model,
          embeddingModel: aiStatus.embeddingModel,
          embeddingDimensions: aiStatus.embeddingDimensions,
          embeddingCompatible: aiStatus.embeddingCompatible,
          message: aiStatus.message,
        },
      },
    };
  }

  // Queue-wide recommendation listing is strictly restricted to officers & administrators
  assertPermission(authContext, 'department:read_assigned');

  let builder = supabase
    .from('ai_recommendations')
    .select(
      'id, complaint_id, recommendation_type, model_identifier, prompt_version, status, suggested_category, suggested_department_id, suggested_priority, priority_score, confidence, confidence_label, explanation, supporting_evidence, keywords, requires_human_review, review_status, reviewed_by, reviewed_at, override_reason, error_message, created_at, updated_at',
      { count: 'exact' },
    );

  if (query.recommendationType !== 'all') {
    builder = builder.eq('recommendation_type', query.recommendationType);
  }
  if (query.reviewStatus !== 'all') {
    builder = builder.eq('review_status', query.reviewStatus);
  }
  if (query.status !== 'all') {
    builder = builder.eq('status', query.status);
  }

  const from = (query.page - 1) * query.pageSize;
  const to = from + query.pageSize - 1;
  const { data, count, error } = await builder
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw new AppApiError('INTERNAL_ERROR', `Failed to load AI recommendations: ${error.message}`);
  }

  const rows = data ?? [];
  const complaintIds = [...new Set(rows.map((r) => r.complaint_id))];
  const { data: complaintRows, error: complaintLookupError } =
    complaintIds.length > 0
      ? await supabase
          .from('complaints')
          .select('id, reference_number, title, department_id')
          .in('id', complaintIds)
      : { data: [], error: null };

  if (complaintLookupError) {
    throw new AppApiError(
      'INTERNAL_ERROR',
      `Failed to load complaint details for AI recommendations: ${complaintLookupError.message}`,
    );
  }

  const complaintMap = new Map((complaintRows ?? []).map((c) => [c.id, c]));

  const items: AiRecommendationRecord[] = rows.map((row) => {
    const c = complaintMap.get(row.complaint_id);
    return mapRecommendationRow(row, {
      complaintReferenceNumber: c?.reference_number,
      complaintTitle: c?.title,
      departmentId: c?.department_id,
    });
  });

  const total = count ?? items.length;
  const result: PaginatedResult<AiRecommendationRecord> = {
    items,
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  };
  return { data: result };
});
