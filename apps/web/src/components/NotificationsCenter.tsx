'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  LoadingState,
} from '@civiclens/design-system';
import { createApiClient } from '@civiclens/api-client';
import { createBrowserSupabaseClient } from '@civiclens/shared/supabase-browser';
import type { Notification, UserRole } from '@civiclens/types';

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function getComplaintHrefForRole(role: UserRole | null, complaintId: string): string {
  if (role === 'administrator') {
    return `/admin/complaints/${complaintId}`;
  }
  if (role === 'department_officer') {
    return `/dashboard/complaints/${complaintId}`;
  }
  return `/citizen/complaints/${complaintId}`;
}

export function NotificationsBellButton({
  portalHint = 'citizen',
}: {
  portalHint?: 'citizen' | 'command';
}) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(
    portalHint === 'command' ? 'department_officer' : 'citizen',
  );
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      const data = await client.listNotifications({ page: 1, pageSize: 20 });
      setItems(data.items);
      setUnreadCount(data.unreadCount);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const client = createApiClient({ baseUrl: window.location.origin });

    void Promise.all([
      client.getAuthMe().catch(() => null),
      client.listNotifications({ page: 1, pageSize: 20 }),
    ])
      .then(([me, feed]) => {
        if (!active) return;
        if (me) {
          setUserId(me.user.id);
          setRole(me.role);
        }
        setItems(feed.items);
        setUnreadCount(feed.unreadCount);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load notifications.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!userId) return;
    let channel: ReturnType<ReturnType<typeof createBrowserSupabaseClient>['channel']> | null =
      null;
    let supabase: ReturnType<typeof createBrowserSupabaseClient> | null = null;

    try {
      supabase = createBrowserSupabaseClient();
      channel = supabase
        .channel(`notifications:${userId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `recipient_id=eq.${userId}`,
          },
          () => {
            void loadNotifications();
          },
        )
        .subscribe();
    } catch {
      // Realtime optional if browser client initialization is unavailable in test mocks
    }

    return () => {
      if (supabase && channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [loadNotifications, userId]);

  const handleMarkRead = async (notificationId: string) => {
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.markNotificationRead(notificationId);
      setItems((prev) => prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update notification.');
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notifications read.');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        aria-label={`Notifications (${unreadCount} unread)`}
        onClick={() => {
          setOpen(true);
          void loadNotifications();
        }}
      >
        <span>Alerts</span>
        {unreadCount > 0 ? (
          <span className="ml-1.5 rounded-full bg-[var(--cl-urgent)] px-1.5 py-0.5 text-[10px] font-bold text-white">
            {unreadCount}
          </span>
        ) : null}
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Notifications Inbox"
        description="Real-time updates for complaint submissions, assignments, and status changes."
        footer={
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={unreadCount === 0}
              isLoading={markingAll}
              onClick={() => void handleMarkAllRead()}
            >
              Mark all read
            </Button>
            <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        }
      >
        <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
          {loading ? (
            <LoadingState label="Loading notifications..." />
          ) : error ? (
            <ErrorState title="Notification Error" message={error} />
          ) : items.length === 0 ? (
            <EmptyState
              title="No Notifications Yet"
              description="Updates on complaint submissions, assignments, and transitions will appear here."
            />
          ) : (
            items.map((n) => (
              <div
                key={n.id}
                className={`rounded-md border p-3 text-sm ${
                  n.isRead
                    ? 'border-[var(--cl-border)] bg-[var(--cl-surface)]'
                    : 'border-[var(--cl-primary)] bg-[var(--cl-surface-muted)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-[var(--cl-text)]">{n.title}</div>
                  {!n.isRead ? <Badge variant="info">Unread</Badge> : null}
                </div>
                <p className="mt-1 text-xs text-[var(--cl-text-muted)]">{n.body}</p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cl-text-muted)]">
                  <span>{formatTimestamp(n.createdAt)}</span>
                  <div className="flex items-center gap-2">
                    {n.complaintId ? (
                      <Link
                        href={getComplaintHrefForRole(role, n.complaintId)}
                        onClick={() => setOpen(false)}
                        className="font-medium text-[var(--cl-primary)] hover:underline"
                      >
                        Open complaint →
                      </Link>
                    ) : null}
                    {!n.isRead ? (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(n.id)}
                        className="font-medium text-[var(--cl-primary)] hover:underline"
                      >
                        Mark read
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </Dialog>
    </>
  );
}
