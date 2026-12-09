import type { Metadata, Viewport } from 'next';

export const PRODUCTION_SITE_URL = 'https://civiclenssd.vercel.app';
export const SITE_NAME = 'CivicLens';
export const SITE_TITLE = 'CivicLens — Smart Civic Issue Reporting & Management';
export const SITE_DESCRIPTION =
  'Report civic issues, track complaints and help improve your city. CivicLens connects citizens with public departments through intelligent complaint management and AI-powered prioritization.';

export const SITE_KEYWORDS = [
  'CivicLens',
  'civic issue reporting',
  'public complaint management',
  'municipal grievance redressal',
  'smart civic management',
  'department SLA tracking',
  'AI complaint prioritization',
];

export const PRIVATE_NOINDEX_PATHS = [
  '/api/',
  '/auth/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/citizen',
  '/citizen/',
  '/dashboard',
  '/dashboard/',
  '/admin',
  '/admin/',
  '/profile',
  '/settings',
] as const;

export const NOINDEX_ROBOTS: Metadata['robots'] = {
  index: false,
  follow: false,
  nocache: true,
  googleBot: {
    index: false,
    follow: false,
    noimageindex: true,
  },
};

export const ROOT_VIEWPORT: Viewport = {
  themeColor: '#FFFFFF',
  colorScheme: 'light',
  width: 'device-width',
  initialScale: 1,
};

export const GLOBAL_METADATA: Metadata = {
  metadataBase: new URL(PRODUCTION_SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: SITE_KEYWORDS,
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: `${PRODUCTION_SITE_URL}/`,
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: '/opengraph-image',
        width: 1200,
        height: 630,
        alt: SITE_TITLE,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ['/opengraph-image'],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-snippet': -1,
      'max-image-preview': 'large',
      'max-video-preview': -1,
    },
  },
};

export function createPrivateRouteMetadata(title: string, description: string): Metadata {
  return {
    title,
    description,
    robots: NOINDEX_ROBOTS,
  };
}

export function buildPublicJsonLdGraph() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${PRODUCTION_SITE_URL}/#organization`,
        name: SITE_NAME,
        url: `${PRODUCTION_SITE_URL}/`,
        description: SITE_DESCRIPTION,
        logo: {
          '@type': 'ImageObject',
          url: `${PRODUCTION_SITE_URL}/icon`,
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${PRODUCTION_SITE_URL}/#website`,
        url: `${PRODUCTION_SITE_URL}/`,
        name: SITE_NAME,
        description: SITE_DESCRIPTION,
        inLanguage: 'en-IN',
        publisher: {
          '@id': `${PRODUCTION_SITE_URL}/#organization`,
        },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${PRODUCTION_SITE_URL}/#application`,
        name: SITE_NAME,
        applicationCategory: 'GovernmentApplication',
        operatingSystem: 'Web, Android',
        url: `${PRODUCTION_SITE_URL}/`,
        description: SITE_DESCRIPTION,
        publisher: {
          '@id': `${PRODUCTION_SITE_URL}/#organization`,
        },
      },
    ],
  };
}
