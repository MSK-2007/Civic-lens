import type { Department, DepartmentCategory, DepartmentSlug } from '@civiclens/types';

export type DepartmentSeedRecord = Omit<Department, 'createdAt' | 'updatedAt'>;

export const DEPARTMENT_SEED_DATA: readonly DepartmentSeedRecord[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    category: 'roads_infrastructure',
    slug: 'roads',
    name: 'Roads & Infrastructure',
    code: 'ROADS',
    description:
      'Potholes, damaged pavements, bridge structural hazards, sinkholes, and public roadway repairs.',
    slaTargetHours: 48,
    isActive: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    category: 'waste_management',
    slug: 'waste',
    name: 'Waste Management',
    code: 'WASTE',
    description:
      'Uncollected solid waste, overflowing community bins, illegal dumping, and sanitation hazards.',
    slaTargetHours: 24,
    isActive: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    category: 'water_drainage',
    slug: 'water',
    name: 'Water & Drainage',
    code: 'WATER',
    description:
      'Burst water mains, sewage overflows, blocked storm drains, waterlogging, and supply outages.',
    slaTargetHours: 12,
    isActive: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    category: 'electricity_streetlights',
    slug: 'electricity',
    name: 'Electricity & Streetlights',
    code: 'ELEC',
    description:
      'Non-functional streetlights, exposed municipal wiring, transformer faults, and public power hazards.',
    slaTargetHours: 18,
    isActive: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000005',
    category: 'public_spaces_environment',
    slug: 'environment',
    name: 'Public Spaces & Environment',
    code: 'ENV',
    description:
      'Parks maintenance, fallen trees, air/noise pollution hotspots, and public green-space upkeep.',
    slaTargetHours: 72,
    isActive: true,
  },
  {
    id: '10000000-0000-4000-8000-000000000006',
    category: 'traffic_public_safety',
    slug: 'traffic',
    name: 'Traffic & Public Safety',
    code: 'TRAF',
    description:
      'Faulty traffic signals, missing road signage, dangerous intersections, and pedestrian crossing hazards.',
    slaTargetHours: 8,
    isActive: true,
  },
] as const;

export function getDepartmentBySlug(slug: DepartmentSlug): DepartmentSeedRecord | undefined {
  return DEPARTMENT_SEED_DATA.find((dept) => dept.slug === slug);
}

export function getDepartmentByCategory(
  category: DepartmentCategory,
): DepartmentSeedRecord | undefined {
  return DEPARTMENT_SEED_DATA.find((dept) => dept.category === category);
}

export function getDepartmentById(id: string): DepartmentSeedRecord | undefined {
  return DEPARTMENT_SEED_DATA.find((dept) => dept.id === id);
}
