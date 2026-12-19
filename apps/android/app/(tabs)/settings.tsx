import { InfoCard, ScreenShell } from '../../src/components/ScreenShell';
import { getAndroidEnv } from '../../src/config/env';

export default function AndroidSettingsScreen() {
  const envStatus = getAndroidEnv();

  return (
    <ScreenShell title="Settings" subtitle="Mobile client configuration and security">
      <InfoCard
        numberTag="Security"
        title="Bundle Security"
        description="Only public EXPO_PUBLIC_* variables are included in this mobile app. Service-role and Gemini keys stay strictly on the server."
      />
      <InfoCard
        numberTag="Environment"
        muted
        title="Environment Status"
        description={
          envStatus.configured
            ? `Supabase URL: ${envStatus.env.EXPO_PUBLIC_SUPABASE_URL}\nAPI URL: ${envStatus.env.EXPO_PUBLIC_API_URL}`
            : `Not configured: ${envStatus.issues.map((i) => i.key).join(', ')}`
        }
      />
    </ScreenShell>
  );
}
