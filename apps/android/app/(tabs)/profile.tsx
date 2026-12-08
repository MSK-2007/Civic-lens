import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { updateProfileInputSchema } from '@civiclens/validation';
import {
  ErrorBanner,
  InfoCard,
  ScreenShell,
  SuccessBanner,
} from '../../src/components/ScreenShell';
import { useAuth } from '../../src/context/AuthContext';
import { getAndroidApiClient } from '../../src/lib/api';
import { swissStyles } from '../../src/theme/swiss';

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
    <ScreenShell
      sectionCode="PROFILE // 04"
      title="Profile"
      subtitle="Server-verified identity & role"
    >
      {errorMessage ? <ErrorBanner message={errorMessage} /> : null}
      {successMessage ? <SuccessBanner message={successMessage} /> : null}

      {user ? (
        <>
          <InfoCard
            numberTag="01 // IDENTITY"
            title={user.fullName}
            description={`EMAIL: ${user.email}\nROLE: ${role ?? user.role}\nSTATUS: ${user.isActive ? 'ACTIVE' : 'SUSPENDED'}\nCREATED: ${new Date(user.createdAt).toLocaleDateString()}`}
          />

          {departmentMemberships.length > 0 ? (
            <InfoCard
              numberTag="02 // DEPARTMENTS"
              muted
              title="Assigned Departments"
              description={departmentMemberships
                .map(
                  (m) =>
                    `${m.departmentName} (${m.departmentCode})${m.isPrimary ? ' [PRIMARY]' : ''}`,
                )
                .join('\n')}
            />
          ) : null}

          <InfoCard numberTag="03 // UPDATE" title="Update Permitted Fields">
            <View style={swissStyles.field}>
              <Text style={swissStyles.label}>Full Name</Text>
              <TextInput style={swissStyles.input} value={fullName} onChangeText={setFullName} />
            </View>
            <View style={swissStyles.field}>
              <Text style={swissStyles.label}>Phone</Text>
              <TextInput
                style={swissStyles.input}
                keyboardType="phone-pad"
                placeholder="+91 98765 43210"
                value={phone}
                onChangeText={setPhone}
              />
            </View>
            <View style={swissStyles.field}>
              <Text style={swissStyles.label}>Profile Image URL</Text>
              <TextInput
                style={swissStyles.input}
                autoCapitalize="none"
                placeholder="https://example.org/avatar.png"
                value={avatarUrl}
                onChangeText={setAvatarUrl}
              />
            </View>
            <Pressable
              style={[swissStyles.primaryButton, saving && swissStyles.buttonDisabled]}
              onPress={() => void handleSave()}
              disabled={saving}
            >
              <Text style={swissStyles.primaryButtonText}>
                {saving ? 'Saving...' : 'Save Profile →'}
              </Text>
            </Pressable>
          </InfoCard>
        </>
      ) : null}

      <Pressable style={swissStyles.redButton} onPress={() => void signOut()}>
        <Text style={swissStyles.redButtonText}>Sign Out</Text>
      </Pressable>
    </ScreenShell>
  );
}
