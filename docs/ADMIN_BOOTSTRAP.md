# CivicLens Administrator Bootstrap Procedure

## 1. Security Principles

- CivicLens **never** creates an administrator via a public registration route or hardcoded credentials in Git.
- The first administrator is provisioned via a controlled, one-time operator CLI (`tooling/scripts/bootstrap-admin.mjs`) backed by an atomic PostgreSQL function (`public.bootstrap_first_administrator`).
- If an administrator already exists (`count(*) WHERE role = 'administrator' > 0`), both the CLI and the database function refuse to promote another account.

## 2. Prerequisites

1. Apply database migrations (`20261208000100_init_foundation.sql` and `20261208000200_phase02_auth_rbac_audit.sql`) and seed (`0001_departments.sql`).
2. Configure root `.env` with valid `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
3. Have the designated operator register and verify a standard user account through `/register` (or Supabase Auth). This ensures their `auth.users` and `public.profiles` records exist without storing credentials in source control.

## 3. Running One-Time Bootstrap

```bash
pnpm bootstrap:admin -- --email admin-operator@your-municipality.gov --note "Initial municipal admin provisioning"
```

## 4. What Happens Atomically

1. The CLI verifies `SUPABASE_SERVICE_ROLE_KEY` is present and checks that zero `administrator` profiles currently exist.
2. It looks up the registered profile by email.
3. It executes `public.bootstrap_first_administrator(target_user_id, bootstrap_note)` which:
   - Acquires a `SHARE ROW EXCLUSIVE` table lock on `public.profiles`.
   - Re-verifies `existing_admin_count = 0` inside the transaction.
   - Promotes `role = 'administrator'` and `is_active = true`.
   - Inserts an immutable `admin.bootstrap` record into `public.admin_audit_logs` and `admin.bootstrap_promoted` into `public.user_security_events`.
4. Subsequent administrators must be promoted explicitly by an existing administrator through `/admin/users/[id]` (`PATCH /api/v1/admin/users/[id]/role`), which is also audited.
