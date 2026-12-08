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
  SectionHeader,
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
    <div className="mx-auto max-w-5xl space-y-8">
      <SectionHeader
        number="01"
        title="Identity & Security Profile"
        subtitle="Role, active status, and department authorizations are controlled exclusively server-side."
        action={
          <div className="flex items-center gap-2">
            <Badge variant="info">{user.role}</Badge>
            <Badge variant={user.isActive ? 'success' : 'urgent'}>
              {user.isActive ? 'Active' : 'Suspended'}
            </Badge>
          </div>
        }
      />

      <Card pattern="grid">
        <CardHeader>
          <CardTitle>01 // Verified Account Record</CardTitle>
          <CardDescription>Immutable Supabase identity attributes</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 bg-[#FFFFFF] text-sm sm:grid-cols-3">
          <div className="border-2 border-[#000000] bg-[#F2F2F2] p-3.5">
            <div className="swiss-label text-[#000000]/75">Email Address</div>
            <div className="mt-1.5 font-mono text-xs font-bold break-all">{user.email}</div>
          </div>
          <div className="border-2 border-[#000000] bg-[#F2F2F2] p-3.5">
            <div className="swiss-label text-[#000000]/75">Account Created</div>
            <div className="mt-1.5 font-mono text-xs font-bold">
              {new Date(user.createdAt).toLocaleDateString()}
            </div>
          </div>
          <div className="border-2 border-[#000000] bg-[#F2F2F2] p-3.5">
            <div className="swiss-label text-[#000000]/75">User ID</div>
            <div className="mt-1.5 truncate font-mono text-xs font-bold">{user.id}</div>
          </div>
        </CardContent>
      </Card>

      {user.role === 'department_officer' || departmentMemberships.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>02 // Assigned Departments</CardTitle>
            <CardDescription>
              Departments you are authorized to access in Central Command.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {departmentMemberships.length === 0 ? (
              <p className="border-2 border-[#000000] bg-[#F2F2F2] p-3.5 text-sm font-medium">
                No active department assignments yet. Contact an administrator.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {departmentMemberships.map((m) => (
                  <Badge key={m.id} variant={m.isPrimary ? 'urgent' : 'neutral'}>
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
          <CardTitle>03 // Editable Profile Fields</CardTitle>
          <CardDescription>
            Validated via Zod and persisted via{' '}
            <code className="font-mono font-bold">PATCH /api/v1/profile</code>.
          </CardDescription>
        </CardHeader>
        <form onSubmit={(e) => void handleSave(e)}>
          <CardContent className="space-y-4">
            {errorMessage ? <ErrorState title="Update Failed" message={errorMessage} /> : null}
            {successMessage ? (
              <div
                role="status"
                className="border-2 border-[#000000] border-l-8 border-l-[#000000] bg-[#F2F2F2] p-3.5 text-sm font-bold text-[#000000]"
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
            <div className="grid gap-4 sm:grid-cols-2">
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
            </div>
            <Button type="submit" isLoading={saving}>
              Save Profile Changes
            </Button>
          </CardContent>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>04 // Security Audit Log</CardTitle>
          <CardDescription>
            Audited authentication and profile modification events for your account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {securityEvents.length === 0 ? (
            <p className="border-2 border-[#000000] bg-[#F2F2F2] p-4 text-sm font-medium">
              No security events recorded yet.
            </p>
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
                    <TableCell className="font-mono text-xs font-bold">{ev.eventType}</TableCell>
                    <TableCell className="font-mono text-xs uppercase">
                      {ev.provider ?? 'system'}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {new Date(ev.createdAt).toLocaleString()}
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
