import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { computeSlaState, formatSlaCountdown } from '@civiclens/business-logic';
import {
  COMPLAINT_PRIORITIES,
  type AiRecommendationRecord,
  type ComplaintDetail,
  type ComplaintEmbeddingStatus,
  type ComplaintPriority,
  type ComplaintStatus,
  type SemanticDuplicateMatch,
} from '@civiclens/types';
import { useAuth } from '../../src/context/AuthContext';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { getAndroidApiClient } from '../../src/lib/api';
import {
  normalizeAttachmentMimeType,
  uploadAndroidComplaintAttachment,
} from '../../src/lib/attachments';
import { swissGeometry, swissPalette, swissStyles } from '../../src/theme/swiss';

export default function ComplaintDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { role } = useAuth();
  const [detail, setDetail] = useState<ComplaintDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [aiRecommendations, setAiRecommendations] = useState<AiRecommendationRecord[]>([]);
  const [embeddingStatus, setEmbeddingStatus] = useState<ComplaintEmbeddingStatus | null>(null);
  const [aiRelated, setAiRelated] = useState<SemanticDuplicateMatch[]>([]);
  const [aiStatusMsg, setAiStatusMsg] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiReviewReason, setAiReviewReason] = useState('');
  const [aiOverridePriority, setAiOverridePriority] = useState<ComplaintPriority>('Medium');

  const [selectedStatus, setSelectedStatus] = useState<ComplaintStatus | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string | null>(null);
  const [assignNotes, setAssignNotes] = useState('');
  const [assigning, setAssigning] = useState(false);

  const [escalatePriority, setEscalatePriority] = useState<ComplaintPriority | ''>('');
  const [escalateReason, setEscalateReason] = useState('');
  const [escalating, setEscalating] = useState(false);

  const [uploading, setUploading] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      const api = getAndroidApiClient();
      const data = await api.getComplaintDetail(id);
      setDetail(data);
      setSelectedStatus(data.allowedNextStatuses[0] ?? null);
      setSelectedAssigneeId(
        data.activeAssignment?.assigneeId ?? data.assignableOfficers[0]?.userId ?? null,
      );
      setAiOverridePriority(data.complaint.priority);
      const aiInsights = await api.getComplaintAiInsights(id).catch(() => null);
      if (aiInsights) {
        setAiRecommendations(aiInsights.recommendations);
        setEmbeddingStatus(aiInsights.embeddingStatus);
        if (!aiInsights.aiStatus.configured || !aiInsights.aiStatus.embeddingCompatible) {
          setAiStatusMsg(aiInsights.aiStatus.message);
        } else {
          setAiStatusMsg(null);
        }
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaint detail.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleStatusUpdate = async () => {
    if (!id || !selectedStatus) return;
    setError(null);
    setSuccessMsg(null);
    setUpdatingStatus(true);
    try {
      const api = getAndroidApiClient();
      await api.updateComplaintStatus(id, {
        toStatus: selectedStatus,
        reason: statusReason.trim() || undefined,
      });
      setStatusReason('');
      setSuccessMsg(`Status updated to ${selectedStatus}.`);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAssign = async () => {
    if (!id || !selectedAssigneeId) return;
    setError(null);
    setSuccessMsg(null);
    setAssigning(true);
    try {
      const api = getAndroidApiClient();
      const { assignment } = await api.assignComplaint(id, {
        assigneeId: selectedAssigneeId,
        notes: assignNotes.trim() || undefined,
      });
      setAssignNotes('');
      setSuccessMsg(`Assigned to ${assignment.assigneeName}.`);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign officer.');
    } finally {
      setAssigning(false);
    }
  };

  const handleEscalate = async () => {
    if (!id) return;
    setError(null);
    setSuccessMsg(null);
    setEscalating(true);
    try {
      const api = getAndroidApiClient();
      const { complaint: updated } = await api.escalateComplaint(id, {
        priority: escalatePriority || undefined,
        reason: escalateReason.trim(),
      });
      setEscalateReason('');
      setEscalatePriority('');
      setSuccessMsg(
        `Escalated to Level ${updated.escalationLevel ?? 1} (Priority: ${updated.priority}).`,
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to escalate complaint.');
    } finally {
      setEscalating(false);
    }
  };

  const canManageAi = role === 'department_officer' || role === 'administrator';

  const handleAssessAiPriority = async () => {
    if (!id) return;
    setError(null);
    setSuccessMsg(null);
    setAiBusy(true);
    try {
      const api = getAndroidApiClient();
      const { recommendation } = await api.recommendPriorityWithAi({
        complaintId: id,
        persist: true,
      });
      setSuccessMsg(
        `AI priority advisory "${recommendation.suggestedPriority}" recorded for human review.`,
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI priority assessment failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleFindAiRelated = async () => {
    if (!id) return;
    setError(null);
    setSuccessMsg(null);
    setAiBusy(true);
    try {
      const api = getAndroidApiClient();
      const { related } = await api.findRelatedComplaints({
        complaintId: id,
        threshold: 0.62,
        limit: 8,
      });
      setAiRelated(related);
      setSuccessMsg(`Found ${related.length} authorized semantic match(es).`);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleReviewAiRec = async (
    recId: string,
    decision: 'accepted' | 'rejected' | 'overridden',
  ) => {
    if (decision !== 'accepted' && aiReviewReason.trim().length < 5) {
      setError('A reason of at least 5 characters is required to reject or override AI.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setAiBusy(true);
    try {
      const api = getAndroidApiClient();
      await api.reviewAiRecommendation(recId, {
        decision,
        overrideReason: aiReviewReason.trim() || undefined,
        applyPriority: false,
        overridePriority: decision === 'overridden' ? aiOverridePriority : undefined,
      });
      setAiReviewReason('');
      setSuccessMsg(`AI recommendation marked ${decision.toUpperCase()}.`);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to review AI recommendation.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleRegenerateAiRec = async (recId: string) => {
    setError(null);
    setSuccessMsg(null);
    setAiBusy(true);
    try {
      const api = getAndroidApiClient();
      await api.regenerateAiRecommendation(recId, { refreshEmbedding: true });
      setSuccessMsg('AI recommendation and vector embedding regenerated.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to regenerate AI recommendation.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddPhoto = async () => {
    if (!id) return;
    setError(null);
    setSuccessMsg(null);
    setUploading(true);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError('Media library permission denied.');
        return;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        const filename = asset.fileName || `evidence_${Date.now()}.jpg`;
        await uploadAndroidComplaintAttachment(id, {
          uri: asset.uri,
          filename,
          mimeType: normalizeAttachmentMimeType(asset.mimeType, filename),
          sizeBytes: asset.fileSize ?? 0,
        });
        setSuccessMsg('Evidence photo uploaded.');
        await loadDetail();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Attachment upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScreenShell
      title={detail ? detail.complaint.referenceNumber : 'Complaint Detail'}
      subtitle={detail ? `${detail.department.name} • ${detail.complaint.status}` : 'Loading...'}
    >
      <Pressable onPress={() => router.back()} style={styles.backBtn}>
        <Text style={styles.backText}>← Back</Text>
      </Pressable>

      {error ? <ErrorBanner message={error} /> : null}
      {successMsg ? <SuccessBanner message={successMsg} /> : null}

      {loading ? (
        <ActivityIndicator size="large" color={swissPalette.red} />
      ) : !detail ? (
        <ErrorBanner message="Complaint record unavailable." />
      ) : (
        <>
          {(() => {
            const slaEval = computeSlaState({
              status: detail.complaint.status,
              createdAt: detail.complaint.createdAt,
              slaDueAt: detail.complaint.slaDueAt,
              resolvedAt: detail.complaint.resolvedAt,
              updatedAt: detail.complaint.updatedAt,
              slaTargetHours: detail.department.slaTargetHours,
            });
            const escLevel = detail.complaint.escalationLevel ?? 0;

            return (
              <InfoCard title={detail.complaint.title} description={detail.complaint.description}>
                <Text style={styles.metaLine}>
                  Status: {detail.complaint.status} • Priority: {detail.complaint.priority}
                </Text>
                <Text
                  style={[
                    styles.slaStamp,
                    (slaEval.state === 'breached' || slaEval.state === 'at_risk') &&
                      styles.slaStampUrgent,
                  ]}
                >
                  SLA: {formatSlaCountdown(slaEval)}
                </Text>
                {escLevel > 0 ? (
                  <Text style={styles.escalationStamp}>
                    ESCALATED L{escLevel}/5
                    {detail.complaint.escalationReason
                      ? ` — ${detail.complaint.escalationReason}`
                      : ''}
                  </Text>
                ) : null}
                <Text style={styles.metaLine}>
                  Location: {detail.complaint.location.address ?? 'Coordinates'} (
                  {detail.complaint.location.latitude.toFixed(5)},{' '}
                  {detail.complaint.location.longitude.toFixed(5)})
                </Text>
                <Text style={styles.metaLine}>
                  Assignee: {detail.activeAssignment?.assigneeName ?? 'Unassigned'}
                </Text>
              </InfoCard>
            );
          })()}

          {detail.allowedNextStatuses.length > 0 ? (
            <InfoCard title="Update Status">
              <View style={styles.chipWrap}>
                {detail.allowedNextStatuses.map((st) => {
                  const active = selectedStatus === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setSelectedStatus(st)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{st}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                style={styles.input}
                value={statusReason}
                onChangeText={setStatusReason}
                placeholder="Reason / update notes (min 5 chars to reopen)"
              />
              <Pressable
                onPress={() => void handleStatusUpdate()}
                disabled={updatingStatus || !selectedStatus}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>
                  {updatingStatus ? 'Updating...' : 'Apply Status Change'}
                </Text>
              </Pressable>
            </InfoCard>
          ) : null}

          {detail.canAssign && detail.assignableOfficers.length > 0
            ? (() => {
                const isReassignment = Boolean(
                  detail.activeAssignment &&
                  selectedAssigneeId &&
                  detail.activeAssignment.assigneeId !== selectedAssigneeId,
                );
                const reassignmentTooShort = isReassignment && assignNotes.trim().length < 5;
                return (
                  <InfoCard title="Assign Officer">
                    <View style={styles.chipWrap}>
                      {detail.assignableOfficers.map((off) => {
                        const active = selectedAssigneeId === off.userId;
                        const loadLabel =
                          typeof off.activeCount === 'number'
                            ? ` (${off.activeCount}A/${off.overdueCount ?? 0}O)`
                            : '';
                        return (
                          <Pressable
                            key={off.userId}
                            onPress={() => setSelectedAssigneeId(off.userId)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {off.fullName}
                              {loadLabel}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextInput
                      style={styles.input}
                      value={assignNotes}
                      onChangeText={setAssignNotes}
                      placeholder={
                        isReassignment
                          ? 'Reassignment reason (required, min 5 chars)'
                          : 'Assignment instructions (optional)'
                      }
                    />
                    {reassignmentTooShort ? (
                      <Text style={styles.validationHint}>
                        Minimum 5 characters required to transfer an active assignment.
                      </Text>
                    ) : null}
                    <Pressable
                      onPress={() => void handleAssign()}
                      disabled={assigning || !selectedAssigneeId || reassignmentTooShort}
                      style={[
                        styles.primaryButton,
                        (assigning || !selectedAssigneeId || reassignmentTooShort) &&
                          swissStyles.buttonDisabled,
                      ]}
                    >
                      <Text style={styles.primaryButtonText}>
                        {assigning
                          ? 'Assigning...'
                          : isReassignment
                            ? 'Reassign Officer'
                            : 'Assign Officer'}
                      </Text>
                    </Pressable>
                  </InfoCard>
                );
              })()
            : null}

          {detail.canEscalate
            ? (() => {
                const escLevel = detail.complaint.escalationLevel ?? 0;
                const isMaxLevelUnchanged =
                  escLevel >= 5 &&
                  (!escalatePriority || escalatePriority === detail.complaint.priority);
                const escalateDisabled =
                  escalating || escalateReason.trim().length < 10 || isMaxLevelUnchanged;
                return (
                  <InfoCard
                    title="Escalate & Override Priority"
                    description={`Level ${escLevel}/5 • Creates immutable audit + notifications`}
                  >
                    <View style={styles.chipWrap}>
                      <Pressable
                        onPress={() => setEscalatePriority('')}
                        style={[styles.chip, escalatePriority === '' && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            escalatePriority === '' && styles.chipTextActive,
                          ]}
                        >
                          Keep ({detail.complaint.priority})
                        </Text>
                      </Pressable>
                      {COMPLAINT_PRIORITIES.map((p) => {
                        const active = escalatePriority === p;
                        return (
                          <Pressable
                            key={p}
                            onPress={() => setEscalatePriority(p)}
                            style={[styles.chip, active && styles.chipActive]}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {p}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextInput
                      style={styles.input}
                      value={escalateReason}
                      onChangeText={setEscalateReason}
                      placeholder="Escalation justification (min 10 chars)"
                    />
                    {isMaxLevelUnchanged ? (
                      <Text style={styles.validationHint}>
                        Max escalation level 5/5 reached — select a different priority override.
                      </Text>
                    ) : null}
                    <Pressable
                      onPress={() => void handleEscalate()}
                      disabled={escalateDisabled}
                      style={[
                        styles.escalateButton,
                        escalateDisabled && swissStyles.buttonDisabled,
                      ]}
                    >
                      <Text style={styles.escalateButtonText}>
                        {escalating ? 'Escalating...' : 'Escalate Complaint'}
                      </Text>
                    </Pressable>
                  </InfoCard>
                );
              })()
            : null}

          <InfoCard title="AI Triage & Semantic Insights">
            <Text style={styles.metaLine}>
              Vector Status:{' '}
              {embeddingStatus
                ? `${embeddingStatus.status.toUpperCase()} (${embeddingStatus.dimensions}D)`
                : 'NOT GENERATED'}
            </Text>
            {aiStatusMsg ? <Text style={styles.validationHint}>{aiStatusMsg}</Text> : null}

            {canManageAi ? (
              <View style={styles.chipWrap}>
                <Pressable
                  onPress={() => void handleAssessAiPriority()}
                  disabled={aiBusy}
                  style={[styles.secondaryButton, aiBusy && swissStyles.buttonDisabled]}
                >
                  <Text style={styles.secondaryButtonText}>Assess Priority</Text>
                </Pressable>
                <Pressable
                  onPress={() => void handleFindAiRelated()}
                  disabled={aiBusy}
                  style={[styles.secondaryButton, aiBusy && swissStyles.buttonDisabled]}
                >
                  <Text style={styles.secondaryButtonText}>Find Related</Text>
                </Pressable>
              </View>
            ) : null}

            {aiRecommendations.length === 0 ? (
              <Text style={styles.metaLine}>No AI recommendations recorded yet.</Text>
            ) : (
              aiRecommendations.slice(0, 3).map((rec) => (
                <View key={rec.id} style={styles.aiCard}>
                  <Text style={styles.timelineTitle}>
                    AI {rec.recommendationType.toUpperCase()} • {rec.reviewStatus.toUpperCase()}
                    {rec.suggestedPriority ? ` • ${rec.suggestedPriority}` : ''}
                  </Text>
                  <Text style={styles.metaLine}>{rec.explanation}</Text>
                  <Text style={styles.metaLine}>
                    Model: {rec.modelIdentifier} • Confidence:{' '}
                    {rec.confidenceLabel ? rec.confidenceLabel.toUpperCase() : 'N/A'}
                  </Text>
                  {canManageAi ? (
                    <View style={styles.aiReviewControls}>
                      <TextInput
                        style={styles.input}
                        value={aiReviewReason}
                        onChangeText={setAiReviewReason}
                        placeholder="Override/reject reason (min 5 chars)"
                      />
                      <View style={styles.chipWrap}>
                        {COMPLAINT_PRIORITIES.map((p) => (
                          <Pressable
                            key={p}
                            onPress={() => setAiOverridePriority(p)}
                            style={[styles.chip, aiOverridePriority === p && styles.chipActive]}
                          >
                            <Text
                              style={[
                                styles.chipText,
                                aiOverridePriority === p && styles.chipTextActive,
                              ]}
                            >
                              {p}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                      <View style={styles.chipWrap}>
                        <Pressable
                          onPress={() => void handleReviewAiRec(rec.id, 'accepted')}
                          disabled={aiBusy}
                          style={styles.secondaryButton}
                        >
                          <Text style={styles.secondaryButtonText}>Accept</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleReviewAiRec(rec.id, 'overridden')}
                          disabled={aiBusy || aiReviewReason.trim().length < 5}
                          style={styles.secondaryButton}
                        >
                          <Text style={styles.secondaryButtonText}>Override</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleReviewAiRec(rec.id, 'rejected')}
                          disabled={aiBusy || aiReviewReason.trim().length < 5}
                          style={styles.secondaryButton}
                        >
                          <Text style={styles.secondaryButtonText}>Reject</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleRegenerateAiRec(rec.id)}
                          disabled={aiBusy}
                          style={styles.secondaryButton}
                        >
                          <Text style={styles.secondaryButtonText}>Regenerate</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              ))
            )}

            {aiRelated.map((rel) => (
              <Pressable
                key={rel.complaintId}
                onPress={() => router.push(`/complaints/${rel.complaintId}`)}
                style={styles.aiCard}
              >
                <Text style={styles.timelineTitle}>
                  {rel.relationshipKind.toUpperCase()} • {rel.referenceNumber} (
                  {(rel.similarityScore * 100).toFixed(1)}%)
                </Text>
                <Text style={styles.metaLine}>{rel.title}</Text>
                <Text style={styles.metaLine}>{rel.explanation}</Text>
              </Pressable>
            ))}
          </InfoCard>

          <InfoCard title={`Attachments (${detail.attachments.length}/5)`}>
            {detail.attachments.length === 0 ? (
              <Text style={styles.metaLine}>No attachments uploaded yet.</Text>
            ) : (
              detail.attachments.map((att) => (
                <Pressable
                  key={att.id}
                  onPress={() => {
                    if (att.signedDownloadUrl) {
                      void WebBrowser.openBrowserAsync(att.signedDownloadUrl);
                    }
                  }}
                  style={styles.attItem}
                >
                  <Text style={styles.attLink}>{att.originalFilename}</Text>
                  <Text style={styles.metaLine}>{att.mimeType}</Text>
                </Pressable>
              ))
            )}
            {detail.canUploadAttachment ? (
              <Pressable
                onPress={() => void handleAddPhoto()}
                disabled={uploading}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  {uploading ? 'Uploading...' : '+ Upload Evidence Photo'}
                </Text>
              </Pressable>
            ) : null}
          </InfoCard>

          <InfoCard title="Status Timeline">
            {detail.statusHistory.map((h) => {
              const isEscalation = h.metadata?.event === 'complaint_escalated';
              const isReassignment = h.metadata?.event === 'complaint_reassigned';
              return (
                <View key={h.id} style={styles.timelineItem}>
                  <Text style={styles.timelineTitle}>
                    {isEscalation
                      ? `ESCALATION L${String(h.metadata?.newEscalationLevel ?? '?')} (${h.toStatus})`
                      : isReassignment
                        ? `REASSIGNED (${h.toStatus})`
                        : h.fromStatus
                          ? `${h.fromStatus} → ${h.toStatus}`
                          : h.toStatus}
                  </Text>
                  <Text style={styles.metaLine}>
                    {h.changedByName} ({h.changedByRole}){h.reason ? ` — ${h.reason}` : ''}
                  </Text>
                  <Text style={styles.metaLine}>{new Date(h.createdAt).toLocaleString()}</Text>
                </View>
              );
            })}
          </InfoCard>
        </>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  backBtn: {
    ...swissStyles.secondaryButton,
    alignSelf: 'flex-start',
  },
  backText: swissStyles.secondaryButtonText,
  metaLine: { fontSize: 12, fontWeight: '600', color: swissPalette.black },
  validationHint: {
    fontSize: 11,
    fontWeight: '700',
    color: swissPalette.black,
    borderLeftWidth: 4,
    borderLeftColor: swissPalette.red,
    paddingLeft: 8,
  },
  slaStamp: {
    alignSelf: 'flex-start',
    backgroundColor: swissPalette.muted,
    borderWidth: 2,
    borderColor: swissPalette.black,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '900',
    color: swissPalette.black,
    textTransform: 'uppercase',
  },
  slaStampUrgent: {
    backgroundColor: swissPalette.red,
  },
  escalationStamp: {
    alignSelf: 'flex-start',
    backgroundColor: swissPalette.red,
    borderWidth: 2,
    borderColor: swissPalette.black,
    paddingHorizontal: 8,
    paddingVertical: 4,
    fontSize: 11,
    fontWeight: '900',
    color: swissPalette.black,
  },
  escalateButton: {
    minHeight: 44,
    backgroundColor: swissPalette.red,
    borderWidth: 2,
    borderColor: swissPalette.black,
    borderRadius: 0,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  escalateButtonText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: swissPalette.black,
  },
  chipWrap: swissStyles.chipWrap,
  chip: swissStyles.chip,
  chipActive: swissStyles.chipActive,
  chipText: swissStyles.chipText,
  chipTextActive: swissStyles.chipTextActive,
  input: swissStyles.input,
  primaryButton: swissStyles.primaryButton,
  primaryButtonText: swissStyles.primaryButtonText,
  secondaryButton: swissStyles.secondaryButton,
  secondaryButtonText: swissStyles.secondaryButtonText,
  attItem: {
    backgroundColor: swissPalette.muted,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    borderRadius: 0,
    padding: 12,
    gap: 2,
  },
  attLink: {
    color: swissPalette.black,
    fontWeight: '900',
    fontSize: 12,
    textDecorationLine: 'underline',
    textTransform: 'uppercase',
  },
  timelineItem: {
    borderLeftWidth: 4,
    borderLeftColor: swissPalette.red,
    backgroundColor: swissPalette.muted,
    paddingLeft: 12,
    paddingVertical: 8,
    paddingRight: 8,
    gap: 2,
  },
  timelineTitle: {
    fontSize: 12,
    fontWeight: '900',
    textTransform: 'uppercase',
    color: swissPalette.black,
  },
  aiCard: {
    borderWidth: 2,
    borderColor: swissPalette.black,
    backgroundColor: swissPalette.muted,
    padding: 10,
    gap: 6,
  },
  aiReviewControls: {
    borderTopWidth: 2,
    borderTopColor: swissPalette.black,
    paddingTop: 8,
    gap: 8,
  },
});
