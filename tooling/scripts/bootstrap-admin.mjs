import { createRequire } from 'node:module';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const require = createRequire(import.meta.url);
const { loadRootEnv } = require('./load-root-env.cjs');

function parseArgs(argv) {
  let email = '';
  let note = 'One-time operator CLI bootstrap';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--email' && argv[i + 1]) {
      email = argv[i + 1];
      i++;
    } else if (argv[i] === '--note' && argv[i + 1]) {
      note = argv[i + 1];
      i++;
    }
  }
  return { email, note };
}

async function main() {
  loadRootEnv(path.resolve(process.cwd()));
  const { email, note } = parseArgs(process.argv.slice(2));

  if (!email) {
    console.error('Usage: pnpm bootstrap:admin -- --email <registered-user-email> [--note "..."]');
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      'Missing required server environment variables: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
    );
    process.exit(1);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { count, error: countErr } = await admin
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'administrator');

  if (countErr) {
    console.error(`Failed to check existing administrators: ${countErr.message}`);
    process.exit(1);
  }

  if ((count ?? 0) > 0) {
    console.error('Bootstrap refused: an administrator account already exists.');
    process.exit(1);
  }

  const normalizedEmail = email.trim().toLowerCase();
  const { data: profile, error: lookupErr } = await admin
    .from('profiles')
    .select('id, email, role')
    .ilike('email', normalizedEmail)
    .maybeSingle();

  if (lookupErr || !profile) {
    console.error(
      `Bootstrap refused: no registered profile found for ${normalizedEmail}. Sign up via Supabase Auth first.`,
    );
    process.exit(1);
  }

  const { data: promoted, error: rpcErr } = await admin.rpc('bootstrap_first_administrator', {
    target_user_id: profile.id,
    bootstrap_note: note,
  });

  if (rpcErr || !promoted) {
    console.error(`Bootstrap failed: ${rpcErr?.message ?? 'Unknown error'}`);
    process.exit(1);
  }

  console.info(
    JSON.stringify({
      status: 'bootstrapped',
      userId: promoted.id,
      email: promoted.email,
      role: promoted.role,
    }),
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Bootstrap CLI failed');
  process.exit(1);
});
