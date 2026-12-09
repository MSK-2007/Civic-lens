# CivicLens Environment Configuration

CivicLens uses **one centralized root `.env` file** (`C:\Manish\Civic Lens\.env`) and **one root template** (`.env.example`) for the entire monorepo. Never create separate `.env` or `.env.local` files inside `apps/web` or `apps/android`.

## 1. Local Setup (Exact Process)

1. Copy `.env.example` to `.env` in the project root:
   ```bash
   cp .env.example .env
   ```
2. Fill in the actual credentials in root `.env` (replace all `your-*` placeholders).
3. Run the project from the repository root (`pnpm dev`, `pnpm dev:web`, `pnpm dev:android`, `pnpm build`, `pnpm test`).
4. **Never commit `.env`** (enforced by `.gitignore`).

## 2. How Root `.env` Is Loaded Across the Monorepo

All applications and tooling share [load-root-env.cjs](file:///c:/Manish/Civic%20Lens/tooling/scripts/load-root-env.cjs), which loads `<repoRoot>/.env` without overriding variables already supplied by CI, Vercel, EAS, or the OS shell:

- **Web (`apps/web`)**: Loaded in `apps/web/next.config.ts` (covers `next dev`, `next build`, and `next start`) and `apps/web/playwright.config.ts`.
- **Android (`apps/android`)**: Loaded in `apps/android/app.config.ts`, `apps/android/metro.config.js`, and `apps/android/babel.config.js`.
- **Tests (`vitest.config.ts`) & Operator CLI (`tooling/scripts/bootstrap-admin.mjs`)**: Loaded directly from the repository root.

## 3. Environment Variables Reference

| Variable                        | Section              | Required | Scope                    | Consumed By                                                                                                                                                                                        |
| ------------------------------- | -------------------- | -------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`           | Shared App           | Yes      | Public (Web)             | `apps/web`, `packages/validation`, Playwright                                                                                                                                                      |
| `EXPO_PUBLIC_API_URL`           | Shared App           | Yes      | Public (Android)         | `apps/android`, `packages/validation`, `packages/api-client`                                                                                                                                       |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase Public      | Yes      | Public (Web)             | `apps/web`, `packages/shared`, `packages/validation`, `bootstrap-admin.mjs`                                                                                                                        |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase Public      | Yes      | Public (Web)             | `apps/web`, `packages/shared`, `packages/validation`                                                                                                                                               |
| `EXPO_PUBLIC_SUPABASE_URL`      | Supabase Public      | Yes      | Public (Android)         | `apps/android`, `packages/shared/supabase-native`, `packages/validation`                                                                                                                           |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase Public      | Yes      | Public (Android)         | `apps/android`, `packages/shared/supabase-native`, `packages/validation`                                                                                                                           |
| `SUPABASE_SERVICE_ROLE_KEY`     | Supabase Server-Only | Yes      | **SECRET (Server-Only)** | `apps/web` API routes, `packages/shared/supabase-server`, `bootstrap-admin.mjs`                                                                                                                    |
| `GEMINI_API_KEY`                | Gemini AI            | Phase 05 | **SECRET (Server-Only)** | `apps/web` API routes, `packages/shared/ai`, `packages/validation`                                                                                                                                 |
| `GEMINI_MODEL`                  | Gemini AI            | Optional | Server-Only              | `apps/web`, `packages/shared/ai`, `packages/validation` (default `gemini-2.5-flash`)                                                                                                               |
| `GEMINI_EMBEDDING_MODEL`        | Gemini AI            | Optional | Server-Only              | `apps/web`, `packages/shared/ai`, `packages/validation` (default `gemini-embedding-001`, `768` dims via MRL + L2 normalization; legacy `text-embedding-004` is retired `404` on Gemini API v1beta) |

## 4. Google OAuth Configuration

Google OAuth uses Supabase Auth (`signInWithOAuth({ provider: 'google' })`), so Google Client ID and Client Secret are configured in **Supabase Dashboard -> Authentication -> Providers -> Google**, not inside `.env`:

1. Create a Google OAuth 2.0 Web Client in Google Cloud Console with Authorized Redirect URI `https://<your-project-ref>.supabase.co/auth/v1/callback`.
2. Add the Client ID and Secret in Supabase Dashboard -> Authentication -> Providers -> Google.
3. Add redirect URLs in Supabase Dashboard -> Authentication -> URL Configuration:
   - `http://localhost:3000/auth/callback`
   - `https://<your-production-domain>/auth/callback`
   - `civiclens://auth/callback`

## 5. Validation & Secret Hygiene

- Validators live in `packages/validation/src/env.ts` (`validatePublicWebEnv`, `validateServerEnv`, `validateExpoEnv`).
- Placeholder strings (`your-*`, `placeholder*`) are rejected with `EnvValidationError` listing only variable **names** (never values).
- `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` are never prefixed with `NEXT_PUBLIC_` or `EXPO_PUBLIC_` and never bundled into Web client assets or the Android app.
- In production, configure `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` strictly as encrypted server-only variables in Vercel, and configure only `EXPO_PUBLIC_*` variables in EAS Build profiles.
