import type { Department } from '@civiclens/types';
import { AppApiError } from '@civiclens/shared';
import { createRequestSupabaseClient, withApiHandler } from '@/lib/api-handler';

export const dynamic = 'force-dynamic';

export const GET = withApiHandler(async () => {
  const supabase = await createRequestSupabaseClient();

  const { data, error } = await supabase
    .from('departments')
    .select(
      'id, category, slug, name, code, description, sla_target_hours, is_active, created_at, updated_at',
    )
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) {
    throw new AppApiError('SERVICE_UNAVAILABLE', `Unable to query departments: ${error.message}`);
  }

  const departments: Department[] = (data ?? []).map((row) => ({
    id: row.id,
    category: row.category,
    slug: row.slug,
    name: row.name,
    code: row.code,
    description: row.description,
    slaTargetHours: row.sla_target_hours,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return {
    data: {
      departments,
    },
  };
});
