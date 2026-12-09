'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  type BadgeVariant,
} from '@civiclens/design-system';
import { createApiClient } from '@civiclens/api-client';
import { createBrowserSupabaseClient } from '@civiclens/shared/supabase-browser';
import { CitizenAiPrecheckPanel, ComplaintAiTriagePanel } from './AiIntelligencePanels';
import {
  computeSlaState,
  DEPARTMENT_SEED_DATA,
  filterEligibleBatchOfficers,
  formatSlaCountdown,
  getDepartmentByCategory,
  isReasonRequiredForTransition,
} from '@civiclens/business-logic';
import {
  ALLOWED_ATTACHMENT_MIME_TYPES,
  createComplaintInputSchema,
  MAX_ATTACHMENTS_PER_COMPLAINT,
  MAX_ATTACHMENT_BYTES,
} from '@civiclens/validation';
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  SLA_STATES,
  type ComplaintDetail,
  type ComplaintListItem,
  type ComplaintPriority,
  type ComplaintStatus,
  type DepartmentCategory,
  type OfficerWorkloadSummary,
  type PaginatedResult,
  type SlaState,
} from '@civiclens/types';

function statusBadgeVariant(status: ComplaintStatus): BadgeVariant {
  switch (status) {
    case 'Resolved':
      return 'success';
    case 'Reopened':
      return 'urgent';
    case 'In Progress':
    case 'Assigned':
      return 'info';
    case 'Awaiting External Action':
    case 'Under Review':
      return 'warning';
    case 'Reported':
    default:
      return 'neutral';
  }
}

function priorityBadgeVariant(priority: ComplaintPriority): BadgeVariant {
  switch (priority) {
    case 'Critical':
      return 'urgent';
    case 'High':
      return 'warning';
    case 'Medium':
      return 'info';
    case 'Low':
    default:
      return 'neutral';
  }
}

function slaBadgeVariant(state: SlaState): BadgeVariant {
  switch (state) {
    case 'breached':
      return 'urgent';
    case 'at_risk':
    case 'resolved_after_sla':
      return 'warning';
    case 'resolved_within_sla':
      return 'success';
    case 'on_track':
    default:
      return 'neutral';
  }
}

function formatSlaOptionLabel(state: SlaState): string {
  switch (state) {
    case 'on_track':
      return 'On Track';
    case 'at_risk':
      return 'At Risk';
    case 'breached':
      return 'Breached SLA';
    case 'resolved_within_sla':
      return 'Resolved Within SLA';
    case 'resolved_after_sla':
      return 'Resolved After SLA';
  }
}

function formatBytes(sizeBytes: number): string {
  if (sizeBytes < 1024) return `${sizeBytes} B`;
  if (sizeBytes < 1024 * 1024) return `${(sizeBytes / 1024).toFixed(1)} KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

async function uploadFileForComplaint(params: {
  complaintId: string;
  file: File;
  caption?: string;
}): Promise<void> {
  const apiClient = createApiClient({ baseUrl: window.location.origin });
  const supabase = createBrowserSupabaseClient();

  const intent = await apiClient.createAttachmentUploadUrl(params.complaintId, {
    filename: params.file.name,
    mimeType: params.file.type,
    sizeBytes: params.file.size,
    caption: params.caption?.trim() || undefined,
  });

  const { error: uploadErr } = await supabase.storage
    .from(intent.storageBucket)
    .uploadToSignedUrl(intent.storagePath, intent.token, params.file, {
      contentType: params.file.type,
      upsert: false,
    });

  if (uploadErr) {
    await apiClient
      .cleanupAbandonedAttachment(params.complaintId, intent.storagePath)
      .catch(() => undefined);
    throw new Error(`Storage upload failed for ${params.file.name}: ${uploadErr.message}`);
  }

  try {
    await apiClient.finalizeAttachment(params.complaintId, {
      attachmentId: intent.attachmentId,
      storagePath: intent.storagePath,
      originalFilename: params.file.name,
      mimeType: params.file.type,
      sizeBytes: params.file.size,
      caption: params.caption?.trim() || null,
    });
  } catch (err) {
    await apiClient
      .cleanupAbandonedAttachment(params.complaintId, intent.storagePath)
      .catch(() => undefined);
    throw err;
  }
}

export function ComplaintSubmissionForm({
  defaultCategory = 'roads_infrastructure',
}: {
  defaultCategory?: DepartmentCategory;
}) {
  const router = useRouter();
  const [category, setCategory] = useState<DepartmentCategory>(defaultCategory);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [ward, setWard] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [pendingFiles, setPendingFiles] = useState<Array<{ file: File; caption: string }>>([]);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const selectedDept = getDepartmentByCategory(category);

  const handleCaptureGps = () => {
    setErrorMessage(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMessage('Browser geolocation is unavailable. Enter latitude and longitude manually.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        setLocating(false);
        setStatusMessage('GPS coordinates captured from your browser.');
      },
      (geoError) => {
        setLocating(false);
        setErrorMessage(
          `Unable to capture GPS location (${geoError.message}). Enter latitude and longitude manually.`,
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleFileChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMessage(null);
    const next = [...pendingFiles];
    for (const file of Array.from(files)) {
      if (next.length >= MAX_ATTACHMENTS_PER_COMPLAINT) {
        setErrorMessage(
          `Up to ${MAX_ATTACHMENTS_PER_COMPLAINT} attachments are permitted per complaint.`,
        );
        break;
      }
      if (!(ALLOWED_ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
        setErrorMessage(`Unsupported file type for "${file.name}". Allowed: JPEG, PNG, WEBP, PDF.`);
        continue;
      }
      if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
        setErrorMessage(`"${file.name}" exceeds the 25 MiB per-file limit.`);
        continue;
      }
      next.push({ file, caption: '' });
    }
    setPendingFiles(next);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const parsedLat = Number(latitude);
    const parsedLng = Number(longitude);
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      latitude.trim() === '' ||
      longitude.trim() === ''
    ) {
      setErrorMessage(
        'Valid latitude and longitude coordinates are required (or click Capture GPS).',
      );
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
      setErrorMessage(validation.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const apiClient = createApiClient({ baseUrl: window.location.origin });
      const { complaint } = await apiClient.createComplaint(validation.data);

      for (const item of pendingFiles) {
        setStatusMessage(`Uploading attachment ${item.file.name}...`);
        await uploadFileForComplaint({
          complaintId: complaint.id,
          file: item.file,
          caption: item.caption,
        });
      }

      setStatusMessage(`Submitted ${complaint.referenceNumber}. Redirecting...`);
      router.push(`/citizen/complaints/${complaint.id}`);
      router.refresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="mx-auto max-w-3xl">
      <CardHeader>
        <CardTitle>Report a Civic Issue</CardTitle>
        <CardDescription>
          Submit directly to one of the six municipal departments with geolocation and evidence
          attachments.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {errorMessage ? <ErrorState title="Submission Failed" message={errorMessage} /> : null}
          {statusMessage ? (
            <div
              role="status"
              className="border-2 border-[#000000] border-l-8 border-l-[#000000] bg-[#F2F2F2] p-3.5 text-sm font-bold text-[#000000]"
            >
              {statusMessage}
            </div>
          ) : null}

          <Select
            label="Department & Issue Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as DepartmentCategory)}
            options={DEPARTMENT_SEED_DATA.map((d) => ({
              value: d.category,
              label: `${d.name} (${d.code} • SLA ${d.slaTargetHours}h)`,
            }))}
            helperText={selectedDept?.description}
          />

          <Input
            label="Complaint Title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Collapsed storm drain cover near Ward 14 school"
            helperText="5 to 160 characters summarizing the issue."
          />

          <Textarea
            label="Detailed Description"
            required
            rows={5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe exact location landmarks, safety risk, and duration of the issue..."
            helperText="Minimum 15 characters."
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Street Address / Landmark"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="e.g. Near Main Market Bus Stop"
            />
            <Input
              label="Ward / Locality"
              value={ward}
              onChange={(e) => setWard(e.target.value)}
              placeholder="e.g. Ward 14"
            />
          </div>

          <CitizenAiPrecheckPanel
            title={title}
            description={description}
            ward={ward}
            address={address}
            latitude={latitude}
            longitude={longitude}
            currentCategory={category}
            onApplySuggestedCategory={(nextCategory) => {
              setCategory(nextCategory);
              setStatusMessage(`Applied AI-suggested department (${nextCategory}).`);
            }}
          />

          <div className="swiss-dots space-y-3 border-2 border-[#000000] bg-[#F2F2F2] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
              <div>
                <div className="font-mono text-xs font-black tracking-[0.12em] text-[#000000] uppercase">
                  02 // GPS Coordinates
                </div>
                <div className="text-xs font-medium text-[#000000]/80">
                  Capture browser geolocation or enter WGS84 latitude/longitude directly.
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                isLoading={locating}
                onClick={handleCaptureGps}
              >
                Capture Current GPS
              </Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Latitude"
                required
                type="number"
                step="any"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                placeholder="e.g. 28.6139"
              />
              <Input
                label="Longitude"
                required
                type="number"
                step="any"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                placeholder="e.g. 77.2090"
              />
            </div>
          </div>

          <div className="space-y-3 border-2 border-[#000000] bg-[#FFFFFF] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
              <div>
                <div className="font-mono text-xs font-black tracking-[0.12em] text-[#000000] uppercase">
                  03 // Photo & Document Evidence ({pendingFiles.length}/
                  {MAX_ATTACHMENTS_PER_COMPLAINT})
                </div>
                <div className="text-xs font-medium text-[#000000]/75">
                  Private Supabase Storage upload • Allowed: JPEG, PNG, WEBP, PDF up to 25 MiB each.
                </div>
              </div>
              <input
                type="file"
                multiple
                accept={ALLOWED_ATTACHMENT_MIME_TYPES.join(',')}
                onChange={(e) => handleFileChange(e.target.files)}
                className="min-h-11 cursor-pointer border-2 border-[#000000] bg-[#F2F2F2] p-2 text-xs font-semibold text-[#000000]"
              />
            </div>

            {pendingFiles.length > 0 ? (
              <div className="space-y-2">
                {pendingFiles.map((item, idx) => (
                  <div
                    key={`${item.file.name}-${idx}`}
                    className="flex flex-col gap-2 border-2 border-[#000000] bg-[#F2F2F2] p-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex-1 text-xs">
                      <div className="font-bold text-[#000000]">{item.file.name}</div>
                      <div className="font-mono text-[11px] text-[#000000]/75">
                        {item.file.type} • {formatBytes(item.file.size)}
                      </div>
                    </div>
                    <input
                      type="text"
                      value={item.caption}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPendingFiles((prev) =>
                          prev.map((p, i) => (i === idx ? { ...p, caption: val } : p)),
                        );
                      }}
                      placeholder="Optional caption"
                      className="min-h-11 border-2 border-[#000000] bg-[#FFFFFF] px-3 text-xs font-medium text-[#000000] focus:border-[#FF3000] focus:outline-none"
                    />
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-end">
            <Link
              href="/citizen/complaints"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center justify-center border-2 border-[#000000] bg-[#FFFFFF] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
            >
              Cancel
            </Link>
            <Button type="submit" isLoading={submitting}>
              Submit Complaint
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

export function ComplaintDirectoryView({
  mode,
  fixedDepartmentId,
  detailBasePath,
  title,
  description,
  showCreateButton = false,
}: {
  mode: 'citizen' | 'officer' | 'admin';
  fixedDepartmentId?: string;
  detailBasePath: string;
  title?: string;
  description?: string;
  showCreateButton?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ComplaintStatus | 'all'>('all');
  const [priority, setPriority] = useState<ComplaintPriority | 'all'>('all');
  const [slaStatus, setSlaStatus] = useState<SlaState | 'all'>('all');
  const [escalatedOnly, setEscalatedOnly] = useState(false);
  const [departmentId, setDepartmentId] = useState<string>(fixedDepartmentId ?? '');
  const [assignedToMe, setAssignedToMe] = useState(false);
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [sortBy, setSortBy] = useState<
    'createdAt' | 'updatedAt' | 'priority' | 'slaDueAt' | 'status'
  >('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PaginatedResult<ComplaintListItem> | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [workloads, setWorkloads] = useState<OfficerWorkloadSummary[]>([]);
  const [batchAssigneeId, setBatchAssigneeId] = useState('');
  const [batchNotes, setBatchNotes] = useState('');
  const [batchSubmitting, setBatchSubmitting] = useState(false);
  const [batchMessage, setBatchMessage] = useState<string | null>(null);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const fetchComplaints = useCallback(async () => {
    const client = createApiClient({ baseUrl: window.location.origin });
    return client.listComplaints({
      search: search.trim() || undefined,
      scope: mode === 'citizen' ? 'mine' : mode === 'admin' ? 'all' : 'department',
      status,
      priority,
      departmentId: fixedDepartmentId || departmentId || undefined,
      slaStatus,
      escalatedOnly: escalatedOnly ? true : undefined,
      assignedToMe: assignedToMe ? true : undefined,
      unassignedOnly: unassignedOnly ? true : undefined,
      sortBy,
      sortOrder,
      page,
      pageSize: 15,
    });
  }, [
    assignedToMe,
    departmentId,
    escalatedOnly,
    fixedDepartmentId,
    mode,
    page,
    priority,
    search,
    slaStatus,
    sortBy,
    sortOrder,
    status,
    unassignedOnly,
  ]);

  const loadComplaints = useCallback(async () => {
    try {
      const data = await fetchComplaints();
      setResult(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaints.');
    } finally {
      setLoading(false);
    }
  }, [fetchComplaints]);

  useEffect(() => {
    if (mode === 'citizen') return;
    let active = true;
    const client = createApiClient({ baseUrl: window.location.origin });
    void client
      .getOfficerWorkloads({ departmentId: fixedDepartmentId || departmentId || undefined })
      .then((res) => {
        if (!active) return;
        setWorkloads(res.workloads);
        const firstOfficer = res.workloads[0];
        if (firstOfficer && !res.workloads.some((w) => w.userId === batchAssigneeId)) {
          setBatchAssigneeId(firstOfficer.userId);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [batchAssigneeId, departmentId, fixedDepartmentId, mode]);

  const toggleSelection = (complaintId: string) => {
    setBatchError(null);
    setBatchMessage(null);
    setSelectedIds((prev) => {
      if (prev.includes(complaintId)) {
        return prev.filter((id) => id !== complaintId);
      }
      if (prev.length >= 20) {
        setBatchError('Batch assignment is limited to 20 complaints per transaction.');
        return prev;
      }
      return [...prev, complaintId];
    });
  };

  const handleBatchAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0 || !effectiveBatchAssigneeId) return;
    setBatchError(null);
    setBatchMessage(null);
    setBatchSubmitting(true);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const res = await client.batchAssignComplaints({
        complaintIds: selectedIds,
        assigneeId: effectiveBatchAssigneeId,
        notes: batchNotes.trim() || undefined,
      });
      setSelectedIds([]);
      setBatchNotes('');
      setBatchMessage(
        `Atomically assigned ${res.count} complaint(s) in a single PostgreSQL transaction.`,
      );
      await loadComplaints();
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'Batch assignment failed and was rolled back.',
      );
    } finally {
      setBatchSubmitting(false);
    }
  };

  const handleExportCsv = async () => {
    setBatchError(null);
    setBatchMessage(null);
    setExporting(true);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const url = client.buildOperationsExportUrl({
        search: search.trim() || undefined,
        scope: mode === 'admin' ? 'all' : 'department',
        status,
        priority,
        departmentId: fixedDepartmentId || departmentId || undefined,
        slaStatus,
        escalatedOnly: escalatedOnly ? true : undefined,
        assignedToMe: assignedToMe ? true : undefined,
        unassignedOnly: unassignedOnly ? true : undefined,
        sortBy,
        sortOrder,
        limit: 1000,
      });
      const response = await fetch(url, { method: 'GET', credentials: 'include' });
      if (!response.ok) {
        const errPayload = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(errPayload?.error?.message ?? `Export failed (HTTP ${response.status}).`);
      }
      const rowCount = response.headers.get('X-Export-Row-Count') ?? '0';
      const truncated = response.headers.get('X-Export-Truncated') === 'true';
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `civiclens-complaints-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
      setBatchMessage(
        `Exported ${rowCount} operational row(s) cleanly to CSV${
          truncated ? ' (capped at 1,000 rows)' : ''
        }.`,
      );
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  const selectedItems = (result?.items ?? []).filter((item) =>
    selectedIds.includes(item.complaint.id),
  );
  const selectedDepartmentIds = [
    ...new Set(selectedItems.map((item) => item.complaint.departmentId)),
  ];
  const eligibleBatchOfficers = filterEligibleBatchOfficers(workloads, selectedDepartmentIds);
  const effectiveBatchAssigneeId = eligibleBatchOfficers.some((w) => w.userId === batchAssigneeId)
    ? batchAssigneeId
    : (eligibleBatchOfficers[0]?.userId ?? '');
  const selectedIncludesReassignment = selectedItems.some((item) =>
    Boolean(item.complaint.currentAssigneeId),
  );

  useEffect(() => {
    let active = true;
    void fetchComplaints()
      .then((data) => {
        if (!active) return;
        setResult(data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load complaints.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchComplaints]);

  useEffect(() => {
    let supabase: ReturnType<typeof createBrowserSupabaseClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createBrowserSupabaseClient>['channel']> | null =
      null;
    try {
      supabase = createBrowserSupabaseClient();
      channel = supabase
        .channel(`complaints-feed-${mode}-${fixedDepartmentId ?? 'all'}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'complaints' }, () => {
          void loadComplaints();
        })
        .subscribe();
    } catch {
      // Realtime optional
    }
    return () => {
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [fixedDepartmentId, loadComplaints, mode]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>{title ?? 'Complaints Queue'}</CardTitle>
              <CardDescription>
                {description ??
                  'Live PostgreSQL-backed complaint list with search, filtering, sorting, and pagination.'}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {mode !== 'citizen' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={exporting}
                  onClick={() => void handleExportCsv()}
                >
                  Export CSV
                </Button>
              ) : null}
              {showCreateButton ? (
                <Link
                  href="/citizen/complaints/new"
                  className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-5 py-2.5 text-xs font-black tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
                >
                  + Report New Issue
                </Link>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-5">
            <Input
              label="Search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Reference CL-..., title, ward..."
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as ComplaintStatus | 'all');
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All statuses' },
                ...COMPLAINT_STATUSES.map((s) => ({ value: s, label: s })),
              ]}
            />
            <Select
              label="Priority"
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value as ComplaintPriority | 'all');
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All priorities' },
                ...COMPLAINT_PRIORITIES.map((p) => ({ value: p, label: p })),
              ]}
            />
            <Select
              label="SLA Status"
              value={slaStatus}
              onChange={(e) => {
                setSlaStatus(e.target.value as SlaState | 'all');
                setPage(1);
              }}
              options={[
                { value: 'all', label: 'All SLA states' },
                ...SLA_STATES.map((st) => ({ value: st, label: formatSlaOptionLabel(st) })),
              ]}
            />
            <Select
              label="Sort Order"
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [f, o] = e.target.value.split(':') as [typeof sortBy, typeof sortOrder];
                setSortBy(f);
                setSortOrder(o);
                setPage(1);
              }}
              options={[
                { value: 'createdAt:desc', label: 'Newest First' },
                { value: 'slaDueAt:asc', label: 'SLA Due Soonest' },
                { value: 'updatedAt:desc', label: 'Recently Updated' },
                { value: 'createdAt:asc', label: 'Oldest First' },
                { value: 'status:asc', label: 'Status (A–Z)' },
              ]}
            />
          </div>

          {mode !== 'citizen' ? (
            <div className="flex flex-wrap items-end gap-4">
              {mode === 'admin' && !fixedDepartmentId ? (
                <div className="w-64">
                  <Select
                    label="Department"
                    value={departmentId}
                    onChange={(e) => {
                      setDepartmentId(e.target.value);
                      setSelectedIds([]);
                      setPage(1);
                    }}
                    options={[
                      { value: '', label: 'All 6 departments' },
                      ...DEPARTMENT_SEED_DATA.map((d) => ({
                        value: d.id,
                        label: `${d.name} (${d.code})`,
                      })),
                    ]}
                  />
                </div>
              ) : null}

              <div className="flex flex-wrap items-center gap-4 pb-2 text-sm">
                <label className="flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={assignedToMe}
                    onChange={(e) => {
                      setAssignedToMe(e.target.checked);
                      if (e.target.checked) setUnassignedOnly(false);
                      setPage(1);
                    }}
                    className="h-4 w-4 rounded-none border-2 border-[#000000]"
                  />
                  <span>Assigned to me</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={unassignedOnly}
                    onChange={(e) => {
                      setUnassignedOnly(e.target.checked);
                      if (e.target.checked) setAssignedToMe(false);
                      setPage(1);
                    }}
                    className="h-4 w-4 rounded-none border-2 border-[#000000]"
                  />
                  <span>Unassigned only</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={escalatedOnly}
                    onChange={(e) => {
                      setEscalatedOnly(e.target.checked);
                      setPage(1);
                    }}
                    className="h-4 w-4 rounded-none border-2 border-[#000000]"
                  />
                  <span>Escalated only</span>
                </label>
              </div>
            </div>
          ) : null}

          {batchError ? <ErrorState title="Operation Failed" message={batchError} /> : null}
          {batchMessage ? (
            <div
              role="status"
              className="border-2 border-[#000000] border-l-8 border-l-[#000000] bg-[#F2F2F2] p-3 text-xs font-bold uppercase"
            >
              {batchMessage}
            </div>
          ) : null}

          {mode !== 'citizen' && selectedIds.length > 0 ? (
            <form
              onSubmit={(e) => void handleBatchAssign(e)}
              className="space-y-3 border-4 border-[#000000] bg-[#F2F2F2] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
                <span className="font-mono text-xs font-black tracking-[0.12em] uppercase">
                  ATOMIC BATCH ASSIGNMENT // {selectedIds.length} / 20 SELECTED
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="font-mono text-[11px] font-black uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
                >
                  Clear Selection
                </button>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <Select
                  label="Target Officer (Eligible Across Selected)"
                  value={effectiveBatchAssigneeId}
                  onChange={(e) => setBatchAssigneeId(e.target.value)}
                  options={
                    eligibleBatchOfficers.length > 0
                      ? eligibleBatchOfficers.map((w) => ({
                          value: w.userId,
                          label: `${w.fullName} (${w.departmentCode}) • ${w.activeCount} active / ${w.overdueCount} overdue`,
                        }))
                      : [
                          {
                            value: '',
                            label:
                              selectedDepartmentIds.length > 1
                                ? 'No single officer assigned to all selected departments'
                                : 'No active department officers found',
                          },
                        ]
                  }
                />
                <Input
                  label={
                    selectedIncludesReassignment
                      ? 'Reassignment Note (required, min 5 chars)'
                      : 'Dispatch Notes (optional)'
                  }
                  value={batchNotes}
                  onChange={(e) => setBatchNotes(e.target.value)}
                  required={selectedIncludesReassignment}
                  minLength={selectedIncludesReassignment ? 5 : undefined}
                  placeholder="Instructions for batch dispatch..."
                />
                <div className="flex items-end">
                  <Button
                    type="submit"
                    isLoading={batchSubmitting}
                    disabled={!effectiveBatchAssigneeId || selectedIds.length === 0}
                  >
                    Batch Assign ({selectedIds.length})
                  </Button>
                </div>
              </div>
              {eligibleBatchOfficers.length === 0 && selectedDepartmentIds.length > 1 ? (
                <p className="border-l-4 border-[#FF3000] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#000000]">
                  Selected complaints span multiple departments without a common assigned officer.
                  Narrow your selection to one department to batch-assign cleanly.
                </p>
              ) : null}
            </form>
          ) : null}

          {loading ? (
            <LoadingState label="Loading complaints..." />
          ) : error ? (
            <ErrorState title="Failed to Load Complaints" message={error} />
          ) : !result || result.items.length === 0 ? (
            <EmptyState
              title="No Matching Complaints"
              description={
                mode === 'citizen'
                  ? 'You have not filed any complaints matching the active filters.'
                  : 'No complaints match the current department queue filters.'
              }
              action={
                showCreateButton ? (
                  <Link
                    href="/citizen/complaints/new"
                    className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-5 py-2.5 text-xs font-black tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
                  >
                    Report First Issue
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <>
              {/* Mobile card representation for narrow viewports (no horizontal clipping) */}
              <div className="space-y-3 md:hidden">
                {result.items.map((item) => {
                  const slaEval = computeSlaState({
                    status: item.complaint.status,
                    createdAt: item.complaint.createdAt,
                    slaDueAt: item.complaint.slaDueAt,
                    resolvedAt: item.complaint.resolvedAt,
                    updatedAt: item.complaint.updatedAt,
                    slaTargetHours: item.department.slaTargetHours,
                  });
                  const escalationLevel = item.complaint.escalationLevel ?? 0;
                  const canSelect = mode !== 'citizen' && item.complaint.status !== 'Resolved';
                  const checked = selectedIds.includes(item.complaint.id);

                  return (
                    <div
                      key={`mobile-${item.complaint.id}`}
                      className="border-2 border-[#000000] bg-[#FFFFFF] p-4"
                    >
                      <div className="flex items-start justify-between gap-2 border-b-2 border-[#000000] pb-2">
                        <div className="flex items-center gap-2 font-mono text-xs font-black">
                          {canSelect ? (
                            <input
                              type="checkbox"
                              aria-label={`Select ${item.complaint.referenceNumber}`}
                              checked={checked}
                              onChange={() => toggleSelection(item.complaint.id)}
                              className="h-5 w-5 rounded-none border-2 border-[#000000]"
                            />
                          ) : null}
                          <span>{item.complaint.referenceNumber}</span>
                        </div>
                        <Badge variant="neutral">{item.department.code}</Badge>
                      </div>
                      <div className="mt-2.5 font-bold text-[#000000]">{item.complaint.title}</div>
                      <div className="mt-1 text-xs text-[#000000]/75">
                        {item.complaint.location.address ||
                          `${item.complaint.location.latitude.toFixed(4)}, ${item.complaint.location.longitude.toFixed(4)}`}
                      </div>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Badge variant={statusBadgeVariant(item.complaint.status)}>
                          {item.complaint.status}
                        </Badge>
                        <Badge variant={priorityBadgeVariant(item.complaint.priority)}>
                          {item.complaint.priority}
                        </Badge>
                        <Badge variant={slaBadgeVariant(slaEval.state)}>{slaEval.label}</Badge>
                        {escalationLevel > 0 ? (
                          <Badge variant="urgent">ESC L{escalationLevel}</Badge>
                        ) : null}
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-[#000000]/20 pt-3">
                        <span className="font-mono text-[11px] uppercase">
                          {item.currentAssigneeName ?? 'Unassigned'}
                        </span>
                        <Link
                          href={`${detailBasePath}/${item.complaint.id}`}
                          className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-3.5 py-1.5 text-xs font-bold tracking-[0.12em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
                        >
                          Manage →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {mode !== 'citizen' ? <TableHead>Pick</TableHead> : null}
                      <TableHead>Reference</TableHead>
                      <TableHead>Title & Location</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Priority / SLA</TableHead>
                      <TableHead>Assignee</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.items.map((item) => {
                      const slaEval = computeSlaState({
                        status: item.complaint.status,
                        createdAt: item.complaint.createdAt,
                        slaDueAt: item.complaint.slaDueAt,
                        resolvedAt: item.complaint.resolvedAt,
                        updatedAt: item.complaint.updatedAt,
                        slaTargetHours: item.department.slaTargetHours,
                      });
                      const escalationLevel = item.complaint.escalationLevel ?? 0;
                      const canSelect = mode !== 'citizen' && item.complaint.status !== 'Resolved';
                      const checked = selectedIds.includes(item.complaint.id);

                      return (
                        <TableRow key={item.complaint.id}>
                          {mode !== 'citizen' ? (
                            <TableCell>
                              {canSelect ? (
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${item.complaint.referenceNumber}`}
                                  checked={checked}
                                  onChange={() => toggleSelection(item.complaint.id)}
                                  className="h-5 w-5 cursor-pointer rounded-none border-2 border-[#000000]"
                                />
                              ) : (
                                <span className="font-mono text-[10px] text-[#000000]/40">—</span>
                              )}
                            </TableCell>
                          ) : null}
                          <TableCell className="font-mono text-xs font-black">
                            {item.complaint.referenceNumber}
                            <div className="mt-0.5 text-[11px] font-normal text-[#000000]/75">
                              {formatDateTime(item.complaint.createdAt)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="font-bold text-[#000000]">{item.complaint.title}</div>
                            <div className="text-xs text-[#000000]/75">
                              {item.complaint.location.address ||
                                `${item.complaint.location.latitude.toFixed(4)}, ${item.complaint.location.longitude.toFixed(4)}`}
                              {item.attachmentCount > 0 ? ` • ${item.attachmentCount} file(s)` : ''}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="neutral">{item.department.code}</Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant={statusBadgeVariant(item.complaint.status)}>
                                {item.complaint.status}
                              </Badge>
                              {escalationLevel > 0 ? (
                                <Badge variant="urgent">ESC L{escalationLevel}</Badge>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant={priorityBadgeVariant(item.complaint.priority)}>
                                {item.complaint.priority}
                              </Badge>
                              <Badge variant={slaBadgeVariant(slaEval.state)}>
                                {slaEval.label}
                              </Badge>
                              <span className="font-mono text-[10px] text-[#000000]/75">
                                {formatSlaCountdown(slaEval)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs font-semibold">
                            {item.currentAssigneeName ?? (
                              <span className="text-[#000000]/65">Unassigned</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Link
                              href={`${detailBasePath}/${item.complaint.id}`}
                              className="cl-focusable font-mono text-xs font-black text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
                            >
                              Manage →
                            </Link>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#000000] pt-4 text-xs font-bold tracking-[0.08em] uppercase">
                <span className="font-mono">
                  PAGE {result.page} OF {result.totalPages} ({result.total} TOTAL)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={result.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={result.page >= result.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function ComplaintDetailWorkbench({
  portalMode,
  complaintId,
  backHref,
}: {
  portalMode: 'citizen' | 'officer' | 'admin';
  complaintId: string;
  backHref: string;
}) {
  const [detail, setDetail] = useState<ComplaintDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [selectedStatus, setSelectedStatus] = useState<ComplaintStatus | ''>('');
  const [statusReason, setStatusReason] = useState('');
  const [transitioning, setTransitioning] = useState(false);

  const [selectedAssigneeId, setSelectedAssigneeId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [assigning, setAssigning] = useState(false);

  const [escalatePriority, setEscalatePriority] = useState<ComplaintPriority | ''>('');
  const [escalateReason, setEscalateReason] = useState('');
  const [escalating, setEscalating] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadCaption, setUploadCaption] = useState('');

  const applyDetailState = useCallback((data: ComplaintDetail) => {
    setDetail(data);
    setSelectedStatus(data.allowedNextStatuses[0] ?? '');
    setSelectedAssigneeId(
      data.activeAssignment?.assigneeId ?? data.assignableOfficers[0]?.userId ?? '',
    );
    setEscalatePriority('');
    setError(null);
    setLoading(false);
  }, []);

  const loadDetail = useCallback(async () => {
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const data = await client.getComplaintDetail(complaintId);
      applyDetailState(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load complaint detail.');
      setLoading(false);
    }
  }, [applyDetailState, complaintId]);

  useEffect(() => {
    let active = true;
    const client = createApiClient({ baseUrl: window.location.origin });
    void client
      .getComplaintDetail(complaintId)
      .then((data) => {
        if (!active) return;
        applyDetailState(data);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load complaint detail.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applyDetailState, complaintId]);

  useEffect(() => {
    let supabase: ReturnType<typeof createBrowserSupabaseClient> | null = null;
    let channel: ReturnType<ReturnType<typeof createBrowserSupabaseClient>['channel']> | null =
      null;
    try {
      supabase = createBrowserSupabaseClient();
      channel = supabase
        .channel(`complaint-detail-${complaintId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'complaints', filter: `id=eq.${complaintId}` },
          () => void loadDetail(),
        )
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'complaint_status_history',
            filter: `complaint_id=eq.${complaintId}`,
          },
          () => void loadDetail(),
        )
        .subscribe();
    } catch {
      // Realtime optional
    }
    return () => {
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [complaintId, loadDetail]);

  const handleStatusUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedStatus) return;
    setActionError(null);
    setActionMsg(null);
    setTransitioning(true);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.updateComplaintStatus(complaintId, {
        toStatus: selectedStatus,
        reason: statusReason.trim() || undefined,
      });
      setStatusReason('');
      setActionMsg(`Complaint transitioned to "${selectedStatus}".`);
      await loadDetail();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setTransitioning(false);
    }
  };

  const handleAssignOfficer = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedAssigneeId) return;
    setActionError(null);
    setActionMsg(null);
    setAssigning(true);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const { assignment } = await client.assignComplaint(complaintId, {
        assigneeId: selectedAssigneeId,
        notes: assignNotes.trim() || undefined,
      });
      setAssignNotes('');
      setActionMsg(`Assigned to ${assignment.assigneeName}.`);
      await loadDetail();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to assign officer.');
    } finally {
      setAssigning(false);
    }
  };

  const handleEscalateComplaint = async (e: FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionMsg(null);
    setEscalating(true);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const { complaint: updated } = await client.escalateComplaint(complaintId, {
        priority: escalatePriority || undefined,
        reason: escalateReason.trim(),
      });
      setEscalateReason('');
      setEscalatePriority('');
      setActionMsg(
        `Complaint escalated to L${updated.escalationLevel ?? 1} (Priority: ${updated.priority}).`,
      );
      await loadDetail();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to escalate complaint.');
    } finally {
      setEscalating(false);
    }
  };

  const handleUploadAttachment = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    setActionError(null);
    setActionMsg(null);
    setUploading(true);
    try {
      await uploadFileForComplaint({
        complaintId,
        file,
        caption: uploadCaption,
      });
      setUploadCaption('');
      setActionMsg(`Uploaded evidence file "${file.name}".`);
      await loadDetail();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to upload attachment.');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    setActionError(null);
    setActionMsg(null);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.deleteAttachment(complaintId, attachmentId);
      setActionMsg('Attachment removed.');
      await loadDetail();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete attachment.');
    }
  };

  if (loading) {
    return <LoadingState label="Loading complaint details..." />;
  }
  if (error || !detail) {
    return <ErrorState title="Complaint Unavailable" message={error ?? 'Complaint not found.'} />;
  }

  const { complaint, department, reporter, activeAssignment, attachments, statusHistory } = detail;
  const slaEval = computeSlaState({
    status: complaint.status,
    createdAt: complaint.createdAt,
    slaDueAt: complaint.slaDueAt,
    resolvedAt: complaint.resolvedAt,
    updatedAt: complaint.updatedAt,
    slaTargetHours: department.slaTargetHours,
  });
  const escalationLevel = complaint.escalationLevel ?? 0;
  const isReassignment = Boolean(
    activeAssignment && selectedAssigneeId && activeAssignment.assigneeId !== selectedAssigneeId,
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.12em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
        >
          ← Back to Complaints
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{department.code}</Badge>
          <Badge variant={statusBadgeVariant(complaint.status)}>{complaint.status}</Badge>
          <Badge variant={priorityBadgeVariant(complaint.priority)}>{complaint.priority}</Badge>
          <Badge variant={slaBadgeVariant(slaEval.state)}>{formatSlaCountdown(slaEval)}</Badge>
          {escalationLevel > 0 ? <Badge variant="urgent">ESC L{escalationLevel}</Badge> : null}
        </div>
      </div>

      {actionError ? <ErrorState title="Action Failed" message={actionError} /> : null}
      {actionMsg ? (
        <div
          role="status"
          className="border-2 border-[#000000] border-l-8 border-l-[#000000] bg-[#F2F2F2] p-3.5 text-sm font-bold text-[#000000]"
        >
          {actionMsg}
        </div>
      ) : null}

      <Card pattern="grid">
        <CardHeader>
          <div className="font-mono text-xs font-black tracking-[0.12em] uppercase">
            REF // {complaint.referenceNumber} • FILED {formatDateTime(complaint.createdAt)}
          </div>
          <CardTitle>{complaint.title}</CardTitle>
          <CardDescription>
            {department.name} • SLA Target {department.slaTargetHours}h (Due{' '}
            {formatDateTime(complaint.slaDueAt)})
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 bg-[#FFFFFF] text-sm">
          <p className="whitespace-pre-wrap leading-relaxed text-[#000000]">
            {complaint.description}
          </p>

          {escalationLevel > 0 ? (
            <div className="border-4 border-[#000000] bg-[#FF3000] p-3.5 text-xs font-black text-[#000000]">
              <div className="uppercase">
                ESCALATED LEVEL {escalationLevel}/5 •{' '}
                {complaint.escalatedAt ? formatDateTime(complaint.escalatedAt) : 'ACTIVE'}
              </div>
              {complaint.escalationReason ? (
                <p className="mt-1 font-medium">{complaint.escalationReason}</p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-4 border-2 border-[#000000] bg-[#F2F2F2] p-4 sm:grid-cols-3">
            <div>
              <div className="swiss-label text-[#000000]/75">Location</div>
              <div className="mt-1 font-bold">
                {complaint.location.address || 'No street address provided'}
              </div>
              {complaint.location.ward ? (
                <div className="text-xs font-medium">{complaint.location.ward}</div>
              ) : null}
              <div className="mt-1 font-mono text-xs text-[#000000]/80">
                {complaint.location.latitude.toFixed(6)}, {complaint.location.longitude.toFixed(6)}
              </div>
            </div>
            <div>
              <div className="swiss-label text-[#000000]/75">Reporter</div>
              <div className="mt-1 font-bold">{reporter.fullName}</div>
              {reporter.email ? (
                <div className="font-mono text-xs break-all text-[#000000]/80">
                  {reporter.email}
                </div>
              ) : null}
            </div>
            <div>
              <div className="swiss-label text-[#000000]/75">Current Assignee</div>
              <div className="mt-1 font-bold">
                {activeAssignment ? activeAssignment.assigneeName : 'Unassigned'}
              </div>
              {activeAssignment ? (
                <div className="font-mono text-xs text-[#000000]/80">
                  Assigned {formatDateTime(activeAssignment.assignedAt)}
                </div>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      {detail.allowedNextStatuses.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {portalMode === 'citizen' ? 'Reopen Resolved Complaint' : 'Update Complaint Status'}
            </CardTitle>
            <CardDescription>
              Transitions are enforced server-side and in PostgreSQL; every change appends to
              immutable history.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleStatusUpdate(e)} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  label="Next Status"
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value as ComplaintStatus)}
                  options={detail.allowedNextStatuses.map((st) => ({ value: st, label: st }))}
                />
                <Input
                  label={
                    selectedStatus && isReasonRequiredForTransition(selectedStatus)
                      ? 'Reason (required, min 5 chars)'
                      : 'Status Note / Reason (optional)'
                  }
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  required={Boolean(
                    selectedStatus && isReasonRequiredForTransition(selectedStatus),
                  )}
                  placeholder="Provide verification details or progress summary..."
                />
              </div>
              <Button type="submit" isLoading={transitioning}>
                {portalMode === 'citizen' ? 'Reopen Complaint' : 'Apply Status Update'}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {detail.canAssign ? (
        <Card>
          <CardHeader>
            <CardTitle>Assign Department Officer</CardTitle>
            <CardDescription>
              Assign or reassign within {department.name}. Assignment updates complaint queue and
              sends notifications.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {detail.assignableOfficers.length === 0 ? (
              <p className="text-sm text-[var(--cl-text-muted)]">
                No active officers or administrators found for this department.
              </p>
            ) : (
              <form onSubmit={(e) => void handleAssignOfficer(e)} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    label="Assignee"
                    value={selectedAssigneeId}
                    onChange={(e) => setSelectedAssigneeId(e.target.value)}
                    options={detail.assignableOfficers.map((off) => ({
                      value: off.userId,
                      label: `${off.fullName} (${off.role === 'administrator' ? 'Admin' : off.isPrimary ? 'Primary Officer' : 'Officer'}${typeof off.activeCount === 'number' ? ` • ${off.activeCount} active / ${off.overdueCount ?? 0} overdue` : ''})`,
                    }))}
                  />
                  <Input
                    label={
                      isReassignment
                        ? 'Reassignment Reason (required, min 5 chars)'
                        : 'Assignment Notes (optional)'
                    }
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    required={isReassignment}
                    minLength={isReassignment ? 5 : undefined}
                    placeholder={
                      isReassignment
                        ? 'Explain why workload is transferring...'
                        : 'Instructions for field inspection...'
                    }
                  />
                </div>
                <Button type="submit" isLoading={assigning}>
                  {isReassignment ? 'Reassign Officer' : 'Assign Officer'}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}

      {detail.canEscalate
        ? (() => {
            const isMaxLevelUnchanged =
              escalationLevel >= 5 &&
              (!escalatePriority || escalatePriority === complaint.priority);
            const escalateDisabled =
              escalating || escalateReason.trim().length < 10 || isMaxLevelUnchanged;
            return (
              <Card>
                <CardHeader>
                  <CardTitle>Escalate Complaint & Priority Override</CardTitle>
                  <CardDescription>
                    Elevates escalation level ({escalationLevel}/5), writes immutable history +
                    admin audit metadata, and alerts authorized responders.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={(e) => void handleEscalateComplaint(e)} className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Select
                        label="Priority Override"
                        value={escalatePriority}
                        onChange={(e) =>
                          setEscalatePriority(e.target.value as ComplaintPriority | '')
                        }
                        options={[
                          { value: '', label: `Keep Current (${complaint.priority})` },
                          ...COMPLAINT_PRIORITIES.map((p) => ({ value: p, label: p })),
                        ]}
                      />
                      <Input
                        label="Escalation Reason (required, min 10 chars)"
                        value={escalateReason}
                        onChange={(e) => setEscalateReason(e.target.value)}
                        required
                        minLength={10}
                        placeholder="Detail safety urgency, SLA risk, or escalation justification..."
                      />
                    </div>
                    {isMaxLevelUnchanged ? (
                      <p className="border-l-4 border-[#FF3000] bg-[#F2F2F2] px-3 py-1.5 text-xs font-bold text-[#000000]">
                        Maximum escalation level 5/5 reached. Select a different Priority Override
                        to record another escalation.
                      </p>
                    ) : null}
                    <Button
                      type="submit"
                      variant="danger"
                      isLoading={escalating}
                      disabled={escalateDisabled}
                    >
                      Escalate Complaint
                    </Button>
                  </form>
                </CardContent>
              </Card>
            );
          })()
        : null}

      <ComplaintAiTriagePanel
        complaintId={complaintId}
        portalMode={portalMode}
        canManageAi={portalMode !== 'citizen'}
        currentPriority={complaint.priority}
        onPriorityUpdated={loadDetail}
      />

      <Card>
        <CardHeader>
          <CardTitle>
            Evidence Attachments ({attachments.length}/{MAX_ATTACHMENTS_PER_COMPLAINT})
          </CardTitle>
          <CardDescription>
            Stored in private Supabase Storage bucket and served via short-lived signed URLs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {attachments.length === 0 ? (
            <EmptyState
              title="No Attachments Uploaded"
              description="Photos or supporting PDF documents attached to this complaint will appear here."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="space-y-2 border-2 border-[#000000] bg-[#F2F2F2] p-3.5 text-xs"
                >
                  {att.mimeType.startsWith('image/') && att.signedDownloadUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={att.signedDownloadUrl}
                      alt={att.caption || att.originalFilename}
                      className="h-40 w-full border-2 border-[#000000] object-cover"
                    />
                  ) : null}
                  <div className="font-bold text-[#000000]">{att.originalFilename}</div>
                  <div className="font-mono text-[11px] text-[#000000]/75">
                    {att.mimeType} • {formatBytes(att.sizeBytes)} • By{' '}
                    {att.uploadedByName ?? 'User'}
                  </div>
                  {att.caption ? <div>{att.caption}</div> : null}
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    {att.signedDownloadUrl ? (
                      <a
                        href={att.signedDownloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="cl-focusable font-mono text-xs font-black text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
                      >
                        Open Signed File ↗
                      </a>
                    ) : null}
                    {portalMode === 'admin' || complaint.status === 'Reported' ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAttachment(att.id)}
                        className="cl-focusable cursor-pointer border-2 border-[#000000] bg-[#FF3000] px-2.5 py-1 text-[11px] font-black tracking-[0.1em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
                      >
                        Delete
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {detail.canUploadAttachment ? (
            <div className="space-y-3 border-2 border-[#000000] bg-[#FFFFFF] p-4">
              <div className="font-mono text-xs font-black tracking-[0.12em] text-[#000000] uppercase">
                Add Evidence File (JPEG, PNG, WEBP, PDF ≤ 25 MiB)
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="Optional caption"
                  className="min-h-11 border-2 border-[#000000] bg-[#FFFFFF] px-3 text-xs font-medium text-[#000000] focus:border-[#FF3000] focus:outline-none"
                />
                <input
                  type="file"
                  disabled={uploading}
                  accept={ALLOWED_ATTACHMENT_MIME_TYPES.join(',')}
                  onChange={(e) => void handleUploadAttachment(e.target.files)}
                  className="min-h-11 cursor-pointer border-2 border-[#000000] bg-[#F2F2F2] p-2 text-xs font-semibold text-[#000000]"
                />
                {uploading ? (
                  <span className="font-mono text-xs font-bold uppercase">Uploading...</span>
                ) : null}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status & Audit Timeline</CardTitle>
          <CardDescription>
            Append-only history recorded transactionally inside PostgreSQL.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3 border-l-4 border-[#000000] pl-4">
            {statusHistory.map((entry, idx) => {
              const isEscalation = entry.metadata?.event === 'complaint_escalated';
              const isReassignment = entry.metadata?.event === 'complaint_reassigned';
              const isBatch = entry.metadata?.batch === true;
              return (
                <div
                  key={entry.id}
                  className="flex flex-col gap-1 border-2 border-[#000000] bg-[#F2F2F2] p-3.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 font-black tracking-[0.04em] text-[#000000] uppercase">
                      <span className="border border-[#000000] bg-[#FF3000] px-1.5 py-0.5 font-mono text-[10px]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>
                        {isEscalation
                          ? `ESCALATION L${String(entry.metadata?.newEscalationLevel ?? '?')} (${entry.toStatus})`
                          : isReassignment
                            ? `REASSIGNED (${entry.toStatus})`
                            : entry.fromStatus
                              ? `${entry.fromStatus} → ${entry.toStatus}`
                              : entry.toStatus}
                      </span>
                      {isEscalation &&
                      entry.metadata?.previousPriority !== entry.metadata?.newPriority ? (
                        <span className="border border-[#000000] bg-[#000000] px-1.5 py-0.5 font-mono text-[10px] text-[#FFFFFF]">
                          {String(entry.metadata?.previousPriority)} →{' '}
                          {String(entry.metadata?.newPriority)}
                        </span>
                      ) : null}
                      {isBatch ? (
                        <span className="border border-[#000000] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-[10px]">
                          BATCH
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 font-medium text-[#000000]/80">
                      By {entry.changedByName} ({entry.changedByRole})
                      {entry.reason ? ` — ${entry.reason}` : ''}
                    </div>
                  </div>
                  <div className="font-mono text-[11px] font-bold text-[#000000]/75">
                    {formatDateTime(entry.createdAt)}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
