import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useAuth } from '../../src/context/AuthContext';
import { swissGeometry, swissPalette } from '../../src/theme/swiss';

export default function CitizenTabsLayout() {
  const { initializing, session, user } = useAuth();

  if (initializing) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={swissPalette.red} />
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
        tabBarActiveTintColor: swissPalette.black,
        tabBarInactiveTintColor: swissPalette.black,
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
      <Tabs.Screen name="settings" options={{ title: 'Config' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: swissPalette.white,
  },
  tabBar: {
    backgroundColor: swissPalette.white,
    borderTopWidth: swissGeometry.borderHeavy,
    borderTopColor: swissPalette.black,
    height: 60,
    paddingVertical: 4,
  },
  tabItem: {
    justifyContent: 'center',
    alignItems: 'center',
    borderRightWidth: 1,
    borderRightColor: swissPalette.black,
  },
  labelWrap: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  labelWrapActive: {
    backgroundColor: swissPalette.black,
    borderColor: swissPalette.red,
  },
  labelText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: swissPalette.black,
  },
  labelTextActive: {
    color: swissPalette.white,
  },
});
