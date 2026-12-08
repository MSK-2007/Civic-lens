import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { updateProfileInputSchema } from '@civiclens/validation';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { useAuth } from '../../src/context/AuthContext';
import { getAndroidApiClient } from '../../src/lib/api';

export default function ProfileScreen() {
  const { user, role, departmentMemberships, refreshProfile, signOut } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSave = async () => {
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
      const apiClient = getAndroidApiClient();
      await apiClient.updateProfile(parsed.data);
      await refreshProfile();
      setSuccessMessage('Profile updated securely.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenShell title="Profile" subtitle="Server-verified identity & role">
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {successMessage ? <SuccessBanner message={successMessage} /> : null}

      {user ? (
        <>
          <InfoCard
            title={user.fullName}
            description={`Email: ${user.email}\nRole: ${role ?? user.role}\nAccount Status: ${user.isActive ? 'Active' : 'Suspended'}\nCreated: ${new Date(user.createdAt).toLocaleDateString()}`}
          />

          {departmentMemberships.length > 0 ? (
            <InfoCard
              title="Assigned Departments"
              description={departmentMemberships
                .map(
                  (m) =>
                    `${m.departmentName} (${m.departmentCode})${m.isPrimary ? ' [Primary]' : ''}`,
                )
                .join('\n')}
            />
          ) : null}

          <InfoCard title="Update Permitted Fields">
            <View style={styles.field}>
              <Text style={styles.label}>Full Name</Text>
              <TextInput style={styles.input} value={fullName} onChangeText={setFullName} />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Phone</Text>
              <TextInput
                style={styles.input}
                keyboardType="phone-pad"
                placeholder="+91 98765 43210"
                value={phone}
                onChangeText={setPhone}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Profile Image URL</Text>
              <TextInput
                style={styles.input}
                autoCapitalize="none"
                placeholder="https://example.org/avatar.png"
                value={avatarUrl}
                onChangeText={setAvatarUrl}
              />
            </View>
            <Pressable
              style={[styles.button, saving && styles.buttonDisabled]}
              onPress={() => void handleSave()}
              disabled={saving}
            >
              <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Save Profile'}</Text>
            </Pressable>
          </InfoCard>
        </>
      ) : null}

      <Pressable style={styles.logoutButton} onPress={() => void signOut()}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </Pressable>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    backgroundColor: '#FFFFFF',
  },
  button: {
    marginTop: 8,
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  logoutButton: {
    borderWidth: 1,
    borderColor: '#DC2626',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
  },
  logoutText: {
    color: '#991B1B',
    fontWeight: '700',
    fontSize: 15,
  },
});
