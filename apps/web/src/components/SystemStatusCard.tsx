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
  ErrorState,
  LoadingState,
} from '@civiclens/design-system';
import type { HealthCheckData } from '@civiclens/api-client';

interface HealthFetchState {
  loading: boolean;
  data: HealthCheckData | null;
  httpStatus: number | null;
  error: string | null;
}

async function fetchHealthSnapshot(): Promise<Omit<HealthFetchState, 'loading'>> {
  try {
    const response = await fetch('/api/v1/health', { cache: 'no-store' });
    const json = (await response.json()) as {
      success?: boolean;
      data?: HealthCheckData;
      error?: { message?: string };
    };
    if (json.data) {
      return {
        data: json.data,
        httpStatus: response.status,
        error: null,
      };
    }
    return {
      data: null,
      httpStatus: response.status,
      error: json.error?.message || `Health endpoint returned HTTP ${response.status}`,
    };
  } catch (err) {
    return {
      data: null,
      httpStatus: null,
      error: err instanceof Error ? err.message : 'Unable to reach /api/v1/health',
    };
  }
}

export function SystemStatusCard() {
  const [state, setState] = useState<HealthFetchState>({
    loading: true,
    data: null,
    httpStatus: null,
    error: null,
  });

  const handleRefresh = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    const next = await fetchHealthSnapshot();
    setState({ loading: false, ...next });
  }, []);

  useEffect(() => {
    let active = true;
    void fetchHealthSnapshot().then((next) => {
      if (active) {
        setState({ loading: false, ...next });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Live Infrastructure Health Check</CardTitle>
            <CardDescription>
              Direct probe from <code className="font-mono">GET /api/v1/health</code> (no mocked
              connections)
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void handleRefresh()}>
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {state.loading ? (
          <LoadingState label="Checking backend & database connectivity..." />
        ) : state.error ? (
          <ErrorState message={state.error} onRetry={() => void handleRefresh()} />
        ) : state.data ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium">Overall Status:</span>
              <Badge
                variant={
                  state.data.status === 'healthy'
                    ? 'success'
                    : state.data.status === 'degraded'
                      ? 'warning'
                      : 'urgent'
                }
              >
                {state.data.status.toUpperCase()} (HTTP {state.httpStatus})
              </Badge>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-md border border-[var(--cl-border)] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Environment</span>
                  <Badge variant={state.data.checks.environment.ok ? 'success' : 'urgent'}>
                    {state.data.checks.environment.ok ? 'OK' : 'MISSING'}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-[var(--cl-text-muted)]">
                  {state.data.checks.environment.message}
                </p>
              </div>

              <div className="rounded-md border border-[var(--cl-border)] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">Supabase DB</span>
                  <Badge variant={state.data.checks.database.ok ? 'success' : 'urgent'}>
                    {state.data.checks.database.ok ? 'CONNECTED' : 'UNAVAILABLE'}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-[var(--cl-text-muted)]">
                  {state.data.checks.database.message}
                  {state.data.checks.database.latencyMs !== null
                    ? ` (${state.data.checks.database.latencyMs}ms)`
                    : ''}
                </p>
              </div>

              <div className="rounded-md border border-[var(--cl-border)] p-3">
                <div className="flex items-center justify-between">
                  <span className="font-medium">AI Foundation</span>
                  <Badge variant={state.data.checks.ai.configured ? 'info' : 'neutral'}>
                    {state.data.checks.ai.configured ? 'KEY SET' : 'PHASE 05'}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-[var(--cl-text-muted)]">
                  {state.data.checks.ai.message}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
