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
    async function init() {
      try {
        const client = createApiClient({ baseUrl: window.location.origin });
        const me = await client.getAuthMe();
        if (!active) return;
        setUserId(me.user.id);
        setRole(me.user.role);
      } catch {
        // Non-blocking fallback.
      }
      if (active) {
        await loadNotifications();
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let channel: ReturnType<ReturnType<typeof createBrowserSupabaseClient>['channel']> | null =
      null;
    try {
      const supabase = createBrowserSupabaseClient();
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
            if (!cancelled) {
              void loadNotifications();
            }
          },
        )
        .subscribe();

      return () => {
        cancelled = true;
        if (channel) {
          void supabase.removeChannel(channel);
        }
      };
    } catch {
      return undefined;
    }
  }, [userId, loadNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.markNotificationRead(id);
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark notification as read.');
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      const client = createApiClient({ baseUrl: window.location.origin });
      await client.markAllNotificationsRead();
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark all read.');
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
          <span className="rounded-full bg-[#6C4CF1] px-2 py-0.5 text-[11px] font-bold text-white">
            {unreadCount}
          </span>
        ) : (
          <span className="rounded-full bg-[#F7F8FC] px-2 py-0.5 text-[11px] font-semibold text-[#73788C]">
            0
          </span>
        )}
      </Button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Notifications Inbox"
        description="Real-time updates for complaint submissions, assignments, and status transitions."
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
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
                className={`rounded-xl border p-3.5 text-sm transition-colors ${
                  n.isRead ? 'border-[#E8EAF2] bg-white' : 'border-[#D9cffc] bg-[#EEE9FF]/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-bold text-[#20243A]">{n.title}</div>
                  {!n.isRead ? <Badge variant="purple">Unread</Badge> : null}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#73788C]">{n.body}</p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8EAF2] pt-2 text-xs text-[#73788C]">
                  <span>{formatTimestamp(n.createdAt)}</span>
                  <div className="flex items-center gap-3">
                    {n.complaintId ? (
                      <Link
                        href={getComplaintHrefForRole(role, n.complaintId)}
                        onClick={() => setOpen(false)}
                        className="font-semibold text-[#6C4CF1] hover:underline"
                      >
                        Open complaint →
                      </Link>
                    ) : null}
                    {!n.isRead ? (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(n.id)}
                        className="cursor-pointer font-semibold text-[#20243A] hover:text-[#6C4CF1]"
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
