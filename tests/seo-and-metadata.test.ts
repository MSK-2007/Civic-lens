import { describe, expect, it } from 'vitest';
import {
  buildPublicJsonLdGraph,
  createPrivateRouteMetadata,
  GLOBAL_METADATA,
  NOINDEX_ROBOTS,
  PRIVATE_NOINDEX_PATHS,
  PRODUCTION_SITE_URL,
  ROOT_VIEWPORT,
  SITE_DESCRIPTION,
  SITE_TITLE,
} from '../apps/web/src/lib/seo';
import robots from '../apps/web/src/app/robots';
import sitemap from '../apps/web/src/app/sitemap';
import OpenGraphImage, {
  alt as ogAlt,
  contentType as ogContentType,
  size as ogSize,
} from '../apps/web/src/app/opengraph-image';
import Icon, { size as iconSize } from '../apps/web/src/app/icon';
import AppleIcon, { size as appleIconSize } from '../apps/web/src/app/apple-icon';
import { metadata as homeMetadata } from '../apps/web/src/app/page';
import { metadata as loginMetadata } from '../apps/web/src/app/login/page';
import { metadata as citizenLayoutMetadata } from '../apps/web/src/app/citizen/layout';
import { metadata as dashboardLayoutMetadata } from '../apps/web/src/app/dashboard/layout';
import { metadata as adminLayoutMetadata } from '../apps/web/src/app/admin/layout';

describe('CivicLens SEO, Indexing, Structured Data & OpenGraph Suite', () => {
  it('configures global metadata, canonical base, en_IN locale, Twitter card, and Swiss viewport', () => {
    expect(GLOBAL_METADATA.metadataBase?.toString()).toBe(`${PRODUCTION_SITE_URL}/`);
    expect(GLOBAL_METADATA.title).toEqual({
      default: SITE_TITLE,
      template: '%s | CivicLens',
    });
    expect(GLOBAL_METADATA.description).toBe(SITE_DESCRIPTION);
    expect(GLOBAL_METADATA.alternates?.canonical).toBe('/');
    expect(GLOBAL_METADATA.openGraph).toMatchObject({
      type: 'website',
      locale: 'en_IN',
      url: `${PRODUCTION_SITE_URL}/`,
      siteName: 'CivicLens',
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
    });
    expect(GLOBAL_METADATA.twitter).toMatchObject({
      card: 'summary_large_image',
      title: SITE_TITLE,
      description: SITE_DESCRIPTION,
      images: ['/opengraph-image'],
    });
    expect(ROOT_VIEWPORT.themeColor).toBe('#FFFFFF');
    expect(homeMetadata.alternates?.canonical).toBe('/');
  });

  it('generates robots.txt allowing homepage while disallowing private portals, auth, and APIs', () => {
    const robotsConfig = robots();
    const rule = Array.isArray(robotsConfig.rules) ? robotsConfig.rules[0] : robotsConfig.rules;

    expect(rule.userAgent).toBe('*');
    expect(rule.allow).toBe('/');
    expect(robotsConfig.sitemap).toBe(`${PRODUCTION_SITE_URL}/sitemap.xml`);
    expect(robotsConfig.host).toBe(PRODUCTION_SITE_URL);

    for (const privatePath of [
      '/api/',
      '/auth/',
      '/login',
      '/register',
      '/citizen/',
      '/dashboard/',
      '/admin/',
      '/profile',
      '/settings',
    ]) {
      expect(rule.disallow).toContain(privatePath);
      expect(PRIVATE_NOINDEX_PATHS).toContain(privatePath);
    }
  });

  it('generates sitemap.xml containing only public indexable URLs and excluding all private routes', () => {
    const entries = sitemap();
    expect(entries.length).toBe(2);
    expect(entries.map((e) => e.url)).toEqual([
      `${PRODUCTION_SITE_URL}/`,
      `${PRODUCTION_SITE_URL}/about`,
    ]);
    expect(entries[0]?.priority).toBe(1);

    const joined = entries.map((e) => e.url).join('\n');
    for (const forbidden of ['/login', '/register', '/citizen', '/dashboard', '/admin', '/api']) {
      expect(joined).not.toContain(forbidden);
    }
  });

  it('applies explicit noindex/nofollow metadata to all private portal layouts and auth routes', () => {
    const privateMeta = createPrivateRouteMetadata('Test Private', 'Private description.');
    expect(privateMeta.robots).toEqual(NOINDEX_ROBOTS);

    for (const meta of [
      loginMetadata,
      citizenLayoutMetadata,
      dashboardLayoutMetadata,
      adminLayoutMetadata,
    ]) {
      expect(meta.robots).toEqual(NOINDEX_ROBOTS);
    }
  });

  it('builds valid factual JSON-LD graph for Organization, WebSite, and SoftwareApplication without fabricated fields', () => {
    const graph = buildPublicJsonLdGraph();
    expect(graph['@context']).toBe('https://schema.org');
    expect(Array.isArray(graph['@graph'])).toBe(true);

    const types = graph['@graph'].map((node) => node['@type']);
    expect(types).toEqual(['Organization', 'WebSite', 'SoftwareApplication']);

    const serialized = JSON.stringify(graph);
    const parsed = JSON.parse(serialized) as { '@graph': Array<Record<string, unknown>> };
    expect(parsed['@graph']).toHaveLength(3);

    // Ensure no fabricated addresses, phone numbers, ratings, or social handles exist
    expect(serialized).not.toContain('aggregateRating');
    expect(serialized).not.toContain('PostalAddress');
    expect(serialized).not.toContain('telephone');
    expect(serialized).not.toContain('sameAs');
  });

  it('renders Swiss-styled OpenGraph PNG (1200x630), favicon icon (32x32), and Apple touch icon (180x180)', async () => {
    expect(ogSize).toEqual({ width: 1200, height: 630 });
    expect(ogContentType).toBe('image/png');
    expect(ogAlt).toBe(SITE_TITLE);
    expect(iconSize).toEqual({ width: 32, height: 32 });
    expect(appleIconSize).toEqual({ width: 180, height: 180 });

    const ogResponse = OpenGraphImage();
    expect(ogResponse.status).toBe(200);
    expect(ogResponse.headers.get('content-type')).toContain('image/png');

    const iconResponse = Icon();
    expect(iconResponse.status).toBe(200);
    expect(iconResponse.headers.get('content-type')).toContain('image/png');

    const appleResponse = AppleIcon();
    expect(appleResponse.status).toBe(200);
    expect(appleResponse.headers.get('content-type')).toContain('image/png');
  });
});
