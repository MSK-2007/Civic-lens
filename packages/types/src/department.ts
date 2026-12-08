export const DEPARTMENT_CATEGORIES = [
  'roads_infrastructure',
  'waste_management',
  'water_drainage',
  'electricity_streetlights',
  'public_spaces_environment',
  'traffic_public_safety',
] as const;

export type DepartmentCategory = (typeof DEPARTMENT_CATEGORIES)[number];

export const DEPARTMENT_SLUGS = [
  'roads',
  'waste',
  'water',
  'electricity',
  'environment',
  'traffic',
] as const;

export type DepartmentSlug = (typeof DEPARTMENT_SLUGS)[number];

export interface Department {
  id: string;
  category: DepartmentCategory;
  slug: DepartmentSlug;
  name: string;
  code: string;
  description: string;
  slaTargetHours: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
