-- =============================================================================
-- CivicLens Phase 01: Authoritative Six-Department Seed Data
-- Safe & idempotent: uses stable UUIDs matching @civiclens/business-logic.
-- =============================================================================

INSERT INTO public.departments (
  id,
  category,
  slug,
  name,
  code,
  description,
  sla_target_hours,
  is_active
)
VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    'roads_infrastructure',
    'roads',
    'Roads & Infrastructure',
    'ROADS',
    'Potholes, damaged pavements, bridge structural hazards, sinkholes, and public roadway repairs.',
    48,
    true
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    'waste_management',
    'waste',
    'Waste Management',
    'WASTE',
    'Uncollected solid waste, overflowing community bins, illegal dumping, and sanitation hazards.',
    24,
    true
  ),
  (
    '10000000-0000-4000-8000-000000000003',
    'water_drainage',
    'water',
    'Water & Drainage',
    'WATER',
    'Burst water mains, sewage overflows, blocked storm drains, waterlogging, and supply outages.',
    12,
    true
  ),
  (
    '10000000-0000-4000-8000-000000000004',
    'electricity_streetlights',
    'electricity',
    'Electricity & Streetlights',
    'ELEC',
    'Non-functional streetlights, exposed municipal wiring, transformer faults, and public power hazards.',
    18,
    true
  ),
  (
    '10000000-0000-4000-8000-000000000005',
    'public_spaces_environment',
    'environment',
    'Public Spaces & Environment',
    'ENV',
    'Parks maintenance, fallen trees, air/noise pollution hotspots, and public green-space upkeep.',
    72,
    true
  ),
  (
    '10000000-0000-4000-8000-000000000006',
    'traffic_public_safety',
    'traffic',
    'Traffic & Public Safety',
    'TRAF',
    'Faulty traffic signals, missing road signage, dangerous intersections, and pedestrian crossing hazards.',
    8,
    true
  )
ON CONFLICT (id) DO UPDATE
SET
  category = EXCLUDED.category,
  slug = EXCLUDED.slug,
  name = EXCLUDED.name,
  code = EXCLUDED.code,
  description = EXCLUDED.description,
  sla_target_hours = EXCLUDED.sla_target_hours,
  is_active = EXCLUDED.is_active,
  updated_at = now();
