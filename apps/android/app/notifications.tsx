import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Notification } from '@civiclens/types';
import { ErrorBanner, InfoCard, ScreenShell } from '../src/components/ScreenShell';
import { getAndroidApiClient } from '../src/lib/api';
import { swissGeometry, swissPalette, swissStyles } from '../src/theme/swiss';

export default function NotificationsScreen() {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const api = getAndroidApiClient();
      const res = await api.listNotifications({ page: 1, pageSize: 30 });
      setItems(res.items);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      const api = getAndroidApiClient();
      await api.markNotificationRead(id);
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark notification read.');
    }
  };

  const handleMarkAll = async () => {
    try {
      const api = getAndroidApiClient();
      await api.markAllNotificationsRead();
      await loadNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark all read.');
    }
  };

  return (
    <ScreenShell
      sectionCode="ALERTS // FEED"
      title="Notifications"
      subtitle={`${unreadCount} UNREAD UPDATES`}
    >
      <View style={styles.topActions}>
        <Pressable onPress={() => router.back()} style={swissStyles.secondaryButton}>
          <Text style={swissStyles.secondaryButtonText}>← Back</Text>
        </Pressable>
        <Pressable
          onPress={() => void handleMarkAll()}
          disabled={unreadCount === 0}
          style={[swissStyles.primaryButton, unreadCount === 0 && swissStyles.buttonDisabled]}
        >
          <Text style={swissStyles.primaryButtonText}>Mark All Read</Text>
        </Pressable>
      </View>

      {error ? <ErrorBanner message={error} /> : null}

      {loading ? (
        <ActivityIndicator size="large" color={swissPalette.red} />
      ) : items.length === 0 ? (
        <InfoCard
          numberTag="00 // EMPTY"
          muted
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
                      <Text style={swissStyles.linkSmall}>Open →</Text>
                    </Pressable>
                  ) : null}
                  {!n.isRead ? (
                    <Pressable onPress={() => void handleMarkRead(n.id)}>
                      <Text style={swissStyles.linkSmall}>Mark read</Text>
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
  list: { gap: 10, paddingBottom: 24 },
  card: {
    backgroundColor: swissPalette.white,
    borderWidth: swissGeometry.borderStandard,
    borderColor: swissPalette.black,
    borderRadius: 0,
    padding: 14,
    gap: 6,
  },
  cardUnread: {
    borderLeftWidth: 8,
    borderLeftColor: swissPalette.red,
    backgroundColor: swissPalette.muted,
  },
  title: {
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
    color: swissPalette.black,
  },
  body: { fontSize: 13, color: swissPalette.black, opacity: 0.85 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: swissPalette.black,
    paddingTop: 6,
  },
  date: { fontSize: 10, fontWeight: '700', color: swissPalette.black, opacity: 0.7 },
  links: { flexDirection: 'row', gap: 14 },
});
