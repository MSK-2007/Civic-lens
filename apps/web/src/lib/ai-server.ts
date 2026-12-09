import type {
  AiClassificationResult,
  AiGovernanceOverview,
  AiPriorityResult,
  AiRecommendationRecord,
  ComplaintEmbeddingStatus,
  ComplaintRelationshipKind,
  ComplaintRelationshipRecord,
  Department,
  SemanticDuplicateMatch,
  UserRole,
} from '@civiclens/types';
import type { AuthContext } from '@civiclens/business-logic';
import {
  AIError,
  AI_CONFIDENCE_CONTRACT_NOTE,
  assertAiRateLimit,
  buildComplaintEmbeddingText,
  classifyConfidenceLabel,
  computeSha256Hex,
  createGeminiProviderFromEnv,
  formatPgVectorLiteral,
  VERIFIED_EMBEDDING_VERSION,
  type GeminiProviderAdapter,
  type RetryPolicy,
} from '@civiclens/shared/ai';
import { AppApiError } from '@civiclens/shared';
import { type Json, type ServerSupabaseClient } from '@civiclens/shared/supabase-server';
import { mapDepartmentRow } from './complaints-server';

export function getServerGeminiProvider(options?: {
  retryPolicy?: Partial<RetryPolicy>;
}): GeminiProviderAdapter {
  return createGeminiProviderFromEnv(process.env, {
    retryPolicy: options?.retryPolicy,
  });
}

export function enforceAiActorRateLimit(
  userId: string,
  bucket: 'infer' | 'search' | 'review',
): void {
  const maxRequests = bucket === 'infer' ? 20 : bucket === 'search' ? 30 : 40;
  try {
    assertAiRateLimit({
      key: `ai:${bucket}:${userId}`,
      maxRequests,
      windowMs: 60_000,
    });
  } catch (error) {
    throw mapAiErrorToApiError(error);
  }
}

export function mapAiErrorToApiError(error: unknown): AppApiError {
  if (error instanceof AppApiError) {
    return error;
  }
  if (error instanceof AIError) {
    if (error.code === 'AI_NOT_CONFIGURED') {
      return new AppApiError('SERVICE_UNAVAILABLE', error.message, [
        { code: 'AI_NOT_CONFIGURED', message: error.message },
      ]);
    }
    if (error.code === 'AI_RATE_LIMITED') {
      return new AppApiError('RATE_LIMITED', error.message, [
        { code: 'AI_RATE_LIMITED', message: error.message },
      ]);
    }
    if (error.code === 'AI_INVALID_INPUT') {
      return new AppApiError('VALIDATION_ERROR', error.message, [
        { code: 'AI_INVALID_INPUT', message: error.message },
      ]);
    }
    if (
      error.code === 'AI_TIMEOUT' ||
      error.code === 'AI_PROVIDER_ERROR' ||
      error.code === 'AI_INVALID_RESPONSE'
    ) {
      return new AppApiError('SERVICE_UNAVAILABLE', error.message, [
        { code: error.code, message: error.message },
      ]);
    }
    return new AppApiError('INTERNAL_ERROR', error.message, [
      { code: error.code, message: error.message },
    ]);
  }
  return new AppApiError(
    'SERVICE_UNAVAILABLE',
    'AI operation could not be completed at this time.',
    [{ code: 'AI_PROVIDER_ERROR', message: 'Unexpected AI failure' }],
  );
}

export async function loadActiveDepartmentsForAi(
  supabase: ServerSupabaseClient,
): Promise<Department[]> {
  const { data, error } = await supabase
    .from('departments')
    .select(
      'id, category, slug, name, code, description, sla_target_hours, is_active, created_at, updated_at',
    )
    .eq('is_active', true)
    .order('code', { ascending: true });

  if (error || !data || data.length === 0) {
    throw new AppApiError('INTERNAL_ERROR', 'Active department catalog could not be loaded.');
  }
  return data.map(mapDepartmentRow);
}

export function resolveComplaintDetailHref(role: UserRole, complaintId: string): string {
  switch (role) {
    case 'administrator':
      return `/admin/complaints/${complaintId}`;
    case 'department_officer':
      return `/dashboard/complaints/${complaintId}`;
    case 'citizen':
    default:
      return `/citizen/complaints/${complaintId}`;
  }
}

export function classifySemanticRelationship(params: {
  similarityScore: number;
  distanceMeters: number | null;
  sameDepartment: boolean;
  sourceCreatedAtIso?: string;
  targetCreatedAtIso: string;
}): { kind: ComplaintRelationshipKind; explanation: string } {
  const simPct = `${(params.similarityScore * 100).toFixed(1)}%`;
  const sourceTime = params.sourceCreatedAtIso ? Date.parse(params.sourceCreatedAtIso) : Date.now();
  const targetTime = Date.parse(params.targetCreatedAtIso);
  const hoursApart =
    Number.isFinite(sourceTime) && Number.isFinite(targetTime)
      ? Math.abs(sourceTime - targetTime) / (1000 * 60 * 60)
      : null;

  const distLabel =
    params.distanceMeters !== null
      ? `${Math.round(params.distanceMeters)}m apart`
      : 'GPS distance not compared';
  const timeLabel =
    hoursApart !== null ? `${Math.round(hoursApart)}h apart` : 'recent filing window';

  if (
    params.similarityScore >= 0.85 &&
    params.sameDepartment &&
    (params.distanceMeters === null || params.distanceMeters <= 250)
  ) {
    return {
      kind: 'potential_duplicate',
      explanation: `High semantic similarity (${simPct}, non-identical guarantee) within the same department (${distLabel}, ${timeLabel}). Human review required before linking.`,
    };
  }

  if (
    params.distanceMeters !== null &&
    params.distanceMeters <= 500 &&
    (hoursApart === null || hoursApart <= 72) &&
    params.similarityScore >= 0.65
  ) {
    return {
      kind: 'related_incident',
      explanation: `Proximity and semantic match (${simPct}, ${distLabel}, ${timeLabel}) suggest a nearby or concurrent civic incident.`,
    };
  }

  if (params.similarityScore >= 0.72 && params.sameDepartment) {
    return {
      kind: 'similar_issue',
      explanation: `Moderate semantic similarity (${simPct}) in the same municipal department (${distLabel}).`,
    };
  }

  return {
    kind: 'uncertain',
    explanation: `Partial semantic overlap (${simPct}, ${distLabel}); insufficient evidence for duplicate classification without manual review.`,
  };
}

export async function generateAndPersistComplaintEmbedding(params: {
  supabase: ServerSupabaseClient;
  provider: GeminiProviderAdapter;
  complaint: {
    id: string;
    title: string;
    description: string;
    category: string;
    ward: string | null;
    departmentCode?: string;
  };
}): Promise<
  { ok: true; vectorLiteral: string; modelId: string } | { ok: false; errorMessage: string }
> {
  const text = buildComplaintEmbeddingText({
    title: params.complaint.title,
    description: params.complaint.description,
    category: params.complaint.category,
    ward: params.complaint.ward,
  });
  const contentHash = await computeSha256Hex(text);

  try {
    const embedding = await params.provider.generateEmbedding({
      text,
      taskType: 'RETRIEVAL_DOCUMENT',
    });
    const vectorLiteral = formatPgVectorLiteral(embedding.vector, embedding.dimensions);

    const { error: upsertErr } = await params.supabase.rpc('upsert_complaint_embedding', {
      p_complaint_id: params.complaint.id,
      p_embedding_model: embedding.modelId,
      p_embedding_version: embedding.embeddingVersion,
      p_content_hash: contentHash,
      p_embedding: vectorLiteral,
      p_status: 'ready',
      p_last_error: null,
      p_metadata: {
        category: params.complaint.category,
        departmentCode: params.complaint.departmentCode ?? null,
        normalizedL2Norm: embedding.normalizedL2Norm,
      } as Json,
    });

    if (upsertErr) {
      return { ok: false, errorMessage: upsertErr.message };
    }
    return { ok: true, vectorLiteral, modelId: embedding.modelId };
  } catch (error) {
    const safeMessage =
      error instanceof AIError
        ? error.message
        : 'Embedding generation failed safely without interrupting complaint storage.';

    await Promise.resolve(
      params.supabase.rpc('upsert_complaint_embedding', {
        p_complaint_id: params.complaint.id,
        p_embedding_model: params.provider.embeddingModel,
        p_embedding_version: VERIFIED_EMBEDDING_VERSION,
        p_content_hash: contentHash,
        p_embedding: null,
        p_status: 'failed',
        p_last_error: safeMessage.slice(0, 480),
        p_metadata: {
          category: params.complaint.category,
          departmentCode: params.complaint.departmentCode ?? null,
        } as Json,
      }),
    ).catch(() => undefined);

    return { ok: false, errorMessage: safeMessage };
  }
}

export async function runClassificationWithPersistence(params: {
  supabase: ServerSupabaseClient;
  provider: GeminiProviderAdapter;
  departments: Department[];
  input: {
    complaintId?: string;
    title: string;
    description: string;
    ward?: string | null;
    address?: string | null;
    hasAttachments?: boolean;
  };
  persist: boolean;
}): Promise<AiClassificationResult> {
  const aiOut = await params.provider.classifyComplaint({
    complaintId: params.input.complaintId,
    title: params.input.title,
    description: params.input.description,
    ward: params.input.ward,
    address: params.input.address,
    hasAttachments: Boolean(params.input.hasAttachments),
    departments: params.departments,
  });

  const matchedDept = params.departments.find((d) => d.category === aiOut.suggestedCategory);
  if (!matchedDept) {
    throw new AIError(
      'AI_INVALID_RESPONSE',
      `Classification category "${aiOut.suggestedCategory}" is not mapped to an active department.`,
      false,
    );
  }

  const confidenceLabel = aiOut.confidenceLabel ?? classifyConfidenceLabel(aiOut.confidence);
  let recommendationId: string | undefined;

  if (params.persist && params.input.complaintId) {
    const { data: recRow, error: recError } = await params.supabase.rpc(
      'record_ai_recommendation',
      {
        p_complaint_id: params.input.complaintId,
        p_recommendation_type: 'classification',
        p_model_identifier: aiOut.modelId,
        p_status: 'ready',
        p_suggested_category: matchedDept.category,
        p_suggested_department_id: matchedDept.id,
        p_suggested_priority: aiOut.suggestedPriority,
        p_priority_score: aiOut.priorityScore,
        p_confidence: aiOut.confidence,
        p_confidence_label: confidenceLabel,
        p_explanation: aiOut.rationale,
        p_supporting_evidence: aiOut.urgencySignals as unknown as Json,
        p_keywords: aiOut.keywords ?? [],
        p_requires_human_review: aiOut.requiresHumanReview,
        p_raw_structured_output: {
          suggestedCategory: matchedDept.category,
          suggestedDepartmentCode: matchedDept.code,
          suggestedPriority: aiOut.suggestedPriority,
          priorityScore: aiOut.priorityScore,
          confidence: aiOut.confidence,
          confidenceLabel,
          promptInjectionDetected: Boolean(aiOut.promptInjectionDetected),
        } as Json,
      },
    );

    if (recError) {
      throw new AppApiError('FORBIDDEN', recError.message);
    }
    recommendationId = recRow?.id;
  }

  return {
    recommendationId,
    suggestedCategory: matchedDept.category,
    suggestedDepartmentId: matchedDept.id,
    suggestedDepartmentCode: matchedDept.code,
    suggestedDepartmentName: matchedDept.name,
    suggestedPriority: aiOut.suggestedPriority,
    priorityScore: aiOut.priorityScore,
    confidence: aiOut.confidence,
    confidenceLabel,
    confidenceNote: AI_CONFIDENCE_CONTRACT_NOTE,
    explanation: aiOut.rationale,
    keywords: aiOut.keywords ?? [],
    urgencySignals: aiOut.urgencySignals,
    requiresHumanReview: aiOut.requiresHumanReview,
    promptInjectionDetected: aiOut.promptInjectionDetected,
    modelId: aiOut.modelId,
    generatedAt: new Date().toISOString(),
    isAdvisoryOnly: true,
  };
}

export async function runPriorityWithPersistence(params: {
  supabase: ServerSupabaseClient;
  provider: GeminiProviderAdapter;
  input: {
    complaintId?: string;
    title: string;
    description: string;
    category?: Department['category'];
    departmentId?: string;
    departmentName?: string;
    affectedPeopleEstimate?: number | null;
    ward?: string | null;
    address?: string | null;
  };
  persist: boolean;
}): Promise<AiPriorityResult> {
  const aiOut = await params.provider.recommendPriority({
    title: params.input.title,
    description: params.input.description,
    category: params.input.category,
    departmentName: params.input.departmentName,
    affectedPeopleEstimate: params.input.affectedPeopleEstimate,
    ward: params.input.ward,
    address: params.input.address,
  });

  let recommendationId: string | undefined;
  if (params.persist && params.input.complaintId) {
    const { data: recRow, error: recError } = await params.supabase.rpc(
      'record_ai_recommendation',
      {
        p_complaint_id: params.input.complaintId,
        p_recommendation_type: 'priority',
        p_model_identifier: aiOut.modelId,
        p_status: 'ready',
        p_suggested_category: params.input.category ?? null,
        p_suggested_department_id: params.input.departmentId ?? null,
        p_suggested_priority: aiOut.suggestedPriority,
        p_priority_score: aiOut.priorityScore,
        p_confidence: aiOut.confidence,
        p_confidence_label: aiOut.confidenceLabel,
        p_explanation: aiOut.explanation,
        p_supporting_evidence: aiOut.supportingEvidence as unknown as Json,
        p_keywords: [],
        p_requires_human_review: aiOut.requiresHumanReview,
        p_raw_structured_output: {
          suggestedPriority: aiOut.suggestedPriority,
          priorityScore: aiOut.priorityScore,
          confidence: aiOut.confidence,
          confidenceLabel: aiOut.confidenceLabel,
          promptInjectionDetected: Boolean(aiOut.promptInjectionDetected),
        } as Json,
      },
    );
    if (recError) {
      throw new AppApiError('FORBIDDEN', recError.message);
    }
    recommendationId = recRow?.id;
  }

  return {
    recommendationId,
    suggestedPriority: aiOut.suggestedPriority,
    priorityScore: aiOut.priorityScore,
    confidence: aiOut.confidence,
    confidenceLabel: aiOut.confidenceLabel,
    confidenceNote: AI_CONFIDENCE_CONTRACT_NOTE,
    explanation: aiOut.explanation,
    supportingEvidence: aiOut.supportingEvidence,
    requiresHumanReview: aiOut.requiresHumanReview,
    promptInjectionDetected: aiOut.promptInjectionDetected,
    modelId: aiOut.modelId,
    generatedAt: new Date().toISOString(),
    isAdvisoryOnly: true,
  };
}

export async function runSimilarComplaintsSearch(params: {
  supabase: ServerSupabaseClient;
  authContext: AuthContext;
  provider: GeminiProviderAdapter;
  queryVectorLiteral: string;
  embeddingModel: string;
  excludeComplaintId?: string | null;
  sourceDepartmentId?: string | null;
  sourceCategory?: Department['category'] | null;
  latitude?: number | null;
  longitude?: number | null;
  sourceCreatedAtIso?: string;
  threshold: number;
  limit: number;
}): Promise<SemanticDuplicateMatch[]> {
  const { data: rows, error } = await params.supabase.rpc('search_similar_complaints', {
    p_query_embedding: params.queryVectorLiteral,
    p_embedding_model: params.embeddingModel,
    p_embedding_version: VERIFIED_EMBEDDING_VERSION,
    p_exclude_complaint_id: params.excludeComplaintId ?? null,
    p_department_id: null,
    p_latitude: params.latitude ?? null,
    p_longitude: params.longitude ?? null,
    p_similarity_threshold: params.threshold,
    p_limit: params.limit,
  });

  if (error) {
    throw new AppApiError('INTERNAL_ERROR', `Semantic search failed: ${error.message}`);
  }

  const matches = Array.isArray(rows) ? rows : [];
  return matches.map((row) => {
    const similarityScore = Number(row.similarity_score ?? 0);
    const distanceMeters =
      row.distance_meters !== null && row.distance_meters !== undefined
        ? Number(row.distance_meters)
        : null;
    const sameDepartment = Boolean(
      (params.sourceDepartmentId && row.department_id === params.sourceDepartmentId) ||
      (params.sourceCategory && row.category === params.sourceCategory),
    );
    const rel = classifySemanticRelationship({
      similarityScore,
      distanceMeters,
      sameDepartment,
      sourceCreatedAtIso: params.sourceCreatedAtIso,
      targetCreatedAtIso: row.created_at,
    });

    return {
      complaintId: row.complaint_id,
      referenceNumber: row.reference_number,
      title: row.title,
      status: row.status,
      priority: row.priority,
      departmentId: row.department_id,
      departmentCode: row.department_code,
      departmentName: row.department_name,
      category: row.category,
      ward: row.ward ?? null,
      createdAt: row.created_at,
      similarityScore: Number(similarityScore.toFixed(4)),
      distanceMeters: distanceMeters !== null ? Math.round(distanceMeters) : null,
      relationshipKind: rel.kind,
      explanation: rel.explanation,
      canOpenComplaint: true,
      detailHref: resolveComplaintDetailHref(params.authContext.role, row.complaint_id),
    };
  });
}

export function mapRecommendationRow(
  row: {
    id: string;
    complaint_id: string;
    recommendation_type: AiRecommendationRecord['recommendationType'];
    model_identifier: string;
    prompt_version: string;
    status: AiRecommendationRecord['status'];
    suggested_category: AiRecommendationRecord['suggestedCategory'];
    suggested_department_id: string | null;
    suggested_priority: AiRecommendationRecord['suggestedPriority'];
    priority_score: number | null;
    confidence: number | null;
    confidence_label: AiRecommendationRecord['confidenceLabel'];
    explanation: string;
    supporting_evidence: Json;
    keywords: string[];
    requires_human_review: boolean;
    review_status: AiRecommendationRecord['reviewStatus'];
    reviewed_by: string | null;
    reviewed_at: string | null;
    override_reason: string | null;
    error_message: string | null;
    created_at: string;
    updated_at: string;
  },
  extra?: {
    complaintReferenceNumber?: string;
    complaintTitle?: string;
    departmentId?: string;
    reviewedByName?: string | null;
  },
): AiRecommendationRecord {
  const supportingEvidence = Array.isArray(row.supporting_evidence)
    ? row.supporting_evidence.map((item) => String(item))
    : [];

  return {
    id: row.id,
    complaintId: row.complaint_id,
    complaintReferenceNumber: extra?.complaintReferenceNumber,
    complaintTitle: extra?.complaintTitle,
    departmentId: extra?.departmentId,
    recommendationType: row.recommendation_type,
    modelIdentifier: row.model_identifier,
    promptVersion: row.prompt_version,
    status: row.status,
    suggestedCategory: row.suggested_category,
    suggestedDepartmentId: row.suggested_department_id,
    suggestedPriority: row.suggested_priority,
    priorityScore: row.priority_score !== null ? Number(row.priority_score) : null,
    confidence: row.confidence !== null ? Number(row.confidence) : null,
    confidenceLabel: row.confidence_label,
    explanation: row.explanation,
    supportingEvidence,
    keywords: Array.isArray(row.keywords) ? row.keywords : [],
    requiresHumanReview: row.requires_human_review,
    reviewStatus: row.review_status,
    reviewedBy: row.reviewed_by,
    reviewedByName: extra?.reviewedByName ?? null,
    reviewedAt: row.reviewed_at,
    overrideReason: row.override_reason,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function buildAdminAiGovernanceOverview(
  supabase: ServerSupabaseClient,
): Promise<AiGovernanceOverview> {
  const provider = getServerGeminiProvider();
  const [aiStatus, rpcRes] = await Promise.all([
    provider.healthCheck(),
    supabase.rpc('get_ai_governance_overview'),
  ]);

  if (rpcRes.error || !rpcRes.data) {
    throw new AppApiError(
      rpcRes.error?.message?.toLowerCase().includes('forbidden') ? 'FORBIDDEN' : 'INTERNAL_ERROR',
      rpcRes.error?.message ?? 'Failed to load AI governance overview.',
    );
  }

  const raw = rpcRes.data as unknown as Omit<AiGovernanceOverview, 'aiStatus'>;
  return {
    generatedAt: raw.generatedAt ?? new Date().toISOString(),
    aiStatus: {
      configured: aiStatus.configured,
      model: aiStatus.model,
      embeddingModel: aiStatus.embeddingModel,
      embeddingDimensions: aiStatus.embeddingDimensions,
      embeddingCompatible: aiStatus.embeddingCompatible,
      message: aiStatus.message,
    },
    recommendations: raw.recommendations,
    embeddings: raw.embeddings,
    relationships: raw.relationships,
    recentFailures: Array.isArray(raw.recentFailures) ? raw.recentFailures : [],
  };
}

export type { ComplaintEmbeddingStatus, ComplaintRelationshipRecord };
