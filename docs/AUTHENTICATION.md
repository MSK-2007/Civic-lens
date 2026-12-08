# CivicLens Authentication Architecture

## 1. Authority & Identity Sharing

Both **CivicLens Web** (`apps/web`) and **CivicLens Android** (`apps/android`) authenticate against the same Supabase Auth project (`auth.users`) and resolve authorization from `public.profiles` and `public.user_departments`.

- Raw passwords are never stored or logged by CivicLens.
- `SUPABASE_SERVICE_ROLE_KEY` is restricted exclusively to server-side Next.js API routes and the operator bootstrap CLI (`tooling/scripts/bootstrap-admin.mjs`).

## 2. Supported Authentication Flows

1. **Citizen Registration (`/register` on Web, `/(auth)/register` on Android)**:
   - Validated by `registerInputSchema` (`fullName`, `email`, `password` meeting strong complexity policy, `confirmPassword`, optional `phone`, `acceptTerms: true`).
   - Strict schema rejects any client-supplied `role` field.
   - Database trigger `handle_new_user()` always provisions `profiles.role = 'citizen'`.
   - Detects duplicate email identities and supports resending verification emails (`/verify-email` or inline resend button).
2. **Email/Password Login (`/login` on Web, `/(auth)/login` on Android)**:
   - Calls `supabase.auth.signInWithPassword`.
   - Fetches authoritative role & active status from `GET /api/v1/auth/me`.
   - Suspended accounts (`is_active = false`) are signed out immediately and shown a suspension notice.
   - Web redirects dynamically by server-verified role: `citizen -> /citizen`, `department_officer -> /dashboard`, `administrator -> /admin`.
3. **Google OAuth**:
   - **Web**: Uses `supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: '<origin>/auth/callback' } })`. `/auth/callback` exchanges the PKCE/OAuth `code`, checks account active status, logs `auth.oauth_login`, and redirects by role (clamping open redirects via `sanitizeAuthRedirectPath`).
   - **Android**: Uses `expo-auth-session` (`makeRedirectUri({ scheme: 'civiclens', path: 'auth/callback' })`) + `expo-web-browser` (`openAuthSessionAsync`) via `performAndroidGoogleOAuth`, handles cancellation (`cancel`/`dismiss`/`access_denied`), exchanges `code` (or sets session tokens), and syncs `AuthProvider`.
4. **Password Recovery & Reset**:
   - `/forgot-password` (Web) and `/(auth)/forgot-password` (Android) invoke `supabase.auth.resetPasswordForEmail`.
   - Web `/auth/callback` verifies `type=recovery` `token_hash` or PKCE `code` and routes to `/reset-password`.
   - Android `app/auth/callback.tsx` routes `civiclens://auth/callback?type=recovery` or `next=reset-password` to `/(auth)/reset-password`.
   - `/reset-password` checks for an active recovery session, updates password via `supabase.auth.updateUser({ password })`, logs `auth.password_reset`, and signs out so the user signs in cleanly with the new credential.
5. **Session Persistence & Lifecycle**:
   - **Web**: Cookie-backed SSR via `@supabase/ssr` refreshed in `apps/web/src/middleware.ts`.
   - **Android**: Chunked `expo-secure-store` adapter (`createChunkedSecureStoreAdapter`) paired with a single `supabase.auth.onAuthStateChange` listener in `AuthProvider`.
