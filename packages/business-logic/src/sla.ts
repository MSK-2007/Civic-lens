import type { ComplaintStatus, OfficerWorkloadSummary, SlaState } from '@civiclens/types';

export interface SlaComputationInput {
  status: ComplaintStatus;
  createdAt?: string | null;
  slaDueAt?: string | null;
  resolvedAt?: string | null;
  updatedAt?: string | null;
  slaTargetHours?: number | null;
}

export interface SlaEvaluation {
  state: SlaState;
  isOverdue: boolean;
  isAtRisk: boolean;
  isResolved: boolean;
  deadlineMs: number | null;
  deadlineIso: string | null;
  remainingMs: number | null;
  thresholdMs: number | null;
  label: string;
}

const FOUR_HOURS_MS = 4 * 3_600_000;
const ONE_HOUR_MS = 3_600_000;

function parseUtcMs(value: string | null | undefined): number | null {
  if (!value || typeof value !== 'string') {
    return null;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function normalizeSlaTargetHours(slaTargetHours: number | null | undefined): number {
  if (slaTargetHours === null || slaTargetHours === undefined || !Number.isFinite(slaTargetHours)) {
    return 48;
  }
  return Math.max(1, Math.trunc(slaTargetHours));
}

export function getAtRiskThresholdMs(totalWindowMs: number): number {
  if (!Number.isFinite(totalWindowMs) || totalWindowMs <= 0) {
    return 0;
  }
  return Math.min(FOUR_HOURS_MS, totalWindowMs * 0.25);
}

/**
 * Authoritative TypeScript SLA evaluation contract.
 * Matches PostgreSQL `public.compute_complaint_sla_state()` bit-for-bit across all 5 states,
 * UTC epoch comparisons, timezone-offset inputs, <= 0 target hours, sub-hour windows, and nulls.
 */
export function computeSlaState(
  input: SlaComputationInput,
  referenceNowMs: number = Date.now(),
): SlaEvaluation {
  const nowMs = Number.isFinite(referenceNowMs) ? referenceNowMs : Date.now();
  const createdMs = parseUtcMs(input.createdAt);
  const explicitDeadlineMs = parseUtcMs(input.slaDueAt);
  const targetHours = normalizeSlaTargetHours(input.slaTargetHours);
  const fallbackWindowMs = targetHours * ONE_HOUR_MS;

  const deadlineMs =
    explicitDeadlineMs ?? (createdMs !== null ? createdMs + fallbackWindowMs : null);
  const deadlineIso = deadlineMs !== null ? new Date(deadlineMs).toISOString() : null;

  if (input.status === 'Resolved') {
    if (deadlineMs === null) {
      return {
        state: 'resolved_within_sla',
        isOverdue: false,
        isAtRisk: false,
        isResolved: true,
        deadlineMs: null,
        deadlineIso: null,
        remainingMs: null,
        thresholdMs: null,
        label: 'RESOLVED IN SLA',
      };
    }

    const completionMs = parseUtcMs(input.resolvedAt) ?? parseUtcMs(input.updatedAt) ?? nowMs;
    const remainingMs = deadlineMs - completionMs;
    const withinSla = completionMs <= deadlineMs;

    return {
      state: withinSla ? 'resolved_within_sla' : 'resolved_after_sla',
      isOverdue: false,
      isAtRisk: false,
      isResolved: true,
      deadlineMs,
      deadlineIso,
      remainingMs,
      thresholdMs: null,
      label: withinSla ? 'RESOLVED IN SLA' : 'RESOLVED LATE',
    };
  }

  if (deadlineMs === null) {
    return {
      state: 'on_track',
      isOverdue: false,
      isAtRisk: false,
      isResolved: false,
      deadlineMs: null,
      deadlineIso: null,
      remainingMs: null,
      thresholdMs: null,
      label: 'ON TRACK',
    };
  }

  const remainingMs = deadlineMs - nowMs;

  if (nowMs > deadlineMs) {
    return {
      state: 'breached',
      isOverdue: true,
      isAtRisk: false,
      isResolved: false,
      deadlineMs,
      deadlineIso,
      remainingMs,
      thresholdMs: null,
      label: 'SLA BREACHED',
    };
  }

  const totalWindowMs =
    createdMs !== null && deadlineMs > createdMs ? deadlineMs - createdMs : fallbackWindowMs;
  const thresholdMs = getAtRiskThresholdMs(totalWindowMs);

  if (remainingMs <= thresholdMs) {
    return {
      state: 'at_risk',
      isOverdue: false,
      isAtRisk: true,
      isResolved: false,
      deadlineMs,
      deadlineIso,
      remainingMs,
      thresholdMs,
      label: 'AT RISK',
    };
  }

  return {
    state: 'on_track',
    isOverdue: false,
    isAtRisk: false,
    isResolved: false,
    deadlineMs,
    deadlineIso,
    remainingMs,
    thresholdMs,
    label: 'ON TRACK',
  };
}

export function formatSlaDurationShort(ms: number): string {
  const totalMinutes = Math.max(0, Math.floor(Math.abs(ms) / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) return `${days}D ${hours}H`;
  if (hours > 0) return `${hours}H ${minutes}M`;
  return `${minutes}M`;
}

export function formatSlaCountdown(evalResult: SlaEvaluation): string {
  if (evalResult.state === 'resolved_within_sla') return 'RESOLVED WITHIN SLA';
  if (evalResult.state === 'resolved_after_sla') return 'RESOLVED AFTER SLA';
  if (evalResult.remainingMs === null) return evalResult.label;
  if (evalResult.state === 'breached') {
    return `BREACHED BY ${formatSlaDurationShort(Math.abs(evalResult.remainingMs))}`;
  }
  if (evalResult.state === 'at_risk') {
    return `AT RISK • ${formatSlaDurationShort(evalResult.remainingMs)} LEFT`;
  }
  return `ON TRACK • ${formatSlaDurationShort(evalResult.remainingMs)} LEFT`;
}

/**
 * Neutralizes spreadsheet formula injection (CSV CWE-1236) and safely RFC-4180 quotes CSV values.
 */
export function sanitizeCsvFormulaValue(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) {
    return '';
  }
  const str = String(raw);
  const formulaDangerous = /^[=+\-@\t\r]/.test(str);
  const neutralized = formulaDangerous ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }
  return neutralized;
}

/**
 * Filters candidate department officers to those actively assigned to EVERY department
 * represented by the selected complaints in a batch (matches PostgreSQL `batch_assign_complaints` rules).
 */
export function filterEligibleBatchOfficers(
  workloads: readonly OfficerWorkloadSummary[],
  selectedDepartmentIds: readonly string[],
): OfficerWorkloadSummary[] {
  const uniqueDepts = [...new Set(selectedDepartmentIds.filter(Boolean))];
  if (uniqueDepts.length === 0) {
    return [];
  }

  const deptsByUser = new Map<string, Set<string>>();
  for (const w of workloads) {
    if (!deptsByUser.has(w.userId)) {
      deptsByUser.set(w.userId, new Set());
    }
    deptsByUser.get(w.userId)!.add(w.departmentId);
  }

  const seenUsers = new Set<string>();
  const eligible: OfficerWorkloadSummary[] = [];
  for (const w of workloads) {
    if (seenUsers.has(w.userId)) continue;
    const userDepts = deptsByUser.get(w.userId);
    if (userDepts && uniqueDepts.every((deptId) => userDepts.has(deptId))) {
      seenUsers.add(w.userId);
      eligible.push(w);
    }
  }
  return eligible;
}
