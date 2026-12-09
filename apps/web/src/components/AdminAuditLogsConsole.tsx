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
  { value: '', label: 'All Audit Actions' },
  { value: 'complaint.escalated', label: 'complaint.escalated' },
  { value: 'complaint.batch_assigned', label: 'complaint.batch_assigned' },
  { value: 'complaint.assigned', label: 'complaint.assigned' },
  { value: 'complaint.status.updated', label: 'complaint.status.updated' },
  { value: 'user.role.updated', label: 'user.role.updated' },
  { value: 'user.status.updated', label: 'user.status.updated' },
  { value: 'department.officer.assigned', label: 'department.officer.assigned' },
  { value: 'department.officer.updated', label: 'department.officer.updated' },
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
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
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
        setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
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
          <CardTitle>01 // Governance & Security Audit Filters</CardTitle>
          <CardDescription>
            Append-only trail sourced directly from PostgreSQL{' '}
            <code className="font-mono text-xs">public.admin_audit_logs</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-3">
          <Select
            label="Audit Action Type"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setCustomAction('');
              setPage(1);
            }}
            options={ACTION_OPTIONS}
          />
          <Input
            label="Filter Action Keyword"
            value={customAction}
            onChange={(e) => {
              setCustomAction(e.target.value);
              setPage(1);
            }}
            placeholder="e.g. escalated, batch_assigned..."
          />
          <div className="flex items-end">
            <Button variant="outline" onClick={() => void loadLogs()}>
              Refresh Audit Trail
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading immutable audit logs..." />
      ) : error ? (
        <ErrorState
          title="Audit Log Query Failed"
          message={error}
          onRetry={() => void loadLogs()}
        />
      ) : !result || result.items.length === 0 ? (
        <EmptyState
          title="No Matching Audit Events"
          description="No governance, assignment, or escalation events matched your current filter."
        />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>02 // Audit Events ({result.total})</CardTitle>
              <span className="font-mono text-xs font-bold uppercase">
                PAGE {result.page} OF {result.totalPages}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3 md:hidden">
              {result.items.map((log) => (
                <div key={log.id} className="border-2 border-[#000000] bg-[#FFFFFF] p-4 text-xs">
                  <div className="flex items-center justify-between border-b-2 border-[#000000] pb-2">
                    <Badge variant={log.action.includes('escalated') ? 'urgent' : 'info'}>
                      {log.action}
                    </Badge>
                    <span className="font-mono text-[11px] font-bold">
                      {log.actorRole ?? 'system'}
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-[#000000]/75">
                    {new Date(log.createdAt).toLocaleString()}
                  </div>
                  <pre className="mt-2 overflow-x-auto border border-[#000000] bg-[#F2F2F2] p-2 font-mono text-[10px]">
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
                    <TableHead>Metadata</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.items.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Badge variant={log.action.includes('escalated') ? 'urgent' : 'info'}>
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs font-bold uppercase">
                        {log.actorRole ?? 'system'}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] break-all text-[#000000]/80">
                        {JSON.stringify(log.metadata)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="flex items-center justify-between border-t-2 border-[#000000] pt-4">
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
