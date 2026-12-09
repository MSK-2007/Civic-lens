import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { GLOBAL_METADATA, ROOT_VIEWPORT } from '@/lib/seo';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = GLOBAL_METADATA;
export const viewport: Viewport = ROOT_VIEWPORT;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-IN" className={inter.variable}>
      <body className="min-h-screen bg-[#FFFFFF] font-sans text-[#000000] antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:border-2 focus:border-[#000000] focus:bg-[#FF3000] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:tracking-[0.12em] focus:text-[#000000] focus:uppercase"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
