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
import {
  DEPARTMENT_SEED_DATA,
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
  type ComplaintDetail,
  type ComplaintListItem,
  type ComplaintPriority,
  type ComplaintStatus,
  type DepartmentCategory,
  type PaginatedResult,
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
            <div className="rounded-md border border-[var(--cl-primary)] bg-[var(--cl-surface-muted)] p-3 text-sm text-[var(--cl-text)]">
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

          <div className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[var(--cl-text)]">GPS Coordinates</div>
                <div className="text-xs text-[var(--cl-text-muted)]">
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

          <div className="rounded-md border border-[var(--cl-border)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[var(--cl-text)]">
                  Photo & Document Evidence ({pendingFiles.length}/{MAX_ATTACHMENTS_PER_COMPLAINT})
                </div>
                <div className="text-xs text-[var(--cl-text-muted)]">
                  Private Supabase Storage upload • Allowed: JPEG, PNG, WEBP, PDF up to 25 MiB each.
                </div>
              </div>
              <input
                type="file"
                multiple
                accept={ALLOWED_ATTACHMENT_MIME_TYPES.join(',')}
                onChange={(e) => handleFileChange(e.target.files)}
                className="text-xs text-[var(--cl-text)]"
              />
            </div>

            {pendingFiles.length > 0 ? (
              <div className="space-y-2">
                {pendingFiles.map((item, idx) => (
                  <div
                    key={`${item.file.name}-${idx}`}
                    className="flex flex-col gap-2 rounded border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex-1 text-xs">
                      <div className="font-medium text-[var(--cl-text)]">{item.file.name}</div>
                      <div className="text-[var(--cl-text-muted)]">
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
                      className="h-8 rounded border border-[var(--cl-border)] bg-[var(--cl-surface)] px-2 text-xs text-[var(--cl-text)]"
                    />
                    <Button
                      type="button"
                      variant="ghost"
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

          <div className="flex items-center justify-end gap-3">
            <Link
              href="/citizen/complaints"
              className="inline-flex h-10 items-center rounded-md border border-[var(--cl-border)] px-4 text-sm font-medium text-[var(--cl-text)] hover:bg-[var(--cl-surface-muted)]"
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

  const fetchComplaints = useCallback(async () => {
    const client = createApiClient({ baseUrl: window.location.origin });
    return client.listComplaints({
      search: search.trim() || undefined,
      scope: mode === 'citizen' ? 'mine' : mode === 'admin' ? 'all' : 'department',
      status,
      priority,
      departmentId: fixedDepartmentId || departmentId || undefined,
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
    fixedDepartmentId,
    mode,
    page,
    priority,
    search,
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
            {showCreateButton ? (
              <Link
                href="/citizen/complaints/new"
                className="inline-flex h-10 items-center rounded-md bg-[var(--cl-primary)] px-4 text-sm font-medium text-[var(--cl-primary-fg)]"
              >
                + Report New Issue
              </Link>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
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
                { value: 'createdAt:asc', label: 'Oldest First' },
                { value: 'slaDueAt:asc', label: 'SLA Due Soonest' },
                { value: 'updatedAt:desc', label: 'Recently Updated' },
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
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={assignedToMe}
                    onChange={(e) => {
                      setAssignedToMe(e.target.checked);
                      if (e.target.checked) setUnassignedOnly(false);
                      setPage(1);
                    }}
                  />
                  <span>Assigned to me</span>
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={unassignedOnly}
                    onChange={(e) => {
                      setUnassignedOnly(e.target.checked);
                      if (e.target.checked) setAssignedToMe(false);
                      setPage(1);
                    }}
                  />
                  <span>Unassigned only</span>
                </label>
              </div>
            </div>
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
                    className="inline-flex h-9 items-center rounded-md bg-[var(--cl-primary)] px-4 text-sm font-medium text-[var(--cl-primary-fg)]"
                  >
                    Report First Issue
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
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
                  {result.items.map((item) => (
                    <TableRow key={item.complaint.id}>
                      <TableCell className="font-mono text-xs font-semibold">
                        {item.complaint.referenceNumber}
                        <div className="mt-0.5 text-[11px] font-normal text-[var(--cl-text-muted)]">
                          {formatDateTime(item.complaint.createdAt)}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-[var(--cl-text)]">
                          {item.complaint.title}
                        </div>
                        <div className="text-xs text-[var(--cl-text-muted)]">
                          {item.complaint.location.address ||
                            `${item.complaint.location.latitude.toFixed(4)}, ${item.complaint.location.longitude.toFixed(4)}`}
                          {item.attachmentCount > 0 ? ` • ${item.attachmentCount} file(s)` : ''}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="neutral">{item.department.code}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(item.complaint.status)}>
                          {item.complaint.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <Badge variant={priorityBadgeVariant(item.complaint.priority)}>
                            {item.complaint.priority}
                          </Badge>
                          {item.isSlaOverdue ? (
                            <Badge variant="urgent">SLA Overdue</Badge>
                          ) : (
                            <span className="text-[11px] text-[var(--cl-text-muted)]">
                              Due {formatDateTime(item.complaint.slaDueAt)}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">
                        {item.currentAssigneeName ?? (
                          <span className="text-[var(--cl-text-muted)]">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Link
                          href={`${detailBasePath}/${item.complaint.id}`}
                          className="text-sm font-medium text-[var(--cl-primary)] hover:underline"
                        >
                          Manage →
                        </Link>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex items-center justify-between pt-2 text-xs text-[var(--cl-text-muted)]">
                <span>
                  Page {result.page} of {result.totalPages} ({result.total} total)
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

  const [uploading, setUploading] = useState(false);
  const [uploadCaption, setUploadCaption] = useState('');
  const [isOverdue, setIsOverdue] = useState(false);

  const applyDetailState = useCallback((data: ComplaintDetail) => {
    setDetail(data);
    setSelectedStatus(data.allowedNextStatuses[0] ?? '');
    setSelectedAssigneeId(
      data.activeAssignment?.assigneeId ?? data.assignableOfficers[0]?.userId ?? '',
    );
    setIsOverdue(
      data.complaint.status !== 'Resolved' &&
        Boolean(data.complaint.slaDueAt) &&
        new Date(data.complaint.slaDueAt!).getTime() < Date.now(),
    );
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

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={backHref}
          className="text-sm font-medium text-[var(--cl-primary)] hover:underline"
        >
          ← Back to Complaints
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="neutral">{department.code}</Badge>
          <Badge variant={statusBadgeVariant(complaint.status)}>{complaint.status}</Badge>
          <Badge variant={priorityBadgeVariant(complaint.priority)}>{complaint.priority}</Badge>
          {isOverdue ? <Badge variant="urgent">SLA Overdue</Badge> : null}
        </div>
      </div>

      {actionError ? <ErrorState title="Action Failed" message={actionError} /> : null}
      {actionMsg ? (
        <div className="rounded-md border border-[var(--cl-primary)] bg-[var(--cl-surface-muted)] p-3 text-sm text-[var(--cl-text)]">
          {actionMsg}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <div className="font-mono text-xs text-[var(--cl-text-muted)]">
            Reference: {complaint.referenceNumber} • Filed {formatDateTime(complaint.createdAt)}
          </div>
          <CardTitle>{complaint.title}</CardTitle>
          <CardDescription>
            {department.name} • SLA Target {department.slaTargetHours}h (Due{' '}
            {formatDateTime(complaint.slaDueAt)})
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="whitespace-pre-wrap text-[var(--cl-text)]">{complaint.description}</p>

          <div className="grid gap-4 rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-4 sm:grid-cols-3">
            <div>
              <div className="text-xs uppercase text-[var(--cl-text-muted)]">Location</div>
              <div className="mt-1 font-medium">
                {complaint.location.address || 'No street address provided'}
              </div>
              {complaint.location.ward ? (
                <div className="text-xs text-[var(--cl-text-muted)]">{complaint.location.ward}</div>
              ) : null}
              <div className="mt-1 font-mono text-xs text-[var(--cl-text-muted)]">
                {complaint.location.latitude.toFixed(6)}, {complaint.location.longitude.toFixed(6)}
              </div>
            </div>
            <div>
              <div className="text-xs uppercase text-[var(--cl-text-muted)]">Reporter</div>
              <div className="mt-1 font-medium">{reporter.fullName}</div>
              {reporter.email ? (
                <div className="text-xs text-[var(--cl-text-muted)]">{reporter.email}</div>
              ) : null}
            </div>
            <div>
              <div className="text-xs uppercase text-[var(--cl-text-muted)]">Current Assignee</div>
              <div className="mt-1 font-medium">
                {activeAssignment ? activeAssignment.assigneeName : 'Unassigned'}
              </div>
              {activeAssignment ? (
                <div className="text-xs text-[var(--cl-text-muted)]">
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
                      label: `${off.fullName} (${off.role === 'administrator' ? 'Admin' : off.isPrimary ? 'Primary Officer' : 'Officer'})`,
                    }))}
                  />
                  <Input
                    label="Assignment Notes (optional)"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    placeholder="Instructions for field inspection..."
                  />
                </div>
                <Button type="submit" isLoading={assigning}>
                  Assign Officer
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      ) : null}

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
                  className="rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-3 space-y-2 text-xs"
                >
                  {att.mimeType.startsWith('image/') && att.signedDownloadUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={att.signedDownloadUrl}
                      alt={att.caption || att.originalFilename}
                      className="h-40 w-full rounded object-cover"
                    />
                  ) : null}
                  <div className="font-semibold text-[var(--cl-text)]">{att.originalFilename}</div>
                  <div className="text-[var(--cl-text-muted)]">
                    {att.mimeType} • {formatBytes(att.sizeBytes)} • By{' '}
                    {att.uploadedByName ?? 'User'}
                  </div>
                  {att.caption ? <div>{att.caption}</div> : null}
                  <div className="flex items-center gap-3 pt-1">
                    {att.signedDownloadUrl ? (
                      <a
                        href={att.signedDownloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold text-[var(--cl-primary)] hover:underline"
                      >
                        Open Signed File ↗
                      </a>
                    ) : null}
                    {portalMode === 'admin' || complaint.status === 'Reported' ? (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAttachment(att.id)}
                        className="font-medium text-[var(--cl-urgent)] hover:underline"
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
            <div className="rounded-md border border-[var(--cl-border)] p-3 space-y-2">
              <div className="text-xs font-semibold text-[var(--cl-text)]">
                Add Evidence File (JPEG, PNG, WEBP, PDF ≤ 25 MiB)
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="Optional caption"
                  className="h-9 rounded border border-[var(--cl-border)] bg-[var(--cl-surface)] px-2 text-xs text-[var(--cl-text)]"
                />
                <input
                  type="file"
                  disabled={uploading}
                  accept={ALLOWED_ATTACHMENT_MIME_TYPES.join(',')}
                  onChange={(e) => void handleUploadAttachment(e.target.files)}
                  className="text-xs text-[var(--cl-text)]"
                />
                {uploading ? <span className="text-xs">Uploading...</span> : null}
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
          <div className="space-y-3">
            {statusHistory.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-col gap-1 rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface-muted)] p-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="font-semibold text-[var(--cl-text)]">
                    {entry.fromStatus ? `${entry.fromStatus} → ${entry.toStatus}` : entry.toStatus}
                  </div>
                  <div className="text-[var(--cl-text-muted)]">
                    By {entry.changedByName} ({entry.changedByRole})
                    {entry.reason ? ` — ${entry.reason}` : ''}
                  </div>
                </div>
                <div className="text-[var(--cl-text-muted)]">{formatDateTime(entry.createdAt)}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
