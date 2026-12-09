import { aiRelationshipUpsertSchema } from '@civiclens/validation';
import {
  assertDepartmentAccess,
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';
import { enforceAiActorRateLimit } from '@/lib/ai-server';
import {
  parseJsonRequestBody,
  requireAuthorizedComplaintRow,
  translateDatabaseError,
} from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async ({ request, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'department:manage_records');

  const rawBody = await parseJsonRequestBody(request);
  const parsed = aiRelationshipUpsertSchema.parse(rawBody);

  const [sourceRow, targetRow] = await Promise.all([
    requireAuthorizedComplaintRow({
      supabase,
      authContext,
      complaintId: parsed.sourceComplaintId,
    }),
    requireAuthorizedComplaintRow({
      supabase,
      authContext,
      complaintId: parsed.targetComplaintId,
    }),
  ]);

  assertDepartmentAccess(authContext, sourceRow.department_id);
  assertDepartmentAccess(authContext, targetRow.department_id);

  enforceAiActorRateLimit(authContext.userId, 'review');

  const { data: rel, error: rpcError } = await supabase.rpc('upsert_complaint_relationship', {
    p_source_complaint_id: parsed.sourceComplaintId,
    p_target_complaint_id: parsed.targetComplaintId,
    p_relationship_kind: parsed.relationshipKind,
    p_similarity_score: null,
    p_distance_meters: null,
    p_explanation:
      parsed.reviewNotes?.trim() ||
      `Human-verified ${parsed.relationshipKind.replace('_', ' ')} relationship.`,
    p_model_identifier: null,
    p_review_status: parsed.reviewStatus,
    p_review_notes: parsed.reviewNotes ?? null,
  });

  if (rpcError || !rel) {
    throw translateDatabaseError(
      rpcError?.message ?? 'Failed to save complaint relationship.',
      'Relationship update failed.',
    );
  }

  logApiEvent('info', 'ai.relationship.reviewed', {
    requestId,
    relationshipId: rel.id,
    relationshipKind: rel.relationship_kind,
    reviewStatus: rel.review_status,
  });

  return {
    status: 200,
    data: {
      relationship: {
        id: rel.id,
        sourceComplaintId: rel.source_complaint_id,
        targetComplaintId: rel.target_complaint_id,
        relationshipKind: rel.relationship_kind,
        similarityScore: rel.similarity_score !== null ? Number(rel.similarity_score) : null,
        distanceMeters:
          rel.distance_meters !== null ? Math.round(Number(rel.distance_meters)) : null,
        explanation: rel.explanation,
        modelIdentifier: rel.model_identifier,
        reviewStatus: rel.review_status,
        reviewedBy: rel.reviewed_by,
        reviewedAt: rel.reviewed_at,
        reviewNotes: rel.review_notes,
        createdAt: rel.created_at,
      },
    },
  };
});
