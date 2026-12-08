'use client';

import { useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@civiclens/design-system';
import { createApiClient } from '@civiclens/api-client';
import { updateProfileInputSchema } from '@civiclens/validation';
import type { User, UserDepartmentMembership, UserSecurityEvent } from '@civiclens/types';

export function ProfileManager({
  initialUser,
  departmentMemberships,
  securityEvents,
}: {
  initialUser: User;
  departmentMemberships: UserDepartmentMembership[];
  securityEvents: UserSecurityEvent[];
}) {
  const [user, setUser] = useState<User>(initialUser);
  const [fullName, setFullName] = useState(initialUser.fullName);
  const [phone, setPhone] = useState(initialUser.phone ?? '');
  const [avatarUrl, setAvatarUrl] = useState(initialUser.avatarUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const payload = {
      fullName: fullName.trim(),
      phone: phone.trim() ? phone.trim() : null,
      avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
    };

    const parsed = updateProfileInputSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSaving(true);
    try {
      const apiClient = createApiClient({ baseUrl: window.location.origin });
      const res = await apiClient.updateProfile(parsed.data);
      setUser(res.user);
      setSuccessMessage('Profile details updated securely.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Identity & Authorization Summary</CardTitle>
              <CardDescription>
                Role, active status, and department authorizations are read-only and controlled by
                server administrators.
              </CardDescription>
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
            <div className="text-xs uppercase text-[var(--cl-text-muted)]">Email Address</div>
            <div className="mt-1 font-medium">{user.email}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-[var(--cl-text-muted)]">Account Created</div>
            <div className="mt-1 font-medium">{new Date(user.createdAt).toLocaleDateString()}</div>
          </div>
          <div>
            <div className="text-xs uppercase text-[var(--cl-text-muted)]">User ID</div>
            <div className="mt-1 truncate font-mono text-xs">{user.id}</div>
          </div>
        </CardContent>
      </Card>

      {user.role === 'department_officer' || departmentMemberships.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Assigned Departments</CardTitle>
            <CardDescription>
              Departments you are authorized to access in the Operations Dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {departmentMemberships.length === 0 ? (
              <p className="text-sm text-[var(--cl-text-muted)]">
                No active department assignments yet. Contact an administrator.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {departmentMemberships.map((m) => (
                  <Badge key={m.id} variant={m.isPrimary ? 'info' : 'neutral'}>
                    {m.departmentName} ({m.departmentCode}){m.isPrimary ? ' • Primary' : ''}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Editable Profile Information</CardTitle>
          <CardDescription>
            Updates are validated via Zod and executed through{' '}
            <code className="font-mono">PATCH /api/v1/profile</code>.
          </CardDescription>
        </CardHeader>
        <form onSubmit={(e) => void handleSave(e)}>
          <CardContent className="space-y-4">
            {errorMessage ? <ErrorState title="Update Failed" message={errorMessage} /> : null}
            {successMessage ? (
              <div
                role="status"
                className="rounded-md border border-[var(--cl-resolved)] bg-[var(--cl-resolved-bg)] p-3 text-sm text-[var(--cl-resolved-fg)]"
              >
                {successMessage}
              </div>
            ) : null}
            <Input
              label="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input
              label="Phone number"
              value={phone}
              placeholder="+91 98765 43210"
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label="Profile image URL"
              type="url"
              value={avatarUrl}
              placeholder="https://example.org/avatar.png"
              onChange={(e) => setAvatarUrl(e.target.value)}
            />
            <Button type="submit" isLoading={saving}>
              Save Profile Changes
            </Button>
          </CardContent>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Security Activity</CardTitle>
          <CardDescription>
            Audited authentication and profile events for your account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {securityEvents.length === 0 ? (
            <p className="text-sm text-[var(--cl-text-muted)]">No security events recorded yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Provider</TableHead>
                  <TableHead>Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {securityEvents.map((ev) => (
                  <TableRow key={ev.id}>
                    <TableCell className="font-mono text-xs">{ev.eventType}</TableCell>
                    <TableCell>{ev.provider ?? 'system'}</TableCell>
                    <TableCell>{new Date(ev.createdAt).toLocaleString()}</TableCell>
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
