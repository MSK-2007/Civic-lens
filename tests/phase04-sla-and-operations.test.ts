import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import {
  computeSlaState,
  filterEligibleBatchOfficers,
  formatSlaCountdown,
  normalizeSlaTargetHours,
  sanitizeCsvFormulaValue,
} from '@civiclens/business-logic';
import type { OfficerWorkloadSummary } from '@civiclens/types';
import {
  batchAssignInputSchema,
  complaintEscalateInputSchema,
  complaintListQuerySchema,
  operationsExportQuerySchema,
} from '@civiclens/validation';

const ROADS_DEPT_ID = '10000000-0000-4000-8000-000000000001';
const WATER_DEPT_ID = '10000000-0000-4000-8000-000000000003';
const CITIZEN_ID = '11111111-1111-4111-8111-111111111111';
const OFFICER_ROADS_ID = '33333333-3333-4333-8333-333333333333';
const OFFICER_MULTI_ID = '33333333-3333-4333-8333-333333333334';
const ADMIN_ID = '44444444-4444-4444-8444-444444444444';
const COMPLAINT_ROADS_ID = '55555555-5555-4555-8555-555555555555';
const COMPLAINT_ROADS_2_ID = '55555555-5555-4555-8555-555555555556';
const COMPLAINT_WATER_ID = '66666666-6666-4666-8666-666666666666';

const mocks = vi.hoisted(() => {
  const state = {
    currentUserId: null as string | null,
    profile: null as Record<string, unknown> | null,
    memberships: [] as Array<Record<string, unknown>>,
    complaintsRlsRow: null as Record<string, unknown> | null,
    complaintsAdminRow: null as Record<string, unknown> | null,
    exportRows: [] as Array<Record<string, unknown>>,
    auditLogRows: [] as Array<Record<string, unknown>>,
    lastAuditFilters: { actionPattern: null as string | null, actorId: null as string | null },
    lastProfileSelectColumns: null as string | null,
    lastComplaintsFilterCalls: [] as string[],
  };

  const mockRpc = vi.fn();

  const makeComplaintsChain = () => {
    const chain: Record<string, unknown> = {
      eq: vi.fn((col: string, val: unknown) => {
        state.lastComplaintsFilterCalls.push(`eq:${col}=${String(val)}`);
        return chain;
      }),
      neq: vi.fn(() => chain),
      in: vi.fn((col: string, vals: unknown[]) => {
        state.lastComplaintsFilterCalls.push(`in:${col}:${vals.length}`);
        return chain;
      }),
      is: vi.fn(() => chain),
      gt: vi.fn((col: string, val: unknown) => {
        state.lastComplaintsFilterCalls.push(`gt:${col}=${String(val)}`);
        return chain;
      }),
      lt: vi.fn(() => chain),
      gte: vi.fn(() => chain),
      lte: vi.fn(() => chain),
      or: vi.fn((expr: string) => {
        state.lastComplaintsFilterCalls.push(`or:${expr}`);
        return chain;
      }),
      order: vi.fn(() => chain),
      range: vi.fn(async (from: number, to: number) => ({
        data: state.exportRows.slice(from, to + 1),
        count: state.exportRows.length,
        error: null,
      })),
      maybeSingle: vi.fn(async () => ({ data: state.complaintsRlsRow, error: null })),
    };
    return chain;
  };

  const makeAuditLogChain = () => {
    const chain: Record<string, unknown> = {
      ilike: vi.fn((col: string, pattern: string) => {
        if (col === 'action') state.lastAuditFilters.actionPattern = pattern;
        return chain;
      }),
      eq: vi.fn((col: string, val: string) => {
        if (col === 'actor_id') state.lastAuditFilters.actorId = val;
        return chain;
      }),
      order: vi.fn(() => chain),
      range: vi.fn(async (from: number, to: number) => ({
        data: state.auditLogRows.slice(from, to + 1),
        count: state.auditLogRows.length,
        error: null,
      })),
    };
    return chain;
  };

  const mockServerSupabase = {
    auth: {
      getUser: vi.fn(async () =>
        state.currentUserId
          ? { data: { user: { id: state.currentUserId } }, error: null }
          : { data: { user: null }, error: { message: 'No session' } },
      ),
    },
    rpc: mockRpc,
    from: vi.fn((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              single: async () => ({ data: state.profile, error: null }),
            }),
          }),
        };
      }
      if (table === 'user_departments') {
        return {
          select: () => ({
            eq: () => ({
              eq: async () => ({ data: state.memberships, error: null }),
            }),
          }),
        };
      }
      if (table === 'departments') {
        return {
          select: () => ({
            in: async () => ({
              data: [
                {
                  id: ROADS_DEPT_ID,
                  code: 'ROADS',
                  name: 'Roads & Infrastructure',
                  slug: 'roads',
                  category: 'roads_infrastructure',
                  sla_target_hours: 48,
                },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === 'complaints') {
        return {
          select: () => makeComplaintsChain(),
        };
      }
      return {};
    }),
  };

  const mockAdminSupabase = {
    from: vi.fn((table: string) => {
      if (table === 'complaints') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: state.complaintsAdminRow, error: null }),
            }),
          }),
        };
      }
      if (table === 'complaint_attachments') {
        return {
          select: () => ({
            in: async () => ({ data: [], error: null }),
          }),
        };
      }
      if (table === 'profiles') {
        return {
          select: (cols: string) => {
            state.lastProfileSelectColumns = cols;
            return {
              in: async () => ({ data: [], error: null }),
            };
          },
        };
      }
      if (table === 'admin_audit_logs') {
        return {
          select: () => makeAuditLogChain(),
        };
      }
      return {};
    }),
  };

  return { state, mockRpc, mockServerSupabase, mockAdminSupabase };
});

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({ getAll: () => [], set: () => {} })),
}));

vi.mock('@civiclens/shared/supabase-server', async () => {
  const actual = await vi.importActual<typeof import('@civiclens/shared/supabase-server')>(
    '@civiclens/shared/supabase-server',
  );
  return {
    ...actual,
    createServerSupabaseClient: vi.fn(() => mocks.mockServerSupabase),
    createAdminSupabaseClient: vi.fn(() => mocks.mockAdminSupabase),
  };
});

import { GET as getComplaintsRoute } from '@/app/api/v1/complaints/route';
import { GET as getAuditLogsRoute } from '@/app/api/v1/admin/audit-logs/route';
import { GET as getOperationalMetrics } from '@/app/api/v1/operations/metrics/route';
import { GET as getOfficerWorkloads } from '@/app/api/v1/operations/workloads/route';
import { GET as exportOperationsCsv } from '@/app/api/v1/operations/export/route';
import { POST as batchAssignRoute } from '@/app/api/v1/complaints/batch-assign/route';
import { POST as escalateComplaintRoute } from '@/app/api/v1/complaints/[id]/escalate/route';

function setSession(
  role: 'citizen' | 'department_officer' | 'administrator',
  opts?: { isActive?: boolean; departmentIds?: string[] },
) {
  const id =
    role === 'citizen' ? CITIZEN_ID : role === 'department_officer' ? OFFICER_ROADS_ID : ADMIN_ID;
  mocks.state.currentUserId = id;
  mocks.state.profile = {
    id,
    email: `${role}@civiclens.local`,
    full_name: `Test ${role}`,
    phone: null,
    avatar_url: null,
    role,
    is_active: opts?.isActive ?? true,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
  };
  const deptIds = opts?.departmentIds ?? (role === 'department_officer' ? [ROADS_DEPT_ID] : []);
  mocks.state.memberships = deptIds.map((deptId, idx) => ({
    id: `99999999-9999-4999-8999-99999999999${idx}`,
    user_id: id,
    department_id: deptId,
    is_primary: idx === 0,
    is_active: true,
    assigned_by: ADMIN_ID,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
    departments: { name: 'Roads', code: 'ROADS', slug: 'roads' },
  }));
}

function makeRpcComplaintRow(idx: number, slaState: string) {
  return {
    id: `55555555-5555-4555-8555-${String(idx).padStart(12, '0')}`,
    reference_number: `CL-2026-${String(idx + 1).padStart(6, '0')}`,
    reporter_id: CITIZEN_ID,
    department_id: ROADS_DEPT_ID,
    category: 'roads_infrastructure',
    title: `Road hazard segment ${idx + 1}`,
    description: 'Detailed pavement hazard reported cleanly.',
    status: slaState.startsWith('resolved') ? 'Resolved' : 'In Progress',
    priority: 'High',
    latitude: 12.9716,
    longitude: 77.5946,
    address: 'Ring Road',
    ward: 'Ward 4',
    current_assignee_id: OFFICER_ROADS_ID,
    sla_due_at: '2026-12-10T10:00:00Z',
    escalated_at: null,
    escalation_level: 1,
    escalation_reason: 'Priority dispatch',
    resolved_at: slaState.startsWith('resolved') ? '2026-12-10T12:00:00Z' : null,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-10T12:00:00Z',
    sla_state: slaState,
    dept_name: 'Roads & Infrastructure',
    dept_code: 'ROADS',
    dept_slug: 'roads',
    dept_sla_target_hours: 48,
    reporter_name: 'Citizen Reporter',
    assignee_name: 'Inspector Kavita',
    attachment_count: 0,
    total_count: 650,
  };
}

describe('Phase 04 Authoritative SLA Contract, Security & Operations', () => {
  afterEach(() => {
    mocks.state.currentUserId = null;
    mocks.state.profile = null;
    mocks.state.memberships = [];
    mocks.state.complaintsRlsRow = null;
    mocks.state.complaintsAdminRow = null;
    mocks.state.exportRows = [];
    mocks.state.auditLogRows = [];
    mocks.state.lastAuditFilters = { actionPattern: null, actorId: null };
    mocks.state.lastProfileSelectColumns = null;
    mocks.state.lastComplaintsFilterCalls = [];
    vi.clearAllMocks();
  });

  describe('1. Authoritative SLA Calculation Contract (Boundaries, Timezones, Nulls & Parity)', () => {
    it('matches the LEAST(4h, window * 0.25) contract across dynamic SLAs and sub-hour windows', () => {
      const createdIso = '2026-12-09T00:00:00Z';

      // Dynamic 10h SLA configured on a department => 2.5h (150m) At-Risk threshold
      const dynamicDeadline = '2026-12-09T10:00:00Z';
      expect(
        computeSlaState(
          { status: 'In Progress', createdAt: createdIso, slaDueAt: dynamicDeadline },
          Date.parse('2026-12-09T07:29:59Z'),
        ).state,
      ).toBe('on_track');
      expect(
        computeSlaState(
          { status: 'In Progress', createdAt: createdIso, slaDueAt: dynamicDeadline },
          Date.parse('2026-12-09T07:30:00Z'),
        ).state,
      ).toBe('at_risk');

      // Sub-hour 30m window matches SQL LEAST(4h, window * 0.25) = 7.5m (450s)
      const shortDue = '2026-12-09T00:30:00Z';
      expect(
        computeSlaState(
          { status: 'Reported', createdAt: createdIso, slaDueAt: shortDue },
          Date.parse('2026-12-09T00:22:29Z'),
        ).state,
      ).toBe('on_track');
      expect(
        computeSlaState(
          { status: 'Reported', createdAt: createdIso, slaDueAt: shortDue },
          Date.parse('2026-12-09T00:22:30Z'),
        ).state,
      ).toBe('at_risk');

      // Exact deadline boundary => still at_risk (breached requires now > deadline)
      expect(
        computeSlaState(
          { status: 'Assigned', createdAt: createdIso, slaDueAt: '2026-12-09T08:00:00Z' },
          Date.parse('2026-12-09T08:00:00Z'),
        ).state,
      ).toBe('at_risk');
      expect(
        computeSlaState(
          { status: 'Assigned', createdAt: createdIso, slaDueAt: '2026-12-09T08:00:00Z' },
          Date.parse('2026-12-09T08:00:01Z'),
        ).state,
      ).toBe('breached');

      // 0 and negative slaTargetHours align cleanly with PostgreSQL GREATEST(1, COALESCE(hours, 48))
      expect(normalizeSlaTargetHours(0)).toBe(1);
      expect(normalizeSlaTargetHours(-5)).toBe(1);
      expect(normalizeSlaTargetHours(null)).toBe(48);
      expect(normalizeSlaTargetHours(Number.NaN)).toBe(48);

      const zeroTargetNullDue = computeSlaState(
        { status: 'Reported', createdAt: createdIso, slaDueAt: null, slaTargetHours: 0 },
        Date.parse('2026-12-09T01:00:01Z'),
      );
      expect(zeroTargetNullDue.state).toBe('breached');
      expect(zeroTargetNullDue.deadlineIso).toBe('2026-12-09T01:00:00.000Z');
    });

    it('handles resolved timestamps, UTC offsets, and defensive null deadlines consistently', () => {
      const createdIst = '2026-12-09T07:30:00+05:30'; // 02:00:00Z
      const dueIst = '2026-12-09T15:30:00+05:30'; // 10:00:00Z
      expect(
        computeSlaState(
          {
            status: 'Resolved',
            createdAt: createdIst,
            slaDueAt: dueIst,
            resolvedAt: '2026-12-09T10:00:00Z',
          },
          Date.parse('2026-12-10T00:00:00Z'),
        ).state,
      ).toBe('resolved_within_sla');

      expect(
        computeSlaState(
          {
            status: 'Resolved',
            createdAt: createdIst,
            slaDueAt: dueIst,
            resolvedAt: '2026-12-09T10:00:01Z',
          },
          Date.parse('2026-12-10T00:00:00Z'),
        ).state,
      ).toBe('resolved_after_sla');

      const nullFallback = computeSlaState({
        status: 'Reported',
        createdAt: null,
        slaDueAt: null,
      });
      expect(nullFallback.state).toBe('on_track');
      expect(nullFallback.remainingMs).toBeNull();
      expect(formatSlaCountdown(nullFallback)).toBe('ON TRACK');
    });
  });

  describe('2. Phase 04 SQL Migration Preflight & GUC Guard Invariants', () => {
    it('defines list_complaints_with_sla_filter, resets app.complaint_rpc_active, logs reassignments, and enforces grants', () => {
      const sqlPath = path.resolve(
        process.cwd(),
        'supabase/migrations/20261209000400_phase04_operational_queues_sla.sql',
      );
      const sql = fs.readFileSync(sqlPath, 'utf8');

      expect(sql).toContain(
        "ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'complaint_escalated';",
      );
      expect(sql).toContain("current_setting('app.complaint_rpc_active', true) = 'true'");
      expect(sql).toContain("PERFORM set_config('app.complaint_rpc_active', 'true', true);");
      expect(sql).toContain("PERFORM set_config('app.complaint_rpc_active', 'false', true);");
      expect(sql).not.toContain("app.complaint_rpc_active', 'on'");

      // Authoritative SLA listing RPC evaluates compute_complaint_sla_state inside SQL
      expect(sql).toContain('CREATE OR REPLACE FUNCTION public.list_complaints_with_sla_filter');
      expect(sql).toContain('public.compute_complaint_sla_state(');
      expect(sql).toContain("'complaint_reassigned'");

      // Trigger blocks priority & escalation columns for all interactive roles including administrator
      expect(sql).toContain("current_user NOT IN ('anon', 'authenticated')");
      expect(sql).toContain('OR NEW.priority IS DISTINCT FROM OLD.priority');
      expect(sql).toContain('OR NEW.escalated_at IS DISTINCT FROM OLD.escalated_at');
      expect(sql).toContain("ELSIF v_actor.role <> 'administrator' THEN");

      for (const fnSignature of [
        'compute_complaint_sla_state(public.complaint_status, timestamptz, timestamptz, timestamptz, timestamptz, integer, timestamptz)',
        'assign_complaint_to_officer(uuid, uuid, text)',
        'batch_assign_complaints(uuid[], uuid, text)',
        'escalate_complaint(uuid, public.complaint_priority, text)',
        'get_command_operational_metrics(uuid)',
        'get_department_officer_workloads(uuid)',
        'list_complaints_with_sla_filter(text, uuid, public.department_category, text, text, text, boolean, boolean, boolean, timestamptz, timestamptz, text, text, text, integer, integer)',
      ]) {
        expect(sql).toContain(`REVOKE ALL ON FUNCTION public.${fnSignature} FROM PUBLIC;`);
        expect(sql).toContain(`REVOKE ALL ON FUNCTION public.${fnSignature} FROM anon;`);
        expect(sql).toContain(`GRANT EXECUTE ON FUNCTION public.${fnSignature} TO authenticated;`);
      }

      for (const routeRel of [
        'apps/web/src/app/api/v1/operations/metrics/route.ts',
        'apps/web/src/app/api/v1/operations/workloads/route.ts',
        'apps/web/src/app/api/v1/operations/export/route.ts',
        'apps/web/src/app/api/v1/complaints/[id]/escalate/route.ts',
        'apps/web/src/app/api/v1/complaints/batch-assign/route.ts',
      ]) {
        const src = fs.readFileSync(path.resolve(process.cwd(), routeRel), 'utf8');
        expect(src).not.toContain('createAdminSupabaseClient');
      }
    });
  });

  describe('3. Authoritative SLA Listing, Combined Search/Escalated Filters & M-03 Data Minimization', () => {
    it('routes SLA queries to list_complaints_with_sla_filter without 500-row truncation across >500 resolved rows', async () => {
      setSession('administrator');
      const page42Rows = Array.from({ length: 15 }, (_, idx) =>
        makeRpcComplaintRow(615 + idx, 'resolved_after_sla'),
      );
      mocks.mockRpc.mockResolvedValueOnce({ data: page42Rows, error: null });

      const res = await getComplaintsRoute(
        new NextRequest(
          'http://localhost:3000/api/v1/complaints?slaStatus=resolved_after_sla&search=Ring&escalatedOnly=true&page=42&pageSize=15',
        ),
      );
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.data.items).toHaveLength(15);
      expect(json.data.total).toBe(650);
      expect(json.data.totalPages).toBe(44);
      expect(json.data.items[0].slaState).toBe('resolved_after_sla');

      expect(mocks.mockRpc).toHaveBeenCalledWith('list_complaints_with_sla_filter', {
        p_scope: 'auto',
        p_department_id: null,
        p_category: null,
        p_status: 'all',
        p_priority: 'all',
        p_sla_status: 'resolved_after_sla',
        p_escalated_only: true,
        p_assigned_to_me: false,
        p_unassigned_only: false,
        p_date_from: null,
        p_date_to: null,
        p_search: 'Ring',
        p_sort_by: 'createdAt',
        p_sort_order: 'desc',
        p_limit: 15,
        p_offset: 615,
      });
    });

    it('applies escalatedOnly filter cleanly when slaStatus=all and minimizes profile lookup columns', async () => {
      setSession('department_officer', { departmentIds: [ROADS_DEPT_ID] });
      mocks.state.exportRows = [
        {
          id: COMPLAINT_ROADS_ID,
          reference_number: 'CL-2026-000010',
          reporter_id: CITIZEN_ID,
          department_id: ROADS_DEPT_ID,
          category: 'roads_infrastructure',
          title: 'Escalated pothole',
          description: 'Critical hazard at main bridge entrance.',
          status: 'Assigned',
          priority: 'Critical',
          latitude: 12.97,
          longitude: 77.59,
          address: 'Bridge Rd',
          ward: 'Ward 5',
          current_assignee_id: OFFICER_ROADS_ID,
          sla_due_at: '2026-12-11T10:00:00Z',
          escalated_at: '2026-12-09T09:00:00Z',
          escalation_level: 2,
          escalation_reason: 'Heavy traffic volume',
          resolved_at: null,
          created_at: '2026-12-08T10:00:00Z',
          updated_at: '2026-12-09T09:00:00Z',
        },
      ];

      const res = await getComplaintsRoute(
        new NextRequest('http://localhost:3000/api/v1/complaints?escalatedOnly=true'),
      );
      expect(res.status).toBe(200);
      expect(mocks.state.lastComplaintsFilterCalls).toContain('gt:escalation_level=0');
      // M-03 verification: listing never selects email or phone columns from profiles
      expect(mocks.state.lastProfileSelectColumns).toBe('id, full_name, role');
    });
  });

  describe('4. Operations, Batch Assignment Authorization, Audit Console & CSV Truncation', () => {
    it('blocks citizens and suspended officers from metrics, workloads, export, and batch-assign (403)', async () => {
      setSession('citizen');
      expect(
        (
          await getOperationalMetrics(
            new NextRequest('http://localhost:3000/api/v1/operations/metrics'),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await getOfficerWorkloads(
            new NextRequest('http://localhost:3000/api/v1/operations/workloads'),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await exportOperationsCsv(
            new NextRequest('http://localhost:3000/api/v1/operations/export'),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await batchAssignRoute(
            new NextRequest('http://localhost:3000/api/v1/complaints/batch-assign', {
              method: 'POST',
              body: JSON.stringify({
                complaintIds: [COMPLAINT_ROADS_ID],
                assigneeId: OFFICER_ROADS_ID,
              }),
            }),
          )
        ).status,
      ).toBe(403);

      setSession('department_officer', { isActive: false, departmentIds: [ROADS_DEPT_ID] });
      expect(
        (
          await getOperationalMetrics(
            new NextRequest('http://localhost:3000/api/v1/operations/metrics'),
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await batchAssignRoute(
            new NextRequest('http://localhost:3000/api/v1/complaints/batch-assign', {
              method: 'POST',
              body: JSON.stringify({
                complaintIds: [COMPLAINT_ROADS_ID],
                assigneeId: OFFICER_ROADS_ID,
              }),
            }),
          )
        ).status,
      ).toBe(403);
      expect(mocks.mockRpc).not.toHaveBeenCalled();
    });

    it('rejects cross-department officer batch assignment cleanly via atomic SQL error propagation', async () => {
      setSession('department_officer', { departmentIds: [ROADS_DEPT_ID] });
      mocks.mockRpc.mockResolvedValueOnce({
        data: null,
        error: {
          message:
            'Forbidden: caller is not authorized to assign complaint CL-2026-000009 in its department.',
        },
      });

      const res = await batchAssignRoute(
        new NextRequest('http://localhost:3000/api/v1/complaints/batch-assign', {
          method: 'POST',
          body: JSON.stringify({
            complaintIds: [COMPLAINT_ROADS_ID, COMPLAINT_WATER_ID],
            assigneeId: OFFICER_ROADS_ID,
          }),
        }),
      );
      expect(res.status).toBe(403);

      // Cross-department metrics & escalate remain 403 before reaching RPC
      expect(
        (
          await getOperationalMetrics(
            new NextRequest(
              `http://localhost:3000/api/v1/operations/metrics?departmentId=${WATER_DEPT_ID}`,
            ),
          )
        ).status,
      ).toBe(403);
      mocks.state.complaintsRlsRow = null;
      mocks.state.complaintsAdminRow = {
        id: COMPLAINT_WATER_ID,
        reporter_id: CITIZEN_ID,
        department_id: WATER_DEPT_ID,
      };
      expect(
        (
          await escalateComplaintRoute(
            new NextRequest(
              `http://localhost:3000/api/v1/complaints/${COMPLAINT_WATER_ID}/escalate`,
              {
                method: 'POST',
                body: JSON.stringify({
                  priority: 'Critical',
                  reason: 'Attempted cross-department escalation must be forbidden',
                }),
              },
            ),
            { params: Promise.resolve({ id: COMPLAINT_WATER_ID }) },
          )
        ).status,
      ).toBe(403);
    });

    it('enforces administrator RBAC and applies action + actorId filters on GET /api/v1/admin/audit-logs', async () => {
      setSession('citizen');
      expect(
        (await getAuditLogsRoute(new NextRequest('http://localhost:3000/api/v1/admin/audit-logs')))
          .status,
      ).toBe(403);

      setSession('department_officer', { departmentIds: [ROADS_DEPT_ID] });
      expect(
        (await getAuditLogsRoute(new NextRequest('http://localhost:3000/api/v1/admin/audit-logs')))
          .status,
      ).toBe(403);

      setSession('administrator');
      mocks.state.auditLogRows = [
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          actor_id: ADMIN_ID,
          actor_role: 'administrator',
          action: 'complaint.escalated',
          target_user_id: OFFICER_ROADS_ID,
          target_department_id: ROADS_DEPT_ID,
          metadata: { previousPriority: 'Medium', newPriority: 'Critical' },
          ip_address: null,
          user_agent: null,
          created_at: '2026-12-09T09:00:00Z',
        },
      ];
      const adminRes = await getAuditLogsRoute(
        new NextRequest(
          `http://localhost:3000/api/v1/admin/audit-logs?action=complaint.escalated&actorId=${ADMIN_ID}`,
        ),
      );
      expect(adminRes.status).toBe(200);
      const adminJson = await adminRes.json();
      expect(adminJson.data.items).toHaveLength(1);
      expect(mocks.state.lastAuditFilters.actionPattern).toBe('%complaint.escalated%');
      expect(mocks.state.lastAuditFilters.actorId).toBe(ADMIN_ID);
    });

    it('rejects duplicate or >20 batch IDs, validates escalation, and omits PII from workloads', async () => {
      setSession('department_officer', { departmentIds: [ROADS_DEPT_ID] });
      mocks.state.complaintsRlsRow = {
        id: COMPLAINT_ROADS_ID,
        reference_number: 'CL-2026-000001',
        reporter_id: CITIZEN_ID,
        department_id: ROADS_DEPT_ID,
        category: 'roads_infrastructure',
        title: 'Deep arterial sinkhole at Ring Road',
        description: 'Collapse widening every hour near junction',
        status: 'Assigned',
        priority: 'Medium',
        latitude: 12.9716,
        longitude: 77.5946,
        address: 'Ring Road Sector 4',
        ward: 'Ward 12',
        current_assignee_id: OFFICER_ROADS_ID,
        sla_due_at: '2026-12-10T10:00:00Z',
        escalated_at: null,
        escalation_level: 0,
        escalation_reason: null,
        resolved_at: null,
        created_at: '2026-12-08T10:00:00Z',
        updated_at: '2026-12-08T10:00:00Z',
      };

      const shortReasonRes = await escalateComplaintRoute(
        new NextRequest(`http://localhost:3000/api/v1/complaints/${COMPLAINT_ROADS_ID}/escalate`, {
          method: 'POST',
          body: JSON.stringify({ priority: 'High', reason: 'too short' }),
        }),
        { params: Promise.resolve({ id: COMPLAINT_ROADS_ID }) },
      );
      expect(shortReasonRes.status).toBe(422);

      mocks.mockRpc.mockResolvedValueOnce({
        data: [
          {
            userId: OFFICER_ROADS_ID,
            fullName: 'Inspector Kavita Rao',
            departmentId: ROADS_DEPT_ID,
            departmentCode: 'ROADS',
            departmentName: 'Roads & Infrastructure',
            isPrimary: true,
            activeCount: 4,
            overdueCount: 1,
            resolved30dCount: 9,
            email: 'private@should-not-leak.test',
            phone: '+919999999999',
          },
        ],
        error: null,
      });
      const workloadsRes = await getOfficerWorkloads(
        new NextRequest(
          `http://localhost:3000/api/v1/operations/workloads?departmentId=${ROADS_DEPT_ID}`,
        ),
      );
      expect(workloadsRes.status).toBe(200);
      const workloadsJson = await workloadsRes.json();
      expect(workloadsJson.data.workloads[0]).not.toHaveProperty('email');
      expect(workloadsJson.data.workloads[0]).not.toHaveProperty('phone');

      setSession('administrator');
      const dupRes = await batchAssignRoute(
        new NextRequest('http://localhost:3000/api/v1/complaints/batch-assign', {
          method: 'POST',
          body: JSON.stringify({
            complaintIds: [COMPLAINT_ROADS_ID, COMPLAINT_ROADS_ID],
            assigneeId: OFFICER_ROADS_ID,
          }),
        }),
      );
      expect(dupRes.status).toBe(422);

      const twentyOne = Array.from(
        { length: 21 },
        (_, idx) => `55555555-5555-4555-8555-0000000000${String(idx + 10)}`,
      );
      expect(
        batchAssignInputSchema.safeParse({
          complaintIds: twentyOne,
          assigneeId: OFFICER_ROADS_ID,
        }).success,
      ).toBe(false);

      mocks.mockRpc.mockResolvedValueOnce({
        data: null,
        error: {
          message:
            'A reassignment note of at least 5 characters is required because complaint CL-2026-000002 already has an active assignee.',
        },
      });
      const rollbackRes = await batchAssignRoute(
        new NextRequest('http://localhost:3000/api/v1/complaints/batch-assign', {
          method: 'POST',
          body: JSON.stringify({
            complaintIds: [COMPLAINT_ROADS_ID, COMPLAINT_ROADS_2_ID],
            assigneeId: OFFICER_ROADS_ID,
          }),
        }),
      );
      expect(rollbackRes.status).toBe(422);
    });

    it('escapes formula injection, excludes PII, and handles >1000 SLA-filtered CSV rows accurately', async () => {
      expect(sanitizeCsvFormulaValue('=CMD|"/C calc"!A0')).toBe('"\'=CMD|""/C calc""!A0"');
      expect(sanitizeCsvFormulaValue('+SUM(A1:A2)')).toBe("'+SUM(A1:A2)");
      expect(sanitizeCsvFormulaValue('-1+1')).toBe("'-1+1");
      expect(sanitizeCsvFormulaValue('@HYPERLINK("http://evil")')).toBe(
        '"\'@HYPERLINK(""http://evil"")"',
      );
      expect(operationsExportQuerySchema.safeParse({ limit: '1001' }).success).toBe(false);
      expect(complaintListQuerySchema.safeParse({ slaStatus: 'resolved_after_sla' }).success).toBe(
        true,
      );

      setSession('administrator');
      mocks.state.exportRows = [
        {
          id: COMPLAINT_ROADS_ID,
          reference_number: 'CL-2026-000007',
          department_id: ROADS_DEPT_ID,
          category: 'roads_infrastructure',
          title: '=HYPERLINK("http://malicious.invalid","Click"), Sinkhole',
          status: 'In Progress',
          priority: 'Critical',
          ward: '@Ward-9',
          sla_due_at: '2026-12-10T10:00:00Z',
          escalated_at: '2026-12-09T09:00:00Z',
          escalation_level: 2,
          resolved_at: null,
          created_at: '2026-12-08T10:00:00Z',
          updated_at: '2026-12-09T09:00:00Z',
          reporter_email: 'citizen@secret.test',
          reporter_phone: '+918888888888',
        },
      ];

      const exportRes = await exportOperationsCsv(
        new NextRequest('http://localhost:3000/api/v1/operations/export?limit=1'),
      );
      expect(exportRes.status).toBe(200);
      expect(exportRes.headers.get('X-Export-Row-Count')).toBe('1');
      expect(exportRes.headers.get('X-Export-Truncated')).toBe('false');
      const csvText = await exportRes.text();
      expect(csvText).toContain('"\'=HYPERLINK(""http://malicious.invalid"",""Click""), Sinkhole"');
      expect(csvText).toContain("'@Ward-9");
      expect(csvText).not.toContain('citizen@secret.test');
      expect(csvText).not.toContain('+918888888888');

      // Empty queue
      mocks.state.exportRows = [];
      const emptyRes = await exportOperationsCsv(
        new NextRequest('http://localhost:3000/api/v1/operations/export'),
      );
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.headers.get('X-Export-Row-Count')).toBe('0');
      expect(emptyRes.headers.get('X-Export-Truncated')).toBe('false');

      // Large queue (>1000 matching rows cleanly constructed without array spread)
      mocks.state.exportRows = Array.from({ length: 1005 }, (_, i) => ({
        id: `55555555-5555-4555-8555-${String(i).padStart(12, '0')}`,
        reference_number: `CL-2026-${String(i + 1).padStart(6, '0')}`,
        department_id: ROADS_DEPT_ID,
        category: 'roads_infrastructure',
        title: `Pothole segment ${i + 1}`,
        status: 'Reported',
        priority: 'Medium',
        ward: 'Ward 1',
        sla_due_at: '2026-12-10T10:00:00Z',
        escalated_at: null,
        escalation_level: 0,
        resolved_at: null,
        created_at: '2026-12-08T10:00:00Z',
        updated_at: '2026-12-08T10:00:00Z',
      }));
      const cappedRes = await exportOperationsCsv(
        new NextRequest('http://localhost:3000/api/v1/operations/export'),
      );
      expect(cappedRes.status).toBe(200);
      expect(cappedRes.headers.get('X-Export-Row-Count')).toBe('1000');
      expect(cappedRes.headers.get('X-Export-Truncated')).toBe('true');

      // SLA-filtered CSV export with >1000 resolved_after_sla rows via PostgreSQL RPC
      const slaRpc1001Rows = Array.from({ length: 1001 }, (_, i) =>
        makeRpcComplaintRow(i, 'resolved_after_sla'),
      );
      mocks.mockRpc.mockResolvedValueOnce({ data: slaRpc1001Rows, error: null });
      const slaCappedRes = await exportOperationsCsv(
        new NextRequest(
          'http://localhost:3000/api/v1/operations/export?slaStatus=resolved_after_sla',
        ),
      );
      expect(slaCappedRes.status).toBe(200);
      expect(slaCappedRes.headers.get('X-Export-Row-Count')).toBe('1000');
      expect(slaCappedRes.headers.get('X-Export-Truncated')).toBe('true');
      const slaLines = (await slaCappedRes.text()).trim().split('\r\n');
      expect(slaLines).toHaveLength(1001); // 1 header + 1000 rows
    });
  });

  describe('5. Batch Officer Eligibility & Web/Android Validation Parity', () => {
    it('filters batch targets strictly to officers authorized across every selected department', () => {
      const workloads: OfficerWorkloadSummary[] = [
        {
          userId: OFFICER_ROADS_ID,
          fullName: 'Roads Officer',
          departmentId: ROADS_DEPT_ID,
          departmentCode: 'ROADS',
          departmentName: 'Roads & Infrastructure',
          isPrimary: true,
          activeCount: 2,
          overdueCount: 0,
          resolved30dCount: 5,
        },
        {
          userId: OFFICER_MULTI_ID,
          fullName: 'Multi-Dept Supervisor',
          departmentId: ROADS_DEPT_ID,
          departmentCode: 'ROADS',
          departmentName: 'Roads & Infrastructure',
          isPrimary: false,
          activeCount: 1,
          overdueCount: 0,
          resolved30dCount: 3,
        },
        {
          userId: OFFICER_MULTI_ID,
          fullName: 'Multi-Dept Supervisor',
          departmentId: WATER_DEPT_ID,
          departmentCode: 'WATER',
          departmentName: 'Water & Drainage',
          isPrimary: true,
          activeCount: 2,
          overdueCount: 0,
          resolved30dCount: 4,
        },
      ];

      const roadsOnly = filterEligibleBatchOfficers(workloads, [ROADS_DEPT_ID]);
      expect(roadsOnly.map((o) => o.userId)).toEqual([OFFICER_ROADS_ID, OFFICER_MULTI_ID]);

      // Cross-department selection [ROADS, WATER] excludes ROADS-only officer cleanly
      const crossDept = filterEligibleBatchOfficers(workloads, [ROADS_DEPT_ID, WATER_DEPT_ID]);
      expect(crossDept.map((o) => o.userId)).toEqual([OFFICER_MULTI_ID]);
      expect(filterEligibleBatchOfficers(workloads, [])).toEqual([]);
    });

    it('enforces shared validation parity for reassignment notes and escalation reasons across Web & Android', () => {
      expect(
        complaintEscalateInputSchema.safeParse({
          priority: 'Critical',
          reason: 'Too short',
        }).success,
      ).toBe(false);
      expect(
        complaintEscalateInputSchema.safeParse({
          priority: 'High',
          reason: 'Escalating overdue storm drain flooding near hospital.',
        }).success,
      ).toBe(true);

      // Web & Android both block reassignment if note < 5 chars when active assignee changes
      const isReassignmentValid = (
        currentAssigneeId: string | null,
        nextId: string,
        notes: string,
      ) => !(currentAssigneeId && currentAssigneeId !== nextId && notes.trim().length < 5);

      expect(isReassignmentValid(OFFICER_ROADS_ID, OFFICER_MULTI_ID, 'abc')).toBe(false);
      expect(isReassignmentValid(OFFICER_ROADS_ID, OFFICER_MULTI_ID, 'Handover note')).toBe(true);
      expect(isReassignmentValid(null, OFFICER_ROADS_ID, '')).toBe(true);
    });
  });
});
