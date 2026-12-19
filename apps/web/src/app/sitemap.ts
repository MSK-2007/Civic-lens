import type { MetadataRoute } from 'next';
import { PRODUCTION_SITE_URL } from '@/lib/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${PRODUCTION_SITE_URL}/`,
      lastModified: new Date('2026-12-19T00:00:00.000Z'),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${PRODUCTION_SITE_URL}/about`,
      lastModified: new Date('2026-12-19T00:00:00.000Z'),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ];
}
