import { NextResponse, type NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { computeSlaState, sanitizeCsvFormulaValue } from '@civiclens/business-logic';
import { AppApiError, createErrorEnvelope, logApiEvent } from '@civiclens/shared';
import { operationsExportQuerySchema } from '@civiclens/validation';
import { assertPermission, requireAuthenticatedUser } from '@/lib/api-handler';
import {
  applyScopedComplaintFilters,
  COMPLAINT_SELECT_COLUMNS,
  translateDatabaseError,
} from '@/lib/complaints-server';

export const dynamic = 'force-dynamic';

const CSV_HEADERS = [
  'reference_number',
  'department_code',
  'department_name',
  'category',
  'title',
  'status',
  'priority',
  'sla_state',
  'sla_due_at',
  'escalation_level',
  'escalated_at',
  'ward',
  'resolved_at',
  'created_at',
] as const;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const requestId = request.headers.get('x-request-id') || crypto.randomUUID();
  const startedAt = Date.now();

  try {
    const { authContext, supabase } = await requireAuthenticatedUser(request);
    assertPermission(authContext, 'department:read_assigned');

    const sp = request.nextUrl.searchParams;
    const parsed = operationsExportQuerySchema.parse({
      search: sp.get('search') ?? undefined,
      scope: sp.get('scope') ?? undefined,
      status: sp.get('status') ?? undefined,
      priority: sp.get('priority') ?? undefined,
      departmentId: sp.get('departmentId') ?? undefined,
      category: sp.get('category') ?? undefined,
      slaStatus: sp.get('slaStatus') ?? undefined,
      escalatedOnly: sp.get('escalatedOnly') ?? undefined,
      assignedToMe: sp.get('assignedToMe') ?? undefined,
      unassignedOnly: sp.get('unassignedOnly') ?? undefined,
      dateFrom: sp.get('dateFrom') ?? undefined,
      dateTo: sp.get('dateTo') ?? undefined,
      sortBy: sp.get('sortBy') ?? undefined,
      sortOrder: sp.get('sortOrder') ?? undefined,
      limit: sp.get('limit') ?? undefined,
    });

    if (authContext.role === 'citizen' || parsed.scope === 'mine') {
      throw new AppApiError('FORBIDDEN', 'Citizens cannot export operational department queues.');
    }
    if (authContext.role === 'department_officer') {
      if (parsed.scope === 'all') {
        throw new AppApiError(
          'FORBIDDEN',
          'Department officers cannot export complaints across unassigned departments.',
        );
      }
      if (parsed.departmentId && !authContext.departmentIds.includes(parsed.departmentId)) {
        throw new AppApiError('FORBIDDEN', 'You are not assigned to the requested department.');
      }
    }

    const rowLimit = Math.min(1000, parsed.limit);
    const nowMs = Date.now();

    interface ExportEntry {
      reference_number: string;
      deptCode: string;
      deptName: string;
      category: string;
      title: string;
      status: string;
      priority: string;
      slaState: string;
      sla_due_at: string;
      escalation_level: number;
      escalated_at: string | null;
      ward: string | null;
      resolved_at: string | null;
      created_at: string;
    }

    let enriched: ExportEntry[] = [];

    if (authContext.role !== 'department_officer' || authContext.departmentIds.length > 0) {
      if (parsed.slaStatus !== 'all') {
        // Authoritative SQL SLA filtering bounded at rowLimit + 1 (detects truncation without Node over-fetch).
        const { data: rpcRows, error: rpcError } = await supabase.rpc(
          'list_complaints_with_sla_filter',
          {
            p_scope: parsed.scope,
            p_department_id: parsed.departmentId ?? null,
            p_category: parsed.category ?? null,
            p_status: parsed.status,
            p_priority: parsed.priority,
            p_sla_status: parsed.slaStatus,
            p_escalated_only: parsed.escalatedOnly,
            p_assigned_to_me: parsed.assignedToMe,
            p_unassigned_only: parsed.unassignedOnly,
            p_date_from: parsed.dateFrom ?? null,
            p_date_to: parsed.dateTo ?? null,
            p_search: parsed.search || null,
            p_sort_by: parsed.sortBy,
            p_sort_order: parsed.sortOrder,
            p_limit: rowLimit + 1,
            p_offset: 0,
          },
        );

        if (rpcError) {
          throw translateDatabaseError(
            rpcError.message,
            'Failed to export SLA-filtered operational complaints.',
          );
        }

        enriched = (Array.isArray(rpcRows) ? rpcRows : []).map((row) => ({
          reference_number: row.reference_number,
          deptCode: row.dept_code,
          deptName: row.dept_name,
          category: row.category,
          title: row.title,
          status: row.status,
          priority: row.priority,
          slaState: row.sla_state,
          sla_due_at: row.sla_due_at,
          escalation_level: row.escalation_level ?? 0,
          escalated_at: row.escalated_at,
          ward: row.ward,
          resolved_at: row.resolved_at,
          created_at: row.created_at,
        }));
      } else {
        const baseQuery = supabase
          .from('complaints')
          .select(COMPLAINT_SELECT_COLUMNS) as unknown as Parameters<
          typeof applyScopedComplaintFilters
        >[0];

        let query = applyScopedComplaintFilters(baseQuery, {
          authContext,
          scope: parsed.scope,
          departmentId: parsed.departmentId,
          category: parsed.category,
          status: parsed.status,
          priority: parsed.priority,
          escalatedOnly: parsed.escalatedOnly,
          assignedToMe: parsed.assignedToMe,
          unassignedOnly: parsed.unassignedOnly,
          dateFrom: parsed.dateFrom,
          dateTo: parsed.dateTo,
          search: parsed.search,
        });

        const sortColMap: Record<typeof parsed.sortBy, string> = {
          createdAt: 'created_at',
          updatedAt: 'updated_at',
          priority: 'priority',
          slaDueAt: 'sla_due_at',
          status: 'status',
        };
        query = query
          .order(sortColMap[parsed.sortBy], { ascending: parsed.sortOrder === 'asc' })
          .order('id', { ascending: true });

        const { data: rows, error } = await query.range(0, rowLimit);
        if (error) {
          throw translateDatabaseError(error.message, 'Failed to export operational complaints.');
        }

        const safeRows = rows ?? [];
        const deptIds = [...new Set(safeRows.map((r) => r.department_id))];
        const { data: deptRows } =
          deptIds.length > 0
            ? await supabase
                .from('departments')
                .select('id, code, name, sla_target_hours')
                .in('id', deptIds)
            : { data: [] };

        const deptMap = new Map(
          (deptRows ?? []).map((d) => [
            d.id,
            { code: d.code, name: d.name, slaTargetHours: d.sla_target_hours },
          ]),
        );

        enriched = safeRows.map((row) => {
          const dept = deptMap.get(row.department_id) ?? {
            code: 'DEPT',
            name: 'Municipal Department',
            slaTargetHours: 48,
          };
          const slaEval = computeSlaState(
            {
              status: row.status,
              createdAt: row.created_at,
              slaDueAt: row.sla_due_at,
              resolvedAt: row.resolved_at,
              updatedAt: row.updated_at,
              slaTargetHours: dept.slaTargetHours,
            },
            nowMs,
          );
          return {
            reference_number: row.reference_number,
            deptCode: dept.code,
            deptName: dept.name,
            category: row.category,
            title: row.title,
            status: row.status,
            priority: row.priority,
            slaState: slaEval.state,
            sla_due_at: row.sla_due_at,
            escalation_level: row.escalation_level ?? 0,
            escalated_at: row.escalated_at,
            ward: row.ward,
            resolved_at: row.resolved_at,
            created_at: row.created_at,
          };
        });
      }
    }

    const isTruncated = enriched.length > rowLimit;
    const bounded = enriched.slice(0, rowLimit);

    const csvLines = [
      CSV_HEADERS.join(','),
      ...bounded.map((entry) =>
        [
          entry.reference_number,
          entry.deptCode,
          entry.deptName,
          entry.category,
          entry.title,
          entry.status,
          entry.priority,
          entry.slaState,
          entry.sla_due_at,
          entry.escalation_level,
          entry.escalated_at ?? '',
          entry.ward ?? '',
          entry.resolved_at ?? '',
          entry.created_at,
        ]
          .map((cell) => sanitizeCsvFormulaValue(cell))
          .join(','),
      ),
    ];

    const csvBody = `${csvLines.join('\r\n')}\r\n`;

    logApiEvent('info', 'operations.export.completed', {
      requestId,
      rowCount: bounded.length,
      truncated: isTruncated,
      durationMs: Date.now() - startedAt,
    });

    return new NextResponse(csvBody, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="civiclens-complaints-export.csv"',
        'Cache-Control': 'no-store',
        'X-Request-Id': requestId,
        'X-Export-Row-Count': String(bounded.length),
        'X-Export-Truncated': isTruncated ? 'true' : 'false',
      },
    });
  } catch (error) {
    if (error instanceof AppApiError) {
      return NextResponse.json(
        createErrorEnvelope(error.code, error.message, requestId, error.details),
        { status: error.statusCode, headers: { 'X-Request-Id': requestId } },
      );
    }

    if (error instanceof ZodError) {
      const details = error.issues.map((issue) => ({
        field: issue.path.join('.') || undefined,
        message: issue.message,
        code: issue.code,
      }));
      return NextResponse.json(
        createErrorEnvelope(
          'VALIDATION_ERROR',
          'Invalid export query parameters.',
          requestId,
          details,
        ),
        { status: 422, headers: { 'X-Request-Id': requestId } },
      );
    }

    logApiEvent('error', 'operations.export.failed', {
      requestId,
      error: error instanceof Error ? error.message : 'Unknown error',
      durationMs: Date.now() - startedAt,
    });

    return NextResponse.json(
      createErrorEnvelope('INTERNAL_ERROR', 'Failed to export operational queue.', requestId),
      { status: 500, headers: { 'X-Request-Id': requestId } },
    );
  }
}
