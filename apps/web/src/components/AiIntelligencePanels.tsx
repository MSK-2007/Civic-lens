'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
} from '@civiclens/design-system';
import { createApiClient, CivicLensApiClientError } from '@civiclens/api-client';
import {
  COMPLAINT_PRIORITIES,
  type AiClassificationResult,
  type AiGovernanceOverview,
  type AiPriorityResult,
  type AiRecommendationRecord,
  type ComplaintEmbeddingStatus,
  type ComplaintPriority,
  type ComplaintRelationshipKind,
  type ComplaintRelationshipRecord,
  type DepartmentCategory,
  type SemanticDuplicateMatch,
} from '@civiclens/types';

function formatRelLabel(kind: ComplaintRelationshipKind): string {
  switch (kind) {
    case 'potential_duplicate':
      return 'POTENTIAL DUPLICATE';
    case 'related_incident':
      return 'RELATED INCIDENT';
    case 'similar_issue':
      return 'SIMILAR ISSUE';
    case 'uncertain':
    default:
      return 'UNCERTAIN MATCH';
  }
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function CitizenAiPrecheckPanel({
  title,
  description,
  ward,
  address,
  latitude,
  longitude,
  currentCategory,
  onApplySuggestedCategory,
}: {
  title: string;
  description: string;
  ward: string;
  address: string;
  latitude: string;
  longitude: string;
  currentCategory: DepartmentCategory;
  onApplySuggestedCategory: (category: DepartmentCategory) => void;
}) {
  const [analyzing, setAnalyzing] = useState(false);
  const [classification, setClassification] = useState<AiClassificationResult | null>(null);
  const [duplicates, setDuplicates] = useState<SemanticDuplicateMatch[]>([]);
  const [unavailableMsg, setUnavailableMsg] = useState<string | null>(null);

  const canAnalyze = title.trim().length >= 5 && description.trim().length >= 15;

  const handleAnalyze = async () => {
    if (!canAnalyze) return;
    setAnalyzing(true);
    setUnavailableMsg(null);

    try {
      const api = createApiClient({ baseUrl: window.location.origin });
      const latNum = Number(latitude);
      const lngNum = Number(longitude);
      const hasCoords =
        latitude.trim() !== '' &&
        longitude.trim() !== '' &&
        Number.isFinite(latNum) &&
        Number.isFinite(lngNum);

      const [classifyRes, dupRes] = await Promise.allSettled([
        api.classifyWithAi({
          title: title.trim(),
          description: description.trim(),
          ward: ward.trim() || null,
          address: address.trim() || null,
          hasAttachments: false,
          persist: false,
        }),
        api.checkAiDuplicates({
          title: title.trim(),
          description: description.trim(),
          category: currentCategory,
          ward: ward.trim() || null,
          latitude: hasCoords ? latNum : null,
          longitude: hasCoords ? lngNum : null,
          threshold: 0.72,
          limit: 5,
          persistCandidates: false,
        }),
      ]);

      if (classifyRes.status === 'fulfilled') {
        setClassification(classifyRes.value.classification);
      } else {
        setClassification(null);
        const err = classifyRes.reason;
        setUnavailableMsg(
          err instanceof CivicLensApiClientError
            ? err.message
            : 'AI classification is currently unavailable; you may still submit directly.',
        );
      }

      if (dupRes.status === 'fulfilled') {
        setDuplicates(dupRes.value.candidates);
      } else {
        setDuplicates([]);
      }
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#E8EAF2] bg-[#F7F8FC] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EAF2] pb-3">
        <div>
          <div className="text-sm font-bold text-[#20243A]">
            AI Triage & Semantic Pre-Check (Optional)
          </div>
          <div className="text-xs text-[#73788C]">
            AI suggestions help confirm department routing and detect prior reports you filed. You
            can submit even if AI is unavailable.
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canAnalyze || analyzing}
          isLoading={analyzing}
          onClick={() => void handleAnalyze()}
        >
          Analyze With AI
        </Button>
      </div>

      {unavailableMsg ? (
        <div
          role="status"
          className="rounded-xl border border-[#F3D7A5] bg-[#FFF3DF] p-3 text-xs font-medium text-[#A66300]"
        >
          AI Notice: {unavailableMsg} Your complaint submission remains fully active below.
        </div>
      ) : null}

      {classification ? (
        <div className="space-y-3 rounded-xl border border-[#E8EAF2] bg-white p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="purple">AI Suggestion</Badge>
              <Badge variant="neutral">{classification.suggestedDepartmentCode}</Badge>
              <Badge
                variant={classification.suggestedPriority === 'Critical' ? 'urgent' : 'neutral'}
              >
                Suggested Priority: {classification.suggestedPriority}
              </Badge>
            </div>
            <span className="font-mono text-[11px] font-semibold text-[#73788C]">
              {classification.modelId} • Confidence: {classification.confidenceLabel} (
              {Math.round(classification.confidence * 100)}%)
            </span>
          </div>

          <p className="font-medium text-[#20243A]">{classification.explanation}</p>
          <p className="text-[11px] text-[#73788C]">{classification.confidenceNote}</p>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAF2] pt-2.5">
            <span className="text-[#20243A]">
              Recommended Department: <strong>{classification.suggestedDepartmentName}</strong>
            </span>
            {classification.suggestedCategory !== currentCategory ? (
              <Button
                type="button"
                size="sm"
                onClick={() => onApplySuggestedCategory(classification.suggestedCategory)}
              >
                Apply {classification.suggestedDepartmentCode}
              </Button>
            ) : (
              <Badge variant="success">Matches Selected Department</Badge>
            )}
          </div>
        </div>
      ) : null}

      {duplicates.length > 0 ? (
        <div className="space-y-2 rounded-xl border border-[#F3D7A5] bg-[#FFF3DF]/60 p-3 text-xs">
          <div className="font-bold text-[#A66300]">
            Potential Semantic Overlap Found ({duplicates.length}) — Not Auto-Merged
          </div>
          {duplicates.map((match) => (
            <div
              key={match.complaintId}
              className="flex flex-col gap-1 rounded-xl border border-[#E8EAF2] bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 font-semibold">
                  <Badge variant="warning">{formatRelLabel(match.relationshipKind)}</Badge>
                  <span className="text-[#20243A]">{match.referenceNumber}</span>
                  <span className="text-[#73788C]">
                    {(match.similarityScore * 100).toFixed(1)}% semantic similarity
                  </span>
                  <Badge variant="neutral">{match.status}</Badge>
                </div>
                <div className="mt-1 font-medium text-[#20243A]">{match.title}</div>
                <div className="text-[11px] text-[#73788C]">{match.explanation}</div>
              </div>
              {match.detailHref ? (
                <Link
                  href={match.detailHref}
                  className="text-xs font-semibold text-[#6C4CF1] hover:underline"
                >
                  Inspect →
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function ComplaintAiTriagePanel({
  complaintId,
  portalMode,
  canManageAi,
  currentPriority,
  onPriorityUpdated,
}: {
  complaintId: string;
  portalMode: 'citizen' | 'officer' | 'admin';
  canManageAi: boolean;
  currentPriority: ComplaintPriority;
  onPriorityUpdated: () => Promise<void>;
}) {
  const [loading, setLoading] = useState(true);
  const [recommendations, setRecommendations] = useState<AiRecommendationRecord[]>([]);
  const [embeddingStatus, setEmbeddingStatus] = useState<ComplaintEmbeddingStatus | null>(null);
  const [relationships, setRelationships] = useState<ComplaintRelationshipRecord[]>([]);
  const [aiStatus, setAiStatus] = useState<AiGovernanceOverview['aiStatus'] | null>(null);
  const [relatedMatches, setRelatedMatches] = useState<SemanticDuplicateMatch[]>([]);
  const [livePriorityPreview, setLivePriorityPreview] = useState<AiPriorityResult | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelSuccess, setPanelSuccess] = useState<string | null>(null);

  const [reviewReasons, setReviewReasons] = useState<Record<string, string>>({});
  const [overridePriorities, setOverridePriorities] = useState<Record<string, ComplaintPriority>>(
    {},
  );
  const [applyPriorityFlags, setApplyPriorityFlags] = useState<Record<string, boolean>>({});

  const loadInsights = useCallback(async () => {
    try {
      const api = createApiClient({ baseUrl: window.location.origin });
      const data = await api.getComplaintAiInsights(complaintId);
      setRecommendations(data.recommendations);
      setEmbeddingStatus(data.embeddingStatus);
      setRelationships(data.relationships);
      setAiStatus(data.aiStatus);
      setPanelError(null);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to load AI insights.');
    } finally {
      setLoading(false);
    }
  }, [complaintId]);

  useEffect(() => {
    let active = true;
    const api = createApiClient({ baseUrl: window.location.origin });
    void api
      .getComplaintAiInsights(complaintId)
      .then((data) => {
        if (!active) return;
        setRecommendations(data.recommendations);
        setEmbeddingStatus(data.embeddingStatus);
        setRelationships(data.relationships);
        setAiStatus(data.aiStatus);
        setPanelError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setPanelError(err instanceof Error ? err.message : 'Unable to load AI insights.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [complaintId]);

  const handleRunPriorityAssessment = async () => {
    setBusyAction('priority');
    setPanelError(null);
    setPanelSuccess(null);
    try {
      const api = createApiClient({ baseUrl: window.location.origin });
      const { recommendation } = await api.recommendPriorityWithAi({
        complaintId,
        persist: true,
      });
      setLivePriorityPreview(recommendation);
      setPanelSuccess(
        `AI suggested "${recommendation.suggestedPriority}" priority for human review (current "${currentPriority}" unchanged).`,
      );
      await loadInsights();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'AI priority assessment failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFindRelated = async () => {
    setBusyAction('related');
    setPanelError(null);
    setPanelSuccess(null);
    try {
      const api = createApiClient({ baseUrl: window.location.origin });
      const { related } = await api.findRelatedComplaints({
        complaintId,
        threshold: 0.62,
        limit: 8,
      });
      setRelatedMatches(related);
      setPanelSuccess(
        `Semantic search evaluated against authorized complaints (${related.length} found).`,
      );
      await loadInsights();
    } catch (err) {
      setPanelError(
        err instanceof Error ? err.message : 'Semantic duplicate/related search failed.',
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleReview = async (recId: string, decision: 'accepted' | 'rejected' | 'overridden') => {
    setBusyAction(`review:${recId}`);
    setPanelError(null);
    setPanelSuccess(null);
    try {
      const api = createApiClient({ baseUrl: window.location.origin });
      const overrideReason = reviewReasons[recId]?.trim() || undefined;
      const applyPriority = Boolean(applyPriorityFlags[recId]);
      const overridePriority = overridePriorities[recId] ?? currentPriority;

      await api.reviewAiRecommendation(recId, {
        decision,
        overrideReason,
        applyPriority: decision === 'rejected' ? false : applyPriority,
        overridePriority: decision === 'overridden' ? overridePriority : undefined,
      });

      setPanelSuccess(`AI recommendation marked ${decision.toUpperCase()} cleanly.`);
      await loadInsights();
      if (applyPriority && decision !== 'rejected') {
        await onPriorityUpdated();
      }
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to submit human review decision.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRegenerate = async (recId: string) => {
    setBusyAction(`regen:${recId}`);
    setPanelError(null);
    setPanelSuccess(null);
    try {
      const api = createApiClient({ baseUrl: window.location.origin });
      await api.regenerateAiRecommendation(recId, { refreshEmbedding: true });
      setPanelSuccess('Regenerated fresh AI recommendation and semantic embedding.');
      await loadInsights();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'AI regeneration failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRecordRelationship = async (
    match: SemanticDuplicateMatch,
    decision: 'accepted' | 'rejected',
  ) => {
    setBusyAction(`rel:${match.complaintId}`);
    setPanelError(null);
    setPanelSuccess(null);
    try {
      const api = createApiClient({ baseUrl: window.location.origin });
      await api.upsertComplaintRelationship({
        sourceComplaintId: complaintId,
        targetComplaintId: match.complaintId,
        relationshipKind: match.relationshipKind,
        reviewStatus: decision,
        reviewNotes: `${decision === 'accepted' ? 'Confirmed' : 'Dismissed'} via ${portalMode} AI review (no auto-merge).`,
      });
      setPanelSuccess(`Recorded ${decision} relationship link with ${match.referenceNumber}.`);
      await loadInsights();
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Failed to save complaint link.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>AI Triage & Semantic Intelligence</CardTitle>
            <CardDescription>
              Human-in-the-loop Gemini classification, priority advisory, and pgvector semantic
              search. AI suggestions never auto-close, auto-merge, or silently override records.
            </CardDescription>
          </div>
          {embeddingStatus ? (
            <Badge
              variant={
                embeddingStatus.status === 'ready'
                  ? 'success'
                  : embeddingStatus.status === 'failed'
                    ? 'urgent'
                    : 'warning'
              }
            >
              VECTOR {embeddingStatus.dimensions}D // {embeddingStatus.status.toUpperCase()}
            </Badge>
          ) : (
            <Badge variant="neutral">NO EMBEDDING YET</Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {aiStatus && (!aiStatus.configured || !aiStatus.embeddingCompatible) ? (
          <div className="rounded-xl border border-[#F3D7A5] bg-[#FFF3DF] p-3 text-xs font-semibold text-[#A66300]">
            AI Configuration Notice: {aiStatus.message}
          </div>
        ) : null}

        {panelError ? <ErrorState title="AI Action Notice" message={panelError} /> : null}
        {panelSuccess ? (
          <div
            role="status"
            className="rounded-xl border border-[#BFEBD9] bg-[#E6F8F1] p-3 text-xs font-semibold text-[#147A59]"
          >
            {panelSuccess}
          </div>
        ) : null}

        {canManageAi ? (
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E8EAF2] pb-3">
            <Button
              type="button"
              size="sm"
              isLoading={busyAction === 'priority'}
              disabled={busyAction !== null}
              onClick={() => void handleRunPriorityAssessment()}
            >
              Assess Priority With AI
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              isLoading={busyAction === 'related'}
              disabled={busyAction !== null}
              onClick={() => void handleFindRelated()}
            >
              Search Semantic Duplicates & Related
            </Button>
          </div>
        ) : null}

        {livePriorityPreview ? (
          <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5 text-xs">
            <div className="font-bold text-[#20243A]">
              Latest Priority Preview: {livePriorityPreview.suggestedPriority} (Score{' '}
              {livePriorityPreview.priorityScore}/100 • {livePriorityPreview.confidenceLabel})
            </div>
            <p className="mt-1 text-[#73788C]">{livePriorityPreview.explanation}</p>
            {livePriorityPreview.supportingEvidence.length > 0 ? (
              <div className="mt-2 font-mono text-[11px] text-[#73788C]">
                Evidence cited: {livePriorityPreview.supportingEvidence.join(' | ')}
              </div>
            ) : null}
          </div>
        ) : null}

        {loading ? (
          <LoadingState label="Loading AI recommendations & embedding state..." />
        ) : recommendations.length === 0 ? (
          <EmptyState
            title="No AI Recommendations Recorded"
            description="Advisory recommendations generated during triage appear here with confidence, explanation, and human review controls."
          />
        ) : (
          <div className="space-y-3">
            {recommendations.map((rec) => {
              const reasonVal = reviewReasons[rec.id] ?? '';
              const overridePrio =
                overridePriorities[rec.id] ?? rec.suggestedPriority ?? currentPriority;
              const applyFlag = Boolean(applyPriorityFlags[rec.id]);
              return (
                <div
                  key={rec.id}
                  className="space-y-3 rounded-xl border border-[#E8EAF2] bg-white p-4 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EAF2] pb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="info">
                        AI {rec.recommendationType.toUpperCase()} SUGGESTION
                      </Badge>
                      {rec.suggestedCategory ? (
                        <Badge variant="neutral">{rec.suggestedCategory}</Badge>
                      ) : null}
                      {rec.suggestedPriority ? (
                        <Badge
                          variant={rec.suggestedPriority === 'Critical' ? 'urgent' : 'warning'}
                        >
                          Priority: {rec.suggestedPriority}
                          {rec.priorityScore !== null ? ` (${rec.priorityScore}/100)` : ''}
                        </Badge>
                      ) : null}
                      <Badge
                        variant={
                          rec.reviewStatus === 'accepted'
                            ? 'success'
                            : rec.reviewStatus === 'pending'
                              ? 'neutral'
                              : 'warning'
                        }
                      >
                        REVIEW: {rec.reviewStatus.toUpperCase()}
                      </Badge>
                    </div>
                    <span className="font-mono text-[11px] font-medium text-[#73788C]">
                      {rec.modelIdentifier} • {formatDateTime(rec.createdAt)}
                    </span>
                  </div>

                  {rec.status === 'failed' ? (
                    <div className="rounded-xl border border-[#F5C2C4] bg-[#FEECEC] p-2.5 font-semibold text-[#B4232A]">
                      Processing Failed: {rec.errorMessage || rec.explanation}
                    </div>
                  ) : (
                    <>
                      <p className="leading-relaxed text-[#20243A]">{rec.explanation}</p>
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#73788C]">
                        <span>
                          Confidence:{' '}
                          {rec.confidenceLabel ? rec.confidenceLabel.toUpperCase() : 'UNRATED'}
                          {rec.confidence !== null
                            ? ` (${Math.round(rec.confidence * 100)}%, uncalibrated triage signal)`
                            : ''}
                        </span>
                        {rec.supportingEvidence.length > 0 ? (
                          <span>Evidence: {rec.supportingEvidence.join('; ')}</span>
                        ) : null}
                      </div>
                    </>
                  )}

                  {rec.overrideReason ? (
                    <div className="rounded-lg border-l-4 border-[#6C4CF1] bg-[#EEE9FF]/50 px-3 py-2 font-medium text-[#20243A]">
                      Reviewer Decision Note ({formatDateTime(rec.reviewedAt)}):{' '}
                      {rec.overrideReason}
                    </div>
                  ) : null}

                  {canManageAi ? (
                    <div className="space-y-3 rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Input
                          label="Human Review / Override Reason (min 5 chars to reject/override)"
                          value={reasonVal}
                          onChange={(e) =>
                            setReviewReasons((prev) => ({ ...prev, [rec.id]: e.target.value }))
                          }
                          placeholder="Reason for accepting, rejecting, or overriding AI..."
                        />
                        <Select
                          label="Override Priority Selection"
                          value={overridePrio}
                          onChange={(e) =>
                            setOverridePriorities((prev) => ({
                              ...prev,
                              [rec.id]: e.target.value as ComplaintPriority,
                            }))
                          }
                          options={COMPLAINT_PRIORITIES.map((p) => ({ value: p, label: p }))}
                        />
                      </div>

                      {rec.suggestedPriority ? (
                        <label className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase">
                          <input
                            type="checkbox"
                            checked={applyFlag}
                            onChange={(e) =>
                              setApplyPriorityFlags((prev) => ({
                                ...prev,
                                [rec.id]: e.target.checked,
                              }))
                            }
                            className="h-4 w-4 rounded border border-[#D4D7E5] accent-[#6C4CF1]"
                          />
                          Explicitly apply chosen priority to complaint (creates audited timeline +
                          admin log)
                        </label>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          isLoading={busyAction === `review:${rec.id}`}
                          disabled={busyAction !== null}
                          onClick={() => void handleReview(rec.id, 'accepted')}
                        >
                          Accept Suggestion
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyAction !== null || reasonVal.trim().length < 5}
                          onClick={() => void handleReview(rec.id, 'overridden')}
                        >
                          Override With Selection
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          disabled={busyAction !== null || reasonVal.trim().length < 5}
                          onClick={() => void handleReview(rec.id, 'rejected')}
                        >
                          Reject
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          isLoading={busyAction === `regen:${rec.id}`}
                          disabled={busyAction !== null}
                          onClick={() => void handleRegenerate(rec.id)}
                        >
                          Regenerate AI
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {relatedMatches.length > 0 ? (
          <div className="space-y-2 rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5 text-xs">
            <div className="font-bold text-[#20243A]">
              Authorized Semantic Similarity Matches ({relatedMatches.length})
            </div>
            {relatedMatches.map((m) => (
              <div
                key={m.complaintId}
                className="flex flex-col gap-2 rounded-xl border border-[#E8EAF2] bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-semibold">
                    <Badge
                      variant={m.relationshipKind === 'potential_duplicate' ? 'urgent' : 'info'}
                    >
                      {formatRelLabel(m.relationshipKind)}
                    </Badge>
                    <span>{m.referenceNumber}</span>
                    <span className="text-[#73788C]">
                      {(m.similarityScore * 100).toFixed(1)}% cosine similarity
                    </span>
                    {m.distanceMeters !== null ? (
                      <span className="text-[#73788C]">• {m.distanceMeters}m away</span>
                    ) : null}
                    <Badge variant="neutral">{m.departmentCode}</Badge>
                    <Badge variant="neutral">{m.status}</Badge>
                  </div>
                  <div className="mt-1 font-bold text-[#20243A]">{m.title}</div>
                  <div className="text-[11px] text-[#73788C]">{m.explanation}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {m.detailHref ? (
                    <Link
                      href={m.detailHref}
                      className="inline-flex min-h-9 items-center rounded-lg border border-[#E8EAF2] px-3 text-xs font-semibold text-[#20243A] transition-colors hover:bg-[#EEE9FF] hover:text-[#6C4CF1]"
                    >
                      Open →
                    </Link>
                  ) : null}
                  {canManageAi ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyAction !== null}
                        onClick={() => void handleRecordRelationship(m, 'accepted')}
                      >
                        Confirm Link
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyAction !== null}
                        onClick={() => void handleRecordRelationship(m, 'rejected')}
                      >
                        Dismiss
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : null}

        {canManageAi && relationships.length > 0 ? (
          <div className="space-y-2 border-t border-[#E8EAF2] pt-3 text-xs">
            <div className="font-bold text-[#20243A]">
              Recorded Complaint Relationships ({relationships.length})
            </div>
            {relationships.map((rel) => {
              const targetId =
                rel.sourceComplaintId === complaintId
                  ? rel.targetComplaintId
                  : rel.sourceComplaintId;
              const href =
                portalMode === 'admin'
                  ? `/admin/complaints/${targetId}`
                  : `/dashboard/complaints/${targetId}`;
              return (
                <div
                  key={rel.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3"
                >
                  <div>
                    <Badge variant="info">{formatRelLabel(rel.relationshipKind)}</Badge>{' '}
                    <Badge variant="neutral">{rel.reviewStatus}</Badge>{' '}
                    <span className="ml-1 font-medium text-[#20243A]">{rel.explanation}</span>
                  </div>
                  <Link
                    href={href}
                    className="text-xs font-semibold text-[#6C4CF1] hover:underline"
                  >
                    View Linked Complaint →
                  </Link>
                </div>
              );
            })}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
