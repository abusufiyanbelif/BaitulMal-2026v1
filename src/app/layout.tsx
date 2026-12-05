import type { Metadata, Viewport } from 'next';
import './globals.css';
import * as React from 'react';
import { Providers } from './providers';
import { Inter, Space_Grotesk } from 'next/font/google';
import { DEFAULT_PUBLIC_ORIGIN } from '@/lib/app-url';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  weight: ['300', '400', '500', '600', '700'],
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
  weight: ['300', '400', '500', '600', '700'],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || DEFAULT_PUBLIC_ORIGIN),
  title: {
    template: '%s | Baitulmal Samajik Sanstha Solapur',
    default: 'Baitulmal Samajik Sanstha Solapur',
  },
  description: 'Managing and tracking community support campaigns efficiently.',
  manifest: '/manifest.json',
  icons: {
    apple: '/apple-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#13a663', // HSL 160 70% 40% (Rich Calm Green)
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};


import { ActivityLogger } from '@/components/activity-logger';
import { UnderConstructionAlert } from '@/components/under-construction-alert';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${spaceGrotesk.variable}`}>
      <body>
        <Providers>
          <ActivityLogger />
          {children}
        </Providers>
      </body>
    </html>
  );
}
