'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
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
} from '@civiclens/design-system';
import { createApiClient, type AdminDepartmentOverview } from '@civiclens/api-client';
import type {
  AdminAuditLog,
  AdminUserSummary,
  PaginatedResult,
  User,
  UserDepartmentMembership,
  UserRole,
  UserSecurityEvent,
} from '@civiclens/types';
import { DEPARTMENT_SEED_DATA } from '@civiclens/business-logic';

export function AdminUsersList() {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<UserRole | 'all'>('all');
  const [status, setStatus] = useState<'all' | 'active' | 'suspended'>('all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PaginatedResult<AdminUserSummary> | null>(null);

  const loadUsers = useCallback(async () => {
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const data = await client.listAdminUsers({
        search: search.trim(),
        role,
        status,
        page,
        pageSize: 15,
      });
      setResult(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch users.');
    } finally {
      setLoading(false);
    }
  }, [page, role, search, status]);

  useEffect(() => {
    let active = true;
    const client = createApiClient({ baseUrl: window.location.origin });
    void client
      .listAdminUsers({ search: search.trim(), role, status, page, pageSize: 15 })
      .then((data) => {
        if (!active) return;
        setResult(data);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to fetch users.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, role, search, status]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Directory Filters</CardTitle>
          <CardDescription>
            Server-side paginated user directory backed by verified administrator RLS and service
            queries.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-4">
          <Input
            label="Search name or email"
            placeholder="Search users..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
          <Select
            label="Role"
            value={role}
            onChange={(e) => {
              setPage(1);
              setRole(e.target.value as UserRole | 'all');
            }}
            options={[
              { value: 'all', label: 'All roles' },
              { value: 'citizen', label: 'Citizen' },
              { value: 'department_officer', label: 'Department Officer' },
              { value: 'administrator', label: 'Administrator' },
            ]}
          />
          <Select
            label="Account Status"
            value={status}
            onChange={(e) => {
              setPage(1);
              setStatus(e.target.value as 'all' | 'active' | 'suspended');
            }}
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
            ]}
          />
          <div className="flex items-end">
            <Button
              variant="outline"
              onClick={() => {
                setLoading(true);
                void loadUsers();
              }}
            >
              Refresh Directory
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState label="Loading CivicLens user directory..." />
      ) : error ? (
        <ErrorState
          title="Unable to Load Users"
          message={error}
          onRetry={() => {
            setLoading(true);
            void loadUsers();
          }}
        />
      ) : !result || result.items.length === 0 ? (
        <EmptyState
          title="No Matching Users"
          description="No user accounts matched the current search or filter criteria."
        />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Users ({result.total})</CardTitle>
              <span className="text-xs text-[var(--cl-text-muted)]">
                Page {result.page} of {result.totalPages}
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Full Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Departments</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Manage</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map(({ user, departmentMemberships }) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.fullName}</TableCell>
                    <TableCell className="font-mono text-xs">{user.email}</TableCell>
                    <TableCell>
                      <Badge variant="info">{user.role}</Badge>
                    </TableCell>
                    <TableCell>
                      {departmentMemberships.length === 0
                        ? '—'
                        : departmentMemberships.map((m) => m.departmentCode).join(', ')}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.isActive ? 'success' : 'urgent'}>
                        {user.isActive ? 'Active' : 'Suspended'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="cl-focusable font-mono text-xs font-black text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
                      >
                        Inspect →
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="flex items-center justify-between pt-2">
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

export function AdminUserDetail({
  userId,
  currentAdminId,
}: {
  userId: string;
  currentAdminId: string;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [memberships, setMemberships] = useState<UserDepartmentMembership[]>([]);
  const [securityEvents, setSecurityEvents] = useState<UserSecurityEvent[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  const [selectedRole, setSelectedRole] = useState<UserRole>('citizen');
  const [roleReason, setRoleReason] = useState('');
  const [confirmRoleOpen, setConfirmRoleOpen] = useState(false);

  const [statusReason, setStatusReason] = useState('');
  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);

  const [assignDeptId, setAssignDeptId] = useState<string>(DEPARTMENT_SEED_DATA[0]?.id ?? '');
  const [assignPrimary, setAssignPrimary] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = useCallback(async () => {
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const data = await client.getAdminUser(userId);
      setUser(data.user);
      setSelectedRole(data.user.role);
      setMemberships(data.departmentMemberships);
      setSecurityEvents(data.securityEvents);
      setAuditLogs(data.auditLogs);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load user details.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    const client = createApiClient({ baseUrl: window.location.origin });
    void client
      .getAdminUser(userId)
      .then((data) => {
        if (!active) return;
        setUser(data.user);
        setSelectedRole(data.user.role);
        setMemberships(data.departmentMemberships);
        setSecurityEvents(data.securityEvents);
        setAuditLogs(data.auditLogs);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load user details.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  const isSelf = user?.id === currentAdminId;

  const handleConfirmRole = async () => {
    if (!user) return;
    setSubmitting(true);
    setError(null);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.updateAdminUserRole(user.id, {
        role: selectedRole,
        ...(roleReason.trim() ? { reason: roleReason.trim() } : {}),
      });
      setConfirmRoleOpen(false);
      setRoleReason('');
      setActionMessage(`Role updated to ${selectedRole} and logged to audit trail.`);
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update role.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStatus = async () => {
    if (!user) return;
    if (statusReason.trim().length < 3) {
      setError('A clear administrative reason (at least 3 characters) is required.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.updateAdminUserStatus(user.id, {
        isActive: !user.isActive,
        reason: statusReason.trim(),
      });
      setConfirmStatusOpen(false);
      setStatusReason('');
      setActionMessage(
        user.isActive ? 'Account suspended and audited.' : 'Account reactivated and audited.',
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update account status.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAssignDepartment = async () => {
    if (!user || !assignDeptId) return;
    setSubmitting(true);
    setError(null);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.assignOfficerDepartment({
        userId: user.id,
        departmentId: assignDeptId,
        isPrimary: assignPrimary,
        promoteToOfficerIfCitizen: true,
      });
      setActionMessage('Department assignment saved and audited.');
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign department.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleAssignment = async (assignmentId: string, nextActive: boolean) => {
    setSubmitting(true);
    setError(null);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.updateDepartmentAssignment(assignmentId, { isActive: nextActive });
      setActionMessage(
        nextActive ? 'Department assignment reactivated.' : 'Department assignment deactivated.',
      );
      await loadDetail();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update assignment.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState label="Loading user account record..." />;
  }

  if (error && !user) {
    return (
      <ErrorState title="Unable to Load User" message={error} onRetry={() => void loadDetail()} />
    );
  }

  if (!user) {
    return (
      <EmptyState title="User Not Found" description="The requested profile does not exist." />
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {error ? <ErrorState title="Operation Error" message={error} /> : null}
      {actionMessage ? (
        <div
          role="status"
          className="border-2 border-[#000000] border-l-8 border-l-[#000000] bg-[#F2F2F2] p-3.5 text-sm font-bold text-[#000000]"
        >
          {actionMessage}
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>{user.fullName}</CardTitle>
              <CardDescription>{user.email}</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="info">{user.role}</Badge>
              <Badge variant={user.isActive ? 'success' : 'urgent'}>
                {user.isActive ? 'Active' : 'Suspended'}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <div className="text-xs uppercase text-[var(--cl-text-muted)]">User ID</div>
            <div className="mt-1 font-mono text-xs">{user.id}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-[var(--cl-text-muted)]">Phone</div>
            <div className="mt-1">{user.phone ?? 'Not provided'}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-[var(--cl-text-muted)]">Created</div>
            <div className="mt-1">{new Date(user.createdAt).toLocaleString()}</div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Role Governance</CardTitle>
            <CardDescription>
              {isSelf
                ? 'Self-role modification is blocked to prevent accidental administrator lockout.'
                : 'Change user authorization role with mandatory audit trail.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select
              label="Assigned Role"
              value={selectedRole}
              disabled={isSelf}
              onChange={(e) => setSelectedRole(e.target.value as UserRole)}
              options={[
                { value: 'citizen', label: 'citizen' },
                { value: 'department_officer', label: 'department_officer' },
                { value: 'administrator', label: 'administrator' },
              ]}
            />
            <Button
              disabled={isSelf || selectedRole === user.role}
              onClick={() => setConfirmRoleOpen(true)}
            >
              Update Role
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Account Activation & Suspension</CardTitle>
            <CardDescription>
              {isSelf
                ? 'Administrators cannot suspend their own account.'
                : 'Suspended accounts are rejected on all protected routes and APIs.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-[var(--cl-text-muted)]">
              Current state: <strong>{user.isActive ? 'Active' : 'Suspended'}</strong>
            </p>
            <Button
              variant={user.isActive ? 'danger' : 'primary'}
              disabled={isSelf}
              onClick={() => setConfirmStatusOpen(true)}
            >
              {user.isActive ? 'Suspend Account' : 'Reactivate Account'}
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Department Assignments</CardTitle>
          <CardDescription>
            Assign this user to one or more municipal departments. Citizens are automatically
            promoted to <code className="font-mono">department_officer</code> upon assignment.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Select
              label="Department"
              value={assignDeptId}
              onChange={(e) => setAssignDeptId(e.target.value)}
              options={DEPARTMENT_SEED_DATA.map((d) => ({
                value: d.id,
                label: `${d.name} (${d.code})`,
              }))}
            />
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={assignPrimary}
                  onChange={(e) => setAssignPrimary(e.target.checked)}
                />
                <span>Set as primary department</span>
              </label>
            </div>
            <div className="flex items-end">
              <Button isLoading={submitting} onClick={() => void handleAssignDepartment()}>
                Assign Department
              </Button>
            </div>
          </div>

          {memberships.length === 0 ? (
            <EmptyState
              title="No Department Assignments"
              description="This account has no department memberships."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Department</TableHead>
                  <TableHead>Primary</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {memberships.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      {m.departmentName} ({m.departmentCode})
                    </TableCell>
                    <TableCell>{m.isPrimary ? 'Yes' : 'No'}</TableCell>
                    <TableCell>
                      <Badge variant={m.isActive ? 'success' : 'neutral'}>
                        {m.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant={m.isActive ? 'outline' : 'secondary'}
                        disabled={submitting}
                        onClick={() => void handleToggleAssignment(m.id, !m.isActive)}
                      >
                        {m.isActive ? 'Deactivate' : 'Reactivate'}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Security Events</CardTitle>
          </CardHeader>
          <CardContent>
            {securityEvents.length === 0 ? (
              <p className="text-sm text-[var(--cl-text-muted)]">No security events recorded.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {securityEvents.map((ev) => (
                    <TableRow key={ev.id}>
                      <TableCell className="font-mono text-xs">{ev.eventType}</TableCell>
                      <TableCell className="text-xs">
                        {new Date(ev.createdAt).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Admin Audit Trail</CardTitle>
          </CardHeader>
          <CardContent>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-[var(--cl-text-muted)]">No admin actions recorded.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Action</TableHead>
                    <TableHead>When</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-mono text-xs">{log.action}</TableCell>
                      <TableCell className="text-xs">
                        {new Date(log.createdAt).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={confirmRoleOpen}
        onClose={() => setConfirmRoleOpen(false)}
        title="Confirm Role Change"
        description={`Change ${user.email} from ${user.role} to ${selectedRole}?`}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmRoleOpen(false)}>
              Cancel
            </Button>
            <Button isLoading={submitting} onClick={() => void handleConfirmRole()}>
              Confirm Role Update
            </Button>
          </>
        }
      >
        <Textarea
          label="Audit Reason (optional)"
          placeholder="Document why this role change is being performed..."
          value={roleReason}
          onChange={(e) => setRoleReason(e.target.value)}
        />
      </Dialog>

      <Dialog
        open={confirmStatusOpen}
        onClose={() => setConfirmStatusOpen(false)}
        title={user.isActive ? 'Confirm Account Suspension' : 'Confirm Account Reactivation'}
        description={`This action will ${user.isActive ? 'immediately revoke access for' : 'restore access for'} ${user.email}.`}
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmStatusOpen(false)}>
              Cancel
            </Button>
            <Button
              variant={user.isActive ? 'danger' : 'primary'}
              isLoading={submitting}
              onClick={() => void handleConfirmStatus()}
            >
              Confirm
            </Button>
          </>
        }
      >
        <Textarea
          label="Mandatory Audit Reason"
          placeholder="Provide an operational or security reason..."
          value={statusReason}
          onChange={(e) => setStatusReason(e.target.value)}
          required
        />
      </Dialog>
    </div>
  );
}

export function AdminDepartmentsView() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [departments, setDepartments] = useState<AdminDepartmentOverview[]>([]);

  const reload = useCallback(async () => {
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const res = await client.listAdminDepartments();
      setDepartments(res.departments);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load departments.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const client = createApiClient({ baseUrl: window.location.origin });
    void client
      .listAdminDepartments()
      .then((res) => {
        if (!active) return;
        setDepartments(res.departments);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load departments.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingState label="Loading departments and officer rosters..." />;
  if (error) {
    return (
      <ErrorState
        title="Department Load Failed"
        message={error}
        onRetry={() => {
          setLoading(true);
          void reload();
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl grid gap-4 md:grid-cols-2">
      {departments.map(({ department, activeOfficerCount, officers }) => (
        <Card key={department.id}>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>{department.name}</CardTitle>
              <Badge variant="info">{department.code}</Badge>
            </div>
            <CardDescription>
              SLA: {department.slaTargetHours}h • Active Officers: {activeOfficerCount}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-[var(--cl-text-muted)]">{department.description}</p>
            {officers.length === 0 ? (
              <p className="text-xs text-[var(--cl-text-muted)]">No officers assigned yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {officers.map((officer) => (
                  <li
                    key={officer.assignmentId}
                    className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#000000] bg-[#F2F2F2] px-3 py-2.5 text-xs"
                  >
                    <span>
                      <strong>{officer.fullName}</strong> ({officer.email})
                    </span>
                    <Link
                      href={`/admin/users/${officer.userId}`}
                      className="cl-focusable font-mono text-xs font-black text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
                    >
                      Manage →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export function AdminOfficersView() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [officers, setOfficers] = useState<AdminUserSummary[]>([]);

  const reload = useCallback(async () => {
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const res = await client.listAdminUsers({ role: 'department_officer', pageSize: 50 });
      setOfficers(res.items);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load officers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const client = createApiClient({ baseUrl: window.location.origin });
    void client
      .listAdminUsers({ role: 'department_officer', pageSize: 50 })
      .then((res) => {
        if (!active) return;
        setOfficers(res.items);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load officers.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingState label="Loading department officers..." />;
  if (error) {
    return (
      <ErrorState
        title="Officer Load Failed"
        message={error}
        onRetry={() => {
          setLoading(true);
          void reload();
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Department Officer Roster</CardTitle>
          <CardDescription>
            To promote a citizen or reassign departments, open any user from{' '}
            <Link
              href="/admin/users"
              className="cl-focusable font-bold text-[#000000] underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
            >
              User Management
            </Link>
            .
          </CardDescription>
        </CardHeader>
        <CardContent>
          {officers.length === 0 ? (
            <EmptyState
              title="No Department Officers Yet"
              description="Assign a user to a department from User Management to authorize their officer dashboard."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Assigned Departments</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Manage</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {officers.map(({ user, departmentMemberships }) => (
                  <TableRow key={user.id}>
                    <TableCell className="font-medium">{user.fullName}</TableCell>
                    <TableCell className="font-mono text-xs">{user.email}</TableCell>
                    <TableCell>
                      {departmentMemberships.length === 0
                        ? 'Unassigned'
                        : departmentMemberships.map((m) => m.departmentName).join(', ')}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.isActive ? 'success' : 'urgent'}>
                        {user.isActive ? 'Active' : 'Suspended'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/admin/users/${user.id}`}
                        className="cl-focusable font-mono text-xs font-black text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
                      >
                        Manage →
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
