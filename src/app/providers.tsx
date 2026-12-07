
'use client';

import { ReactNode, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { AuthProvider } from '@/app/auth-provider';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { AppFooter } from '@/components/app-footer';
import { Toaster } from '@/components/ui/toaster';
import { DocuExtractHeader } from '@/components/docu-extract-header';
import { Watermark } from '@/components/watermark';
import { PWABadgeHandler } from '@/components/pwa-badge-handler';
import { cn } from '@/lib/utils';
import { ThemeProvider, useTheme } from 'next-themes';
import { THEME_SUGGESTIONS } from '@/lib/themes';
import { VerificationManager } from '@/components/verification-manager';
import { InactivityMonitor } from '@/components/inactivity-monitor';
import { MobileNav } from '@/components/mobile-nav';
import { FirebaseErrorListener } from '@/components/FirebaseErrorListener';

function ThemeSync() {
  const { theme, resolvedTheme } = useTheme();

  useEffect(() => {
    const activeTheme = THEME_SUGGESTIONS.find(t => t.id === theme);
    const isDark = activeTheme ? activeTheme.isDark : resolvedTheme === 'dark';
    
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme, resolvedTheme]);

  // Ensure any legacy Workbox /sw.js from older PWA builds is unregistered so updated JS/CSS chunks always load.
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((reg) => {
        const scriptUrl = reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '';
        if (scriptUrl.endsWith('/sw.js')) {
          reg.unregister().catch(() => {});
        }
      });
    }).catch(() => {});
  }, []);

  return null;
}

import { UnderConstructionAlert } from '@/components/under-construction-alert';
import { FontThemeSync } from '@/components/font-theme-sync';

export function Providers({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isLoginPage = pathname === '/login' || pathname === '/portal-login';
  const allThemes = THEME_SUGGESTIONS.map(t => t.id);

  return (
    <FirebaseClientProvider>
      <FirebaseErrorListener />
      <ThemeProvider 
        attribute="data-theme" 
        defaultTheme="bms3-a" 
        enableSystem={false}
        storageKey="organization-theme-persistent-v2"
        themes={allThemes}
        disableTransitionOnChange
      >
        <ThemeSync />
        <FontThemeSync />
        
        <div className="relative min-h-screen w-full overflow-x-hidden flex flex-col">
          <div className="fixed inset-0 -z-10 flex items-center justify-center pointer-events-none opacity-[0.08] mix-blend-multiply overflow-hidden">
            <Watermark />
          </div>
          
          <AuthProvider>
              <PWABadgeHandler />
              <InactivityMonitor />
              <div className="relative z-10 flex flex-col min-h-screen w-full overflow-x-hidden">
                 <UnderConstructionAlert />
                 <DocuExtractHeader />
                 <main className={cn("flex-1 w-full pb-20 md:pb-0 flex flex-col", isLoginPage && "items-center justify-center p-4 sm:p-6 my-auto")}>
                   {children}
                 </main>
                 <MobileNav />
                 <AppFooter />
                 <VerificationManager />
               </div>
          </AuthProvider>
        </div>
        <Toaster />
      </ThemeProvider>
    </FirebaseClientProvider>
  );
}
