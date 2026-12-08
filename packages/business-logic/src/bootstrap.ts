export interface BootstrapAdminStore {
  countAdministrators: () => Promise<number>;
  findProfileByEmail: (
    email: string,
  ) => Promise<{ id: string; email: string; role: string } | null>;
  promoteFirstAdministrator: (
    userId: string,
    note: string,
  ) => Promise<{ id: string; email: string; role: string }>;
}

export interface BootstrapAdminResult {
  promotedUserId: string;
  email: string;
  role: string;
}

export class BootstrapRefusedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BootstrapRefusedError';
  }
}

export async function executeFirstAdminBootstrap(
  store: BootstrapAdminStore,
  params: { email: string; note?: string },
): Promise<BootstrapAdminResult> {
  const email = params.email.trim().toLowerCase();
  if (!email || !email.includes('@')) {
    throw new BootstrapRefusedError('A valid target user email is required for bootstrap.');
  }

  const existingAdmins = await store.countAdministrators();
  if (existingAdmins > 0) {
    throw new BootstrapRefusedError(
      'Bootstrap refused: an administrator account already exists in public.profiles.',
    );
  }

  const target = await store.findProfileByEmail(email);
  if (!target) {
    throw new BootstrapRefusedError(
      `Bootstrap refused: no registered profile found for ${email}. Register the account in Supabase Auth first.`,
    );
  }

  const promoted = await store.promoteFirstAdministrator(
    target.id,
    params.note?.trim() || 'One-time operator CLI bootstrap',
  );

  return {
    promotedUserId: promoted.id,
    email: promoted.email,
    role: promoted.role,
  };
}
