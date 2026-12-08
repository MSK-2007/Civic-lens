'use client';

import { useEffect, useState } from 'react';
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
import type { ApiResponse } from '@civiclens/types';

interface SystemStatusState {
  loading: boolean;
  error: string | null;
  data: HealthCheckData | null;
  httpStatus: number | null;
}

async function fetchHealthStatus(): Promise<{
  httpStatus: number;
  health: HealthCheckData;
}> {
  const response = await fetch('/api/v1/health', { cache: 'no-store' });
  const payload = (await response.json()) as ApiResponse<HealthCheckData>;
  if (!payload.success || !payload.data) {
    throw new Error(
      !payload.success ? payload.error.message : `Health probe failed (${response.status})`,
    );
  }
  return { httpStatus: response.status, health: payload.data };
}

export function SystemStatusCard() {
  const [state, setState] = useState<SystemStatusState>({
    loading: true,
    error: null,
    data: null,
    httpStatus: null,
  });

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const result = await fetchHealthStatus();
        if (!cancelled) {
          setState({
            loading: false,
            error: null,
            data: result.health,
            httpStatus: result.httpStatus,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setState({
            loading: false,
            error: err instanceof Error ? err.message : 'Unable to reach /api/v1/health',
            data: null,
            httpStatus: null,
          });
        }
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRefresh = async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const result = await fetchHealthStatus();
      setState({
        loading: false,
        error: null,
        data: result.health,
        httpStatus: result.httpStatus,
      });
    } catch (err) {
      setState({
        loading: false,
        error: err instanceof Error ? err.message : 'Unable to reach /api/v1/health',
        data: null,
        httpStatus: null,
      });
    }
  };

  return (
    <Card pattern="grid" muted>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <span className="border-2 border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-[10px] font-black tracking-[0.14em] text-[#000000] uppercase">
                LIVE PROBE
              </span>
              <span className="font-mono text-[11px] font-bold tracking-[0.12em] text-[#000000]/75 uppercase">
                GET /API/V1/HEALTH
              </span>
            </div>
            <CardTitle>Infrastructure Diagnostic Telemetry</CardTitle>
            <CardDescription>
              Direct verification of environment integrity, Supabase connectivity, and AI readiness.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleRefresh()}
            isLoading={state.loading}
          >
            Re-Probe
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {state.loading ? (
          <LoadingState label="Probing backend & Supabase connectivity..." />
        ) : state.error ? (
          <ErrorState message={state.error} onRetry={() => void handleRefresh()} />
        ) : state.data ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-[#000000] bg-[#FFFFFF] p-3.5">
              <span className="text-xs font-black tracking-[0.14em] uppercase">
                Aggregate System State
              </span>
              <Badge
                variant={
                  state.data.status === 'healthy'
                    ? 'success'
                    : state.data.status === 'degraded'
                      ? 'warning'
                      : 'urgent'
                }
              >
                {state.data.status.toUpperCase()} — HTTP {state.httpStatus}
              </Badge>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
                  <span className="font-mono text-xs font-black uppercase">01 // ENV</span>
                  <Badge variant={state.data.checks.environment.ok ? 'success' : 'urgent'}>
                    {state.data.checks.environment.ok ? 'OK' : 'MISSING'}
                  </Badge>
                </div>
                <p className="mt-3 text-xs font-medium text-[#000000]/80">
                  {state.data.checks.environment.message}
                </p>
              </div>

              <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
                  <span className="font-mono text-xs font-black uppercase">02 // POSTGRES</span>
                  <Badge variant={state.data.checks.database.ok ? 'success' : 'urgent'}>
                    {state.data.checks.database.ok ? 'CONNECTED' : 'UNAVAILABLE'}
                  </Badge>
                </div>
                <p className="mt-3 text-xs font-medium text-[#000000]/80">
                  {state.data.checks.database.message}
                  {state.data.checks.database.latencyMs !== null
                    ? ` (${state.data.checks.database.latencyMs}ms)`
                    : ''}
                </p>
              </div>

              <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
                  <span className="font-mono text-xs font-black uppercase">03 // GEMINI</span>
                  <Badge variant={state.data.checks.ai.configured ? 'info' : 'neutral'}>
                    {state.data.checks.ai.configured ? 'KEY SET' : 'STANDBY'}
                  </Badge>
                </div>
                <p className="mt-3 text-xs font-medium text-[#000000]/80">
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
