import { useState } from 'react';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { DEPARTMENT_SEED_DATA, getDepartmentByCategory } from '@civiclens/business-logic';
import { createComplaintInputSchema, MAX_ATTACHMENTS_PER_COMPLAINT } from '@civiclens/validation';
import type {
  AiClassificationResult,
  DepartmentCategory,
  SemanticDuplicateMatch,
} from '@civiclens/types';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { getAndroidApiClient } from '../../src/lib/api';
import { swissGeometry, swissPalette, swissStyles } from '../../src/theme/swiss';
import {
  normalizeAttachmentMimeType,
  uploadAndroidComplaintAttachment,
  type PendingAndroidAttachment,
} from '../../src/lib/attachments';

export default function SubmitComplaintScreen() {
  const router = useRouter();
  const [category, setCategory] = useState<DepartmentCategory>('roads_infrastructure');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [ward, setWard] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [attachments, setAttachments] = useState<PendingAndroidAttachment[]>([]);

  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiClassification, setAiClassification] = useState<AiClassificationResult | null>(null);
  const [aiDuplicates, setAiDuplicates] = useState<SemanticDuplicateMatch[]>([]);
  const [aiUnavailableMsg, setAiUnavailableMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const selectedDept = getDepartmentByCategory(category);
  const canRunAiPrecheck = title.trim().length >= 5 && description.trim().length >= 15;

  const handleAnalyzeWithAi = async () => {
    if (!canRunAiPrecheck) return;
    setAnalyzingAi(true);
    setAiUnavailableMsg(null);
    try {
      const api = getAndroidApiClient();
      const latNum = Number(latitude);
      const lngNum = Number(longitude);
      const hasCoords =
        Boolean(latitude.trim() && longitude.trim()) &&
        Number.isFinite(latNum) &&
        Number.isFinite(lngNum);

      const [classifyRes, dupRes] = await Promise.allSettled([
        api.classifyWithAi({
          title: title.trim(),
          description: description.trim(),
          ward: ward.trim() || null,
          address: address.trim() || null,
          hasAttachments: attachments.length > 0,
          persist: false,
        }),
        api.checkAiDuplicates({
          title: title.trim(),
          description: description.trim(),
          category,
          ward: ward.trim() || null,
          latitude: hasCoords ? latNum : null,
          longitude: hasCoords ? lngNum : null,
          threshold: 0.72,
          limit: 5,
          persistCandidates: false,
        }),
      ]);

      if (classifyRes.status === 'fulfilled') {
        setAiClassification(classifyRes.value.classification);
      } else {
        setAiClassification(null);
        const reason = classifyRes.reason;
        setAiUnavailableMsg(
          reason instanceof Error
            ? reason.message
            : 'AI classification is currently unavailable; submit directly below.',
        );
      }

      if (dupRes.status === 'fulfilled') {
        setAiDuplicates(dupRes.value.candidates);
      } else {
        setAiDuplicates([]);
      }
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleCaptureLocation = async () => {
    setError(null);
    setLocating(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setError(
          'Location permission was denied. Enable GPS access or enter coordinates manually below.',
        );
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLatitude(pos.coords.latitude.toFixed(6));
      setLongitude(pos.coords.longitude.toFixed(6));
      setStatusMessage('GPS coordinates captured cleanly.');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to fetch device GPS coordinates. Enter coordinates manually.',
      );
    } finally {
      setLocating(false);
    }
  };

  const appendAttachment = (item: PendingAndroidAttachment) => {
    setError(null);
    setAttachments((prev) => {
      if (prev.length >= MAX_ATTACHMENTS_PER_COMPLAINT) {
        setError(`Maximum ${MAX_ATTACHMENTS_PER_COMPLAINT} attachments allowed per complaint.`);
        return prev;
      }
      return [...prev, item];
    });
  };

  const handlePickPhoto = async (useCamera: boolean) => {
    setError(null);
    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError('Camera permission denied.');
          return;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          quality: 0.85,
        });
        if (!res.canceled && res.assets[0]) {
          const asset = res.assets[0];
          const filename = asset.fileName || `photo_${Date.now()}.jpg`;
          appendAttachment({
            uri: asset.uri,
            filename,
            mimeType: normalizeAttachmentMimeType(asset.mimeType, filename),
            sizeBytes: asset.fileSize ?? 0,
          });
        }
      } else {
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
          const filename = asset.fileName || `image_${Date.now()}.jpg`;
          appendAttachment({
            uri: asset.uri,
            filename,
            mimeType: normalizeAttachmentMimeType(asset.mimeType, filename),
            sizeBytes: asset.fileSize ?? 0,
          });
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to pick image.');
    }
  };

  const handlePickDocument = async () => {
    setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets[0]) {
        const doc = res.assets[0];
        appendAttachment({
          uri: doc.uri,
          filename: doc.name,
          mimeType: normalizeAttachmentMimeType(doc.mimeType, doc.name),
          sizeBytes: doc.size ?? 0,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to select document.');
    }
  };

  const handleSubmit = async () => {
    setError(null);
    setStatusMessage(null);

    const parsedLat = Number(latitude);
    const parsedLng = Number(longitude);
    if (
      !latitude.trim() ||
      !longitude.trim() ||
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng)
    ) {
      setError('Latitude and longitude are required. Capture GPS or enter coordinates manually.');
      return;
    }

    const validation = createComplaintInputSchema.safeParse({
      category,
      title,
      description,
      location: {
        latitude: parsedLat,
        longitude: parsedLng,
        address: address.trim() || null,
        ward: ward.trim() || null,
      },
    });

    if (!validation.success) {
      setError(validation.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const apiClient = getAndroidApiClient();
      const { complaint } = await apiClient.createComplaint(validation.data);

      for (const att of attachments) {
        setStatusMessage(`Uploading ${att.filename}...`);
        await uploadAndroidComplaintAttachment(complaint.id, att);
      }

      setStatusMessage(`Complaint ${complaint.referenceNumber} submitted!`);
      setTitle('');
      setDescription('');
      setAddress('');
      setWard('');
      setAttachments([]);
      router.push(`/complaints/${complaint.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenShell
      title="Report Civic Issue"
      subtitle="Submit a real complaint with GPS location & private attachments"
    >
      {error ? <ErrorBanner message={error} /> : null}
      {statusMessage ? <SuccessBanner message={statusMessage} /> : null}

      <InfoCard
        title="1. Select Municipal Department"
        description={
          selectedDept
            ? `${selectedDept.description} (SLA: ${selectedDept.slaTargetHours}h)`
            : undefined
        }
      >
        <View style={styles.chipWrap}>
          {DEPARTMENT_SEED_DATA.map((dept) => {
            const active = dept.category === category;
            return (
              <Pressable
                key={dept.id}
                onPress={() => setCategory(dept.category)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {dept.code} • {dept.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </InfoCard>

      <InfoCard title="2. Issue Details">
        <Text style={styles.label}>Title (5–160 characters)</Text>
        <TextInput
          style={styles.input}
          value={title}
          onChangeText={setTitle}
          placeholder="Short summary of the public issue"
        />

        <Text style={styles.label}>Description (min 15 characters)</Text>
        <TextInput
          style={[styles.input, styles.textarea]}
          value={description}
          onChangeText={setDescription}
          multiline
          placeholder="Describe location landmarks, severity, and safety hazards..."
        />

        <Text style={styles.label}>Address / Landmark</Text>
        <TextInput
          style={styles.input}
          value={address}
          onChangeText={setAddress}
          placeholder="e.g. Main Market Road"
        />

        <Text style={styles.label}>Ward / Locality</Text>
        <TextInput
          style={styles.input}
          value={ward}
          onChangeText={setWard}
          placeholder="e.g. Ward 14"
        />
      </InfoCard>

      <InfoCard
        title="2B. AI Pre-Check (Optional Advisory)"
        description="Suggests routing department and checks for semantic duplicates you filed. Submission works even if AI is offline."
      >
        <Pressable
          onPress={() => void handleAnalyzeWithAi()}
          disabled={!canRunAiPrecheck || analyzingAi}
          style={[
            styles.secondaryButton,
            (!canRunAiPrecheck || analyzingAi) && styles.disabledButton,
          ]}
        >
          {analyzingAi ? (
            <ActivityIndicator size="small" color={swissPalette.red} />
          ) : (
            <Text style={styles.secondaryButtonText}>Analyze With AI</Text>
          )}
        </Pressable>

        {aiUnavailableMsg ? (
          <View style={styles.aiNoticeBox}>
            <Text style={styles.aiNoticeText}>AI UNAVAILABLE: {aiUnavailableMsg}</Text>
          </View>
        ) : null}

        {aiClassification ? (
          <View style={styles.aiBox}>
            <Text style={styles.aiTitle}>
              AI ADVISORY: {aiClassification.suggestedDepartmentCode} • Priority:{' '}
              {aiClassification.suggestedPriority} ({aiClassification.confidenceLabel.toUpperCase()}
              )
            </Text>
            <Text style={styles.aiBody}>{aiClassification.explanation}</Text>
            <Text style={styles.aiMeta}>{aiClassification.confidenceNote}</Text>
            {aiClassification.suggestedCategory !== category ? (
              <Pressable
                onPress={() => {
                  setCategory(aiClassification.suggestedCategory);
                  setStatusMessage(
                    `Applied AI-suggested department (${aiClassification.suggestedDepartmentCode}).`,
                  );
                }}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>
                  Apply {aiClassification.suggestedDepartmentCode}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {aiDuplicates.map((dup) => (
          <Pressable
            key={dup.complaintId}
            onPress={() => router.push(`/complaints/${dup.complaintId}`)}
            style={styles.aiDupBox}
          >
            <Text style={styles.aiTitle}>
              {dup.relationshipKind.toUpperCase()} • {dup.referenceNumber} (
              {(dup.similarityScore * 100).toFixed(1)}%)
            </Text>
            <Text style={styles.aiBody}>{dup.title}</Text>
            <Text style={styles.aiMeta}>{dup.explanation}</Text>
          </Pressable>
        ))}
      </InfoCard>

      <InfoCard title="3. GPS Geolocation">
        <Pressable
          onPress={() => void handleCaptureLocation()}
          disabled={locating}
          style={styles.secondaryButton}
        >
          {locating ? (
            <ActivityIndicator size="small" color={swissPalette.red} />
          ) : (
            <Text style={styles.secondaryButtonText}>Capture Current GPS Location</Text>
          )}
        </Pressable>

        <View style={styles.coordRow}>
          <View style={styles.coordCol}>
            <Text style={styles.label}>Latitude</Text>
            <TextInput
              style={styles.input}
              value={latitude}
              onChangeText={setLatitude}
              keyboardType="numeric"
              placeholder="28.6139"
            />
          </View>
          <View style={styles.coordCol}>
            <Text style={styles.label}>Longitude</Text>
            <TextInput
              style={styles.input}
              value={longitude}
              onChangeText={setLongitude}
              keyboardType="numeric"
              placeholder="77.2090"
            />
          </View>
        </View>
      </InfoCard>

      <InfoCard
        title={`4. Evidence Attachments (${attachments.length}/${MAX_ATTACHMENTS_PER_COMPLAINT})`}
        description="JPEG, PNG, WEBP, or PDF up to 25 MiB each."
      >
        <View style={styles.attachBtnRow}>
          <Pressable onPress={() => void handlePickPhoto(true)} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Camera</Text>
          </Pressable>
          <Pressable onPress={() => void handlePickPhoto(false)} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Gallery</Text>
          </Pressable>
          <Pressable onPress={() => void handlePickDocument()} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>PDF / File</Text>
          </Pressable>
        </View>

        {attachments.map((att, idx) => (
          <View key={`${att.filename}-${idx}`} style={styles.attRow}>
            <Text style={styles.attName} numberOfLines={1}>
              {att.filename} ({att.mimeType})
            </Text>
            <Pressable onPress={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}>
              <Text style={styles.removeLink}>Remove</Text>
            </Pressable>
          </View>
        ))}
      </InfoCard>

      <Pressable
        onPress={() => void handleSubmit()}
        disabled={submitting}
        style={[styles.primaryButton, submitting && styles.disabledButton]}
      >
        {submitting ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Text style={styles.primaryButtonText}>Submit Complaint</Text>
        )}
      </Pressable>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  chipWrap: swissStyles.chipWrap,
  chip: swissStyles.chip,
  chipActive: swissStyles.chipActive,
  chipText: swissStyles.chipText,
  chipTextActive: swissStyles.chipTextActive,
  label: { ...swissStyles.label, marginTop: 6 },
  input: swissStyles.input,
  textarea: { minHeight: 96, textAlignVertical: 'top' },
  coordRow: { flexDirection: 'row', gap: 10 },
  coordCol: { flex: 1 },
  attachBtnRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  attRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: swissPalette.muted,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    padding: 10,
    borderRadius: 0,
  },
  attName: { flex: 1, fontSize: 12, fontWeight: '700', color: swissPalette.black, marginRight: 8 },
  removeLink: {
    fontSize: 11,
    color: swissPalette.black,
    backgroundColor: swissPalette.red,
    paddingHorizontal: 6,
    paddingVertical: 2,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  secondaryButton: swissStyles.secondaryButton,
  secondaryButtonText: swissStyles.secondaryButtonText,
  primaryButton: { ...swissStyles.primaryButton, marginBottom: 24 },
  disabledButton: swissStyles.buttonDisabled,
  primaryButtonText: swissStyles.primaryButtonText,
  aiBox: {
    borderWidth: 2,
    borderColor: swissPalette.black,
    backgroundColor: swissPalette.muted,
    padding: 10,
    gap: 6,
  },
  aiDupBox: {
    borderWidth: 2,
    borderColor: swissPalette.black,
    borderLeftWidth: 6,
    borderLeftColor: swissPalette.red,
    backgroundColor: swissPalette.white,
    padding: 10,
    gap: 4,
  },
  aiNoticeBox: {
    borderWidth: 2,
    borderColor: swissPalette.black,
    borderLeftWidth: 6,
    borderLeftColor: swissPalette.red,
    backgroundColor: swissPalette.muted,
    padding: 10,
  },
  aiNoticeText: {
    fontSize: 11,
    fontWeight: '800',
    color: swissPalette.black,
  },
  aiTitle: {
    fontSize: 11,
    fontWeight: '900',
    color: swissPalette.black,
    textTransform: 'uppercase',
  },
  aiBody: { fontSize: 12, fontWeight: '500', color: swissPalette.black },
  aiMeta: { fontSize: 11, fontWeight: '600', color: swissPalette.black },
});
