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
                LIVE STATUS
              </span>
              <span className="font-mono text-[11px] font-bold tracking-[0.12em] text-[#000000]/75 uppercase">
                REAL-TIME SERVICE CHECK
              </span>
            </div>
            <CardTitle>Public Service Availability</CardTitle>
            <CardDescription>
              Live availability check of the CivicLens complaint intake, tracking, and advisory
              services.
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleRefresh()}
            isLoading={state.loading}
          >
            Refresh Status
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {state.loading ? (
          <LoadingState label="Checking live service availability..." />
        ) : state.error ? (
          <ErrorState
            title="Live Status Unavailable"
            message="The service health check could not be reached right now. Please try refreshing."
            onRetry={() => void handleRefresh()}
          />
        ) : state.data ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-[#000000] bg-[#FFFFFF] p-3.5">
              <span className="text-xs font-black tracking-[0.14em] uppercase">
                Overall Platform Status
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
                {state.data.status === 'healthy'
                  ? 'OPERATIONAL'
                  : state.data.status === 'degraded'
                    ? 'DEGRADED'
                    : 'UNAVAILABLE'}
              </Badge>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
                  <span className="font-mono text-xs font-black uppercase">
                    01 // PORTAL ACCESS
                  </span>
                  <Badge variant={state.data.checks.environment.ok ? 'success' : 'urgent'}>
                    {state.data.checks.environment.ok ? 'READY' : 'UNAVAILABLE'}
                  </Badge>
                </div>
                <p className="mt-3 text-xs font-medium text-[#000000]/80">
                  {state.data.checks.environment.ok
                    ? 'Citizen web portal and authentication services are configured.'
                    : 'Portal configuration is currently unavailable.'}
                </p>
              </div>

              <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
                  <span className="font-mono text-xs font-black uppercase">
                    02 // COMPLAINT SERVICE
                  </span>
                  <Badge variant={state.data.checks.database.ok ? 'success' : 'urgent'}>
                    {state.data.checks.database.ok ? 'CONNECTED' : 'UNAVAILABLE'}
                  </Badge>
                </div>
                <p className="mt-3 text-xs font-medium text-[#000000]/80">
                  {state.data.checks.database.ok
                    ? `Complaint submission and tracking storage are responsive${
                        state.data.checks.database.latencyMs !== null
                          ? ` (${state.data.checks.database.latencyMs}ms)`
                          : ''
                      }.`
                    : 'Complaint storage service is currently unreachable.'}
                </p>
              </div>

              <div className="border-2 border-[#000000] bg-[#FFFFFF] p-4">
                <div className="flex items-center justify-between gap-2 border-b-2 border-[#000000] pb-2">
                  <span className="font-mono text-xs font-black uppercase">
                    03 // AI ASSISTANCE
                  </span>
                  <Badge variant={state.data.checks.ai.configured ? 'info' : 'neutral'}>
                    {state.data.checks.ai.configured ? 'ACTIVE' : 'STANDBY'}
                  </Badge>
                </div>
                <p className="mt-3 text-xs font-medium text-[#000000]/80">
                  {state.data.checks.ai.configured
                    ? 'AI-assisted issue classification and overlap checks are enabled.'
                    : 'Manual issue reporting remains active while AI assistance is on standby.'}
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
