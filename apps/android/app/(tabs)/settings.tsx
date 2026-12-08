import { InfoCard, ScreenShell } from '../../src/components/ScreenShell';
import { getAndroidEnv } from '../../src/config/env';

export default function AndroidSettingsScreen() {
  const envStatus = getAndroidEnv();

  return (
    <ScreenShell title="Settings" subtitle="Mobile client configuration & security boundaries">
      <InfoCard
        title="Bundle Security"
        description="Only EXPO_PUBLIC_* variables are exposed to this Android client. Service-role and Gemini keys are strictly excluded from the mobile bundle."
      />
      <InfoCard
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
