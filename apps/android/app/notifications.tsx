import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Notification } from '@civiclens/types';
import { ErrorBanner, InfoCard, ScreenShell } from '../src/components/ScreenShell';
import { useAuth } from '../src/context/AuthContext';
import { getAndroidApiClient } from '../src/lib/api';
import { getAndroidSupabaseClient } from '../src/lib/supabase';

export default function NotificationsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const api = getAndroidApiClient();
      const feed = await api.listNotifications({ page: 1, pageSize: 25 });
      setItems(feed.items);
      setUnreadCount(feed.unreadCount);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!user?.id) return;
    const supabase = getAndroidSupabaseClient();
    const channel = supabase
      .channel(`android-notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
          filter: `recipient_id=eq.${user.id}`,
        },
        () => void loadNotifications(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadNotifications, user?.id]);

  const handleMarkRead = async (notificationId: string) => {
    try {
      const api = getAndroidApiClient();
      await api.markNotificationRead(notificationId);
      setItems((prev) => prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n)));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update notification.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const api = getAndroidApiClient();
      await api.markAllNotificationsRead();
      setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notifications read.');
    }
  };

  return (
    <ScreenShell
      title="Notifications"
      subtitle={`${unreadCount} unread alert(s) • Live Realtime inbox`}
    >
      <View style={styles.topActions}>
        <Pressable onPress={() => router.back()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>← Back</Text>
        </Pressable>
        <Pressable
          onPress={() => void handleMarkAllRead()}
          disabled={unreadCount === 0}
          style={[styles.secondaryBtn, unreadCount === 0 && styles.disabled]}
        >
          <Text style={styles.secondaryBtnText}>Mark All Read</Text>
        </Pressable>
      </View>

      {error ? <ErrorBanner message={error} /> : null}

      {loading ? (
        <ActivityIndicator size="large" color="#1D4ED8" />
      ) : items.length === 0 ? (
        <InfoCard
          title="No Notifications Yet"
          description="Submissions, assignments, and status changes will appear here automatically."
        />
      ) : (
        <View style={styles.list}>
          {items.map((n) => (
            <View key={n.id} style={[styles.card, !n.isRead && styles.cardUnread]}>
              <Text style={styles.title}>{n.title}</Text>
              <Text style={styles.body}>{n.body}</Text>
              <View style={styles.footer}>
                <Text style={styles.date}>{new Date(n.createdAt).toLocaleString()}</Text>
                <View style={styles.links}>
                  {n.complaintId ? (
                    <Pressable onPress={() => router.push(`/complaints/${n.complaintId}`)}>
                      <Text style={styles.linkText}>Open →</Text>
                    </Pressable>
                  ) : null}
                  {!n.isRead ? (
                    <Pressable onPress={() => void handleMarkRead(n.id)}>
                      <Text style={styles.linkText}>Mark read</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  topActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
  },
  disabled: { opacity: 0.45 },
  secondaryBtnText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  list: { gap: 10, paddingBottom: 24 },
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  cardUnread: { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
  title: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  body: { fontSize: 13, color: '#334155' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  date: { fontSize: 11, color: '#64748B' },
  links: { flexDirection: 'row', gap: 14 },
  linkText: { fontSize: 12, fontWeight: '600', color: '#1D4ED8' },
});
