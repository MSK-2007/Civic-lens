'use client';

import { useCallback, useEffect, useState } from 'react';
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
} from '@civiclens/design-system';
import { createApiClient } from '@civiclens/api-client';
import type { AdminAuditLog, PaginatedResult } from '@civiclens/types';

const ACTION_OPTIONS = [
  { value: '', label: 'All Activity Types' },
  { value: 'complaint.escalated', label: 'Complaint Escalated' },
  { value: 'complaint.batch_assigned', label: 'Batch Assigned' },
  { value: 'complaint.assigned', label: 'Officer Assigned' },
  { value: 'complaint.status.updated', label: 'Status Updated' },
  { value: 'user.role.updated', label: 'User Role Updated' },
  { value: 'user.status.updated', label: 'User Status Updated' },
  { value: 'department.officer.assigned', label: 'Department Officer Assigned' },
  { value: 'department.officer.updated', label: 'Department Officer Updated' },
];

export function AdminAuditLogsConsole() {
  const [actionFilter, setActionFilter] = useState('');
  const [customAction, setCustomAction] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PaginatedResult<AdminAuditLog> | null>(null);

  const effectiveAction = customAction.trim() || actionFilter || undefined;

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const data = await client.listAuditLogs({
        action: effectiveAction,
        page,
        pageSize: 25,
      });
      setResult(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load security activity.');
    } finally {
      setLoading(false);
    }
  }, [effectiveAction, page]);

  useEffect(() => {
    let active = true;
    const client = createApiClient({ baseUrl: window.location.origin });
    void client
      .listAuditLogs({
        action: effectiveAction,
        page,
        pageSize: 25,
      })
      .then((data) => {
        if (!active) return;
        setResult(data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load security activity.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [effectiveAction, page]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Security Activity</CardTitle>
          <CardDescription>
            Review complaint escalations, officer assignments, role changes, and administrative
            events.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Select
            label="Activity Type"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setCustomAction('');
              setPage(1);
            }}
            options={ACTION_OPTIONS}
          />
          <Input
            label="Search by Keyword"
            value={customAction}
            onChange={(e) => {
              setCustomAction(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. escalated, assigned..."
          />
          <div className="flex items-end">
            <Button variant="outline" onClick={() => void loadLogs()}>
              Refresh Activity
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading security activity..." />
      ) : error ? (
        <ErrorState
          title="Unable to Load Activity"
          message={error}
          onRetry={() => void loadLogs()}
        />
      ) : !result || result.items.length === 0 ? (
        <EmptyState
          title="No Matching Activity"
          description="No governance, assignment, or escalation events matched your current filter."
        />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>Activity Events ({result.total})</CardTitle>
              <span className="text-xs font-semibold text-[#73788C]">
                Page {result.page} of {result.totalPages}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3 md:hidden">
              {result.items.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-[#E8EAF2] bg-[#F7F8FC] p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#E8EAF2] pb-2">
                    <Badge variant={log.action.includes('escalated') ? 'urgent' : 'purple'}>
                      {log.action}
                    </Badge>
                    <span className="font-semibold text-[#73788C]">
                      {log.actorRole ?? 'system'}
                    </span>
                  </div>
                  <div className="mt-2 text-xs text-[#73788C]">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                  <pre className="mt-2 overflow-x-auto rounded-lg border border-[#E8EAF2] bg-white p-2.5 font-mono text-[11px] text-[#20243A]">
                    {JSON.stringify(log.metadata)}
                  </pre>
                </div>
              ))}
            </div>

            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Timestamp</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Actor Role</TableHead>
                    <TableHead>Details</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-xs text-[#73788C]">
                        {new Date(log.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Badge variant={log.action.includes('escalated') ? 'urgent' : 'purple'}>
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-semibold capitalize text-[#20243A]">
                        {log.actorRole ?? 'system'}
                      </TableCell>
                      <TableCell className="font-mono text-xs break-all text-[#73788C]">
                        {JSON.stringify(log.metadata)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-between border-t border-[#E8EAF2] pt-4">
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
          </CardContent>
        </Card>
      )}
    </div>
  );
}
