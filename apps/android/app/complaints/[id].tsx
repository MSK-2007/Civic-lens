import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ComplaintDetail, ComplaintStatus } from '@civiclens/types';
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

export default function ComplaintDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [detail, setDetail] = useState<ComplaintDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [selectedStatus, setSelectedStatus] = useState<ComplaintStatus | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string | null>(null);
  const [assignNotes, setAssignNotes] = useState('');
  const [assigning, setAssigning] = useState(false);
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
        <ActivityIndicator size="large" color="#1D4ED8" />
      ) : !detail ? (
        <ErrorBanner message="Complaint record unavailable." />
      ) : (
        <>
          <InfoCard title={detail.complaint.title} description={detail.complaint.description}>
            <Text style={styles.metaLine}>
              Status: {detail.complaint.status} • Priority: {detail.complaint.priority}
            </Text>
            <Text style={styles.metaLine}>
              Location: {detail.complaint.location.address ?? 'Coordinates'} (
              {detail.complaint.location.latitude.toFixed(5)},{' '}
              {detail.complaint.location.longitude.toFixed(5)})
            </Text>
            <Text style={styles.metaLine}>
              Assignee: {detail.activeAssignment?.assigneeName ?? 'Unassigned'}
            </Text>
          </InfoCard>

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

          {detail.canAssign && detail.assignableOfficers.length > 0 ? (
            <InfoCard title="Assign Officer">
              <View style={styles.chipWrap}>
                {detail.assignableOfficers.map((off) => {
                  const active = selectedAssigneeId === off.userId;
                  return (
                    <Pressable
                      key={off.userId}
                      onPress={() => setSelectedAssigneeId(off.userId)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {off.fullName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                style={styles.input}
                value={assignNotes}
                onChangeText={setAssignNotes}
                placeholder="Assignment instructions (optional)"
              />
              <Pressable
                onPress={() => void handleAssign()}
                disabled={assigning || !selectedAssigneeId}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>
                  {assigning ? 'Assigning...' : 'Assign Officer'}
                </Text>
              </Pressable>
            </InfoCard>
          ) : null}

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
            {detail.statusHistory.map((h) => (
              <View key={h.id} style={styles.timelineItem}>
                <Text style={styles.timelineTitle}>
                  {h.fromStatus ? `${h.fromStatus} → ${h.toStatus}` : h.toStatus}
                </Text>
                <Text style={styles.metaLine}>
                  {h.changedByName} ({h.changedByRole}){h.reason ? ` — ${h.reason}` : ''}
                </Text>
                <Text style={styles.metaLine}>{new Date(h.createdAt).toLocaleString()}</Text>
              </View>
            ))}
          </InfoCard>
        </>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  backBtn: { alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { fontSize: 14, color: '#1D4ED8', fontWeight: '600' },
  metaLine: { fontSize: 12, color: '#475569' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#F8FAFC',
  },
  chipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  chipText: { fontSize: 12, color: '#0F172A' },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
  },
  primaryButton: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  secondaryButton: {
    borderWidth: 1,
    borderColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryButtonText: { color: '#1D4ED8', fontWeight: '600', fontSize: 13 },
  attItem: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 10,
    gap: 2,
  },
  attLink: { color: '#1D4ED8', fontWeight: '600', fontSize: 13 },
  timelineItem: {
    borderLeftWidth: 2,
    borderLeftColor: '#1D4ED8',
    paddingLeft: 10,
    paddingVertical: 4,
    gap: 2,
  },
  timelineTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
});
