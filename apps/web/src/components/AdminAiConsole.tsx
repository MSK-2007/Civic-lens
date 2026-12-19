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
  LoadingState,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@civiclens/design-system';
import { createApiClient } from '@civiclens/api-client';
import type {
  AiGovernanceOverview,
  AiProcessingStatus,
  AiRecommendationRecord,
  AiRecommendationType,
  AiReviewStatus,
  PaginatedResult,
} from '@civiclens/types';

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

export function AdminAiConsole() {
  const [overview, setOverview] = useState<AiGovernanceOverview | null>(null);
  const [recs, setRecs] = useState<PaginatedResult<AiRecommendationRecord> | null>(null);
  const [typeFilter, setTypeFilter] = useState<AiRecommendationType | 'all'>('all');
  const [reviewFilter, setReviewFilter] = useState<AiReviewStatus | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<AiProcessingStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAiTelemetry = useCallback(async () => {
    const api = createApiClient({ baseUrl: window.location.origin });
    return Promise.all([
      api.getAiGovernanceOverview(),
      api.listAiRecommendations({
        recommendationType: typeFilter,
        reviewStatus: reviewFilter,
        status: statusFilter,
        page,
        pageSize: 15,
      }),
    ]);
  }, [page, reviewFilter, statusFilter, typeFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, list] = await fetchAiTelemetry();
      setOverview(ov);
      setRecs(list);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load AI governance metrics.');
    } finally {
      setLoading(false);
    }
  }, [fetchAiTelemetry]);

  useEffect(() => {
    let active = true;
    void fetchAiTelemetry()
      .then(([ov, list]) => {
        if (!active) return;
        setOverview(ov);
        setRecs(list);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load AI governance metrics.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAiTelemetry]);

  if (loading && !overview) {
    return <LoadingState label="Loading AI Intelligence & pgvector Governance..." />;
  }
  if (error && !overview) {
    return <ErrorState title="AI Governance Unavailable" message={error} />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {overview ? (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Gemini & pgvector Configuration</CardTitle>
                  <CardDescription>
                    Server-side AI model identity, 768-dimension semantic vector setup, and service
                    health.
                  </CardDescription>
                </div>
                <Badge
                  variant={
                    overview.aiStatus.configured && overview.aiStatus.embeddingCompatible
                      ? 'success'
                      : 'urgent'
                  }
                >
                  {overview.aiStatus.configured
                    ? overview.aiStatus.embeddingCompatible
                      ? 'AI Ready'
                      : 'Model Warning'
                    : 'Not Configured'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid gap-4 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5">
                  <div className="text-xs font-semibold text-[#73788C]">Generative Model</div>
                  <div className="mt-1 font-mono text-sm font-bold text-[#20243A]">
                    {overview.aiStatus.model}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5">
                  <div className="text-xs font-semibold text-[#73788C]">Embedding Model</div>
                  <div className="mt-1 font-mono text-sm font-bold text-[#20243A]">
                    {overview.aiStatus.embeddingModel}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5">
                  <div className="text-xs font-semibold text-[#73788C]">Vector Dimensions</div>
                  <div className="mt-1 font-mono text-sm font-bold text-[#20243A]">
                    {overview.aiStatus.embeddingDimensions}D
                  </div>
                </div>
                <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-3.5">
                  <div className="text-xs font-semibold text-[#73788C]">Compatible</div>
                  <div className="mt-1 font-mono text-sm font-bold text-[#20243A]">
                    {overview.aiStatus.embeddingCompatible ? 'Yes' : 'No (Retired)'}
                  </div>
                </div>
              </div>
              <div className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC]/60 p-3 text-[#20243A]">
                {overview.aiStatus.message}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#E8EAF2] bg-white p-5 shadow-xs">
              <div className="text-xs font-semibold text-[#73788C]">AI Recommendations</div>
              <div className="cl-stat mt-1.5 text-[#20243A]">{overview.recommendations.total}</div>
              <div className="mt-1 text-xs font-medium text-[#73788C]">
                Pending Review: {overview.recommendations.pendingReview}
              </div>
            </div>
            <div className="rounded-2xl border border-[#E8EAF2] bg-[#EEE9FF]/60 p-5 shadow-xs">
              <div className="text-xs font-semibold text-[#6C4CF1]">Human Oversight</div>
              <div className="cl-stat mt-1.5 text-[#6C4CF1]">
                {overview.recommendations.accepted}
              </div>
              <div className="mt-1 text-xs font-medium text-[#73788C]">
                Accepted • {overview.recommendations.overridden} Overridden •{' '}
                {overview.recommendations.rejected} Rejected
              </div>
            </div>
            <div className="rounded-2xl border border-[#E8EAF2] bg-[#EAF2FF]/60 p-5 shadow-xs">
              <div className="text-xs font-semibold text-[#235DC2]">Semantic Vectors</div>
              <div className="cl-stat mt-1.5 text-[#235DC2]">
                {overview.embeddings.totalEmbeddings}
              </div>
              <div className="mt-1 text-xs font-medium text-[#73788C]">
                Ready: {overview.embeddings.ready} • Failed: {overview.embeddings.failed}
              </div>
            </div>
            <div className="rounded-2xl border border-[#F5C2C4] bg-[#FEECEC] p-5 shadow-xs">
              <div className="text-xs font-semibold text-[#B4232A]">Duplicate & Failure Alerts</div>
              <div className="cl-stat mt-1.5 text-[#B4232A]">
                {overview.relationships.potentialDuplicates}
              </div>
              <div className="mt-1 text-xs font-medium text-[#B4232A]/80">
                Duplicate Candidates •{' '}
                {overview.recommendations.failed + overview.embeddings.failed} AI Failures
              </div>
            </div>
          </div>
        </>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>AI Recommendation & Review Audit Log</CardTitle>
          <CardDescription>
            Inspect generated AI recommendations, model identifiers, human accept/override
            decisions, and failure states.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <Select
              label="Recommendation Type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as AiRecommendationType | 'all');
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All Types' },
                { value: 'classification', label: 'Classification' },
                { value: 'priority', label: 'Priority' },
                { value: 'duplicate_review', label: 'Duplicate Review' },
              ]}
            />
            <Select
              label="Human Review Status"
              value={reviewFilter}
              onChange={(e) => {
                setReviewFilter(e.target.value as AiReviewStatus | 'all');
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All Review States' },
                { value: 'pending', label: 'Pending Review' },
                { value: 'accepted', label: 'Accepted' },
                { value: 'overridden', label: 'Overridden' },
                { value: 'rejected', label: 'Rejected' },
              ]}
            />
            <Select
              label="Processing Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as AiProcessingStatus | 'all');
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All Processing' },
                { value: 'ready', label: 'Ready' },
                { value: 'failed', label: 'Failed' },
                { value: 'pending', label: 'Pending' },
              ]}
            />
            <div className="flex items-end">
              <Button type="button" variant="outline" onClick={() => void loadData()}>
                Refresh AI Telemetry
              </Button>
            </div>
          </div>

          {!recs || recs.items.length === 0 ? (
            <EmptyState
              title="No Matching AI Records"
              description="AI recommendations will appear here as complaints are classified, prioritized, or reviewed."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Complaint</TableHead>
                  <TableHead>Type & Model</TableHead>
                  <TableHead>Suggestion</TableHead>
                  <TableHead>Review State</TableHead>
                  <TableHead>Generated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recs.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Link
                        href={`/admin/complaints/${item.complaintId}`}
                        className="font-mono text-xs font-semibold text-[#6C4CF1] hover:underline"
                      >
                        {item.complaintReferenceNumber ?? item.complaintId.slice(0, 8)}
                      </Link>
                      {item.complaintTitle ? (
                        <div className="mt-0.5 text-xs text-[#73788C]">{item.complaintTitle}</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge variant="info">{item.recommendationType}</Badge>
                      <div className="mt-1 font-mono text-[11px]">{item.modelIdentifier}</div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <div className="font-bold">
                        {item.suggestedPriority ?? item.suggestedCategory ?? '—'}
                        {item.confidenceLabel ? ` (${item.confidenceLabel})` : ''}
                      </div>
                      <div className="mt-0.5 line-clamp-2 max-w-sm text-[#73788C]">
                        {item.errorMessage || item.explanation}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <Badge
                        variant={
                          item.status === 'failed'
                            ? 'urgent'
                            : item.reviewStatus === 'accepted'
                              ? 'success'
                              : item.reviewStatus === 'pending'
                                ? 'neutral'
                                : 'warning'
                        }
                      >
                        {item.status === 'failed' ? 'FAILED' : item.reviewStatus.toUpperCase()}
                      </Badge>
                      {item.overrideReason ? (
                        <div className="mt-1 text-[11px]">{item.overrideReason}</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-[11px]">
                      {formatDateTime(item.createdAt)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {overview && overview.recentFailures.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Recent AI Processing Failures</CardTitle>
            <CardDescription>
              Isolated Gemini timeouts, incompatible model alerts, or regeneration failures.
              Complaints remain safely stored.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {overview.recentFailures.map((f, idx) => (
              <div
                key={`${f.complaintId}-${f.source}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5C2C4] bg-[#FEECEC] p-3.5"
              >
                <div>
                  <span className="font-mono font-bold text-[#20243A]">{f.referenceNumber}</span> •{' '}
                  <Badge variant="urgent">{f.source.toUpperCase()}</Badge> •{' '}
                  <span className="font-mono text-[#73788C]">{f.modelIdentifier}</span>
                  <div className="mt-1 font-medium text-[#7A272B]">{f.errorMessage}</div>
                </div>
                <Link
                  href={`/admin/complaints/${f.complaintId}`}
                  className="text-xs font-semibold text-[#6C4CF1] hover:underline"
                >
                  Open & Retry →
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
