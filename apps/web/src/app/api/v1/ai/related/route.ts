import { aiRelatedRequestSchema } from '@civiclens/validation';
import { AppApiError } from '@civiclens/shared';
import { VERIFIED_EMBEDDING_VERSION } from '@civiclens/shared/ai';
import {
  assertPermission,
  logApiEvent,
  requireAuthenticatedUser,
  withApiHandler,
} from '@/lib/api-handler';
import {
  enforceAiActorRateLimit,
  generateAndPersistComplaintEmbedding,
  getServerGeminiProvider,
  mapAiErrorToApiError,
  runSimilarComplaintsSearch,
} from '@/lib/ai-server';
import { parseJsonRequestBody, requireAuthorizedComplaintRow } from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

export const POST = withApiHandler(async ({ request, requestId }) => {
  const { authContext, supabase } = await requireAuthenticatedUser(request);
  assertPermission(authContext, 'complaints:read_own');

  const rawBody = await parseJsonRequestBody(request);
  const parsed = aiRelatedRequestSchema.parse(rawBody);

  const complaint = await requireAuthorizedComplaintRow({
    supabase,
    authContext,
    complaintId: parsed.complaintId,
  });

  enforceAiActorRateLimit(authContext.userId, 'search');

  const provider = getServerGeminiProvider();
  try {
    const { data: existingEmbed } = await supabase
      .from('complaint_embeddings')
      .select('embedding, embedding_model, embedding_version, status')
      .eq('complaint_id', complaint.id)
      .maybeSingle();

    let vectorLiteral: string | null =
      existingEmbed?.status === 'ready' &&
      existingEmbed.embedding &&
      existingEmbed.embedding_model === provider.embeddingModel &&
      existingEmbed.embedding_version === VERIFIED_EMBEDDING_VERSION
        ? existingEmbed.embedding
        : null;

    if (!vectorLiteral) {
      const generated = await generateAndPersistComplaintEmbedding({
        supabase,
        provider,
        complaint: {
          id: complaint.id,
          title: complaint.title,
          description: complaint.description,
          category: complaint.category,
          ward: complaint.ward,
        },
      });
      if (!generated.ok) {
        throw new AppApiError('SERVICE_UNAVAILABLE', generated.errorMessage);
      }
      vectorLiteral = generated.vectorLiteral;
    }

    const related = await runSimilarComplaintsSearch({
      supabase,
      authContext,
      provider,
      queryVectorLiteral: vectorLiteral,
      embeddingModel: provider.embeddingModel,
      excludeComplaintId: complaint.id,
      sourceDepartmentId: complaint.department_id,
      sourceCategory: complaint.category,
      latitude: complaint.latitude,
      longitude: complaint.longitude,
      sourceCreatedAtIso: complaint.created_at,
      threshold: parsed.threshold,
      limit: parsed.limit,
    });

    logApiEvent('info', 'ai.related.searched', {
      requestId,
      complaintId: complaint.id,
      matchCount: related.length,
    });

    return {
      status: 200,
      data: {
        related,
        embeddingModel: provider.embeddingModel,
        threshold: parsed.threshold,
      },
    };
  } catch (error) {
    throw mapAiErrorToApiError(error);
  }
});
