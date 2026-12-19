import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../src/context/AuthContext';
import { swissGeometry, swissPalette } from '../../src/theme/swiss';

export default function CitizenTabsLayout() {
  const { initializing, session, user } = useAuth();

  if (initializing) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={swissPalette.primary} />
      </View>
    );
  }

  if (!session || !user || !user.isActive) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: swissPalette.primary,
        tabBarInactiveTintColor: swissPalette.textSecondary,
        tabBarStyle: styles.tabBar,
        tabBarItemStyle: styles.tabItem,
        tabBarLabel: ({ focused, children }) => (
          <View style={[styles.labelWrap, focused && styles.labelWrapActive]}>
            <Text style={[styles.labelText, focused && styles.labelTextActive]}>{children}</Text>
          </View>
        ),
        tabBarIcon: () => null,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="submit" options={{ title: 'Report' }} />
      <Tabs.Screen name="complaints" options={{ title: 'Issues' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: swissPalette.background,
  },
  tabBar: {
    backgroundColor: swissPalette.surface,
    borderTopWidth: swissGeometry.borderStandard,
    borderTopColor: swissPalette.border,
    height: 62,
    paddingVertical: 6,
  },
  tabItem: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  labelWrap: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: swissGeometry.radiusPill,
  },
  labelWrapActive: {
    backgroundColor: swissPalette.softPurple,
  },
  labelText: {
    fontSize: 11,
    fontWeight: '600',
    color: swissPalette.textSecondary,
  },
  labelTextActive: {
    fontWeight: '700',
    color: swissPalette.primary,
  },
});
