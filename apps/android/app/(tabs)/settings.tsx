import { InfoCard, ScreenShell } from '../../src/components/ScreenShell';
import { getAndroidEnv } from '../../src/config/env';

export default function AndroidSettingsScreen() {
  const envStatus = getAndroidEnv();

  return (
    <ScreenShell
      sectionCode="CONFIG // 05"
      title="Settings"
      subtitle="Mobile client configuration & security boundaries"
    >
      <InfoCard
        numberTag="01 // BUNDLE BOUNDARY"
        title="Bundle Security"
        description="Only EXPO_PUBLIC_* variables are exposed to this Android client. Service-role and Gemini keys are strictly excluded from the mobile bundle."
      />
      <InfoCard
        numberTag="02 // RUNTIME ENV"
        muted
        title="Environment Status"
        description={
          envStatus.configured
            ? `SUPABASE URL: ${envStatus.env.EXPO_PUBLIC_SUPABASE_URL}\nAPI URL: ${envStatus.env.EXPO_PUBLIC_API_URL}`
            : `NOT CONFIGURED: ${envStatus.issues.map((i) => i.key).join(', ')}`
        }
      />
    </ScreenShell>
  );
}
