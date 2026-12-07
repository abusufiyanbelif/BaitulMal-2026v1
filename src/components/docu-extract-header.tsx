'use client';

import { LogOut, User, LogIn, Settings, LayoutDashboard, Heart, HandHelping, ShieldCheck, Compass } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useAuth } from '@/firebase';
import { useSession } from '@/hooks/use-session';
import { useBranding } from '@/hooks/use-branding';
import { signOut } from '@/lib/auth';
import { useRouter, usePathname } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { getInitials } from '@/lib/utils';
import { NotificationBell } from './notification-bell';

export function DocuExtractHeader() {
  const session = useSession();
  const { brandingSettings, isLoading: isBrandingLoading } = useBranding();
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const handleLogout = async () => {
    if (auth) {
      await signOut(auth);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('portal_role');
      }
      router.push('/login');
    }
  };

  const isLoading = session.isLoading || isBrandingLoading;
  const user = session.user;
  const userProfile = session.userProfile;
  
  const validLogoUrl = brandingSettings?.logoUrl?.trim() ? brandingSettings.logoUrl : null;
  const homeHref = user ? (session.isStaff ? '/dashboard' : '/donor-portal') : '/';
  
  return (
    <header className="bg-background/95 backdrop-blur-md border-b border-border sticky top-0 z-50 w-full py-4 flex items-center transition-all duration-500 shadow-sm animate-reveal-down">
      <div className="container mx-auto flex justify-between items-center px-4 gap-4">
        <Link href={homeHref} className="flex items-center gap-4 group transition-all hover:scale-[1.01]">
          <div 
            className="relative flex-shrink-0 flex items-center justify-center overflow-hidden bg-transparent border-0 transition-transform duration-500 ease-out group-hover:scale-105"
            style={{ 
                width: brandingSettings?.logoWidth ? `${brandingSettings.logoWidth}px` : '64px',
                height: brandingSettings?.logoHeight ? `${brandingSettings.logoHeight}px` : '64px',
            }}
          >
            {isLoading ? (
                <Skeleton className="h-full w-full rounded-lg" />
            ) : (
                validLogoUrl ? (
                  <div className="relative h-full w-full animate-logo-flip">
                    <Image
                      src={validLogoUrl.startsWith('http') ? `/api/image-proxy?url=${encodeURIComponent(validLogoUrl)}` : validLogoUrl}
                      alt="Logo"
                      fill
                      sizes="512px"
                      className="object-contain"
                      priority
                    />
                  </div>
                ) : (
                  <div className="h-full w-full bg-primary/10 rounded-lg flex items-center justify-center animate-logo-flip">
                    <ShieldCheck className="h-8 w-8 text-primary/40" />
                  </div>
                )
            )}
            </div>
          <div className="flex flex-col">
            <h1 className="text-lg sm:text-2xl font-bold text-primary tracking-tight leading-tight transition-colors group-hover:opacity-80 line-clamp-1 sm:line-clamp-none">
              {isBrandingLoading ? <Skeleton className="h-6 w-32 sm:w-48" /> : (brandingSettings?.name || "Community Support Organization")}
            </h1>
          </div>
        </Link>


        <nav className="flex items-center gap-2 sm:gap-3">
            {isLoading ? (
                <Skeleton className="h-10 w-10 rounded-full" />
            ) : user && userProfile ? (
              <div className="flex items-center gap-1 sm:gap-2">
                {session.isStaff && <NotificationBell />}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-10 w-10 rounded-full border-2 border-primary/10 p-0 transition-all hover:border-primary active:scale-95 shadow-sm">
                      <Avatar className="h-full w-full rounded-full overflow-hidden">
                        <AvatarImage
                          src={userProfile?.idProofUrl || ''}
                          alt={userProfile?.name || 'User'}
                        />
                        <AvatarFallback className="bg-secondary text-primary font-bold text-xs">
                          {getInitials(userProfile?.name)}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-64 mt-2 animate-fade-in-zoom border-primary/10 shadow-2xl" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal p-4">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-bold tracking-tight text-primary">
                          {userProfile?.name || 'User'}
                        </p>
                        <p className="text-[10px] font-normal text-muted-foreground pt-1 truncate tracking-tight">
                          {user.email}
                        </p>
                        <div className="flex flex-wrap gap-1 mt-3">
                            <Badge variant="outline" className="text-[8px] font-bold border-primary/20 text-primary uppercase">
                                {userProfile.role}
                            </Badge>
                            {session.isStaff && session.isContributor && (
                                <Badge variant="eligible" className="text-[8px] font-bold uppercase">Multi-Role Profile</Badge>
                            )}
                        </div>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator className="bg-primary/5" />
                     
                     {session.isStaff && (
                      <DropdownMenuItem asChild className="cursor-pointer h-11 font-normal text-primary hover:bg-primary/5">
                        <Link href="/dashboard" className="flex items-center w-full">
                          <LayoutDashboard className="mr-3 h-4 w-4 opacity-60" />
                          <span>Admin Dashboard</span>
                        </Link>
                      </DropdownMenuItem>
                     )}
                     
                     {(userProfile.linkedDonorId || userProfile.role === 'Donor' || userProfile.role === 'Admin') && brandingSettings?.isDonorLoginEnabled !== false && (
                      <DropdownMenuItem asChild className="cursor-pointer h-11 font-normal text-primary hover:bg-primary/5">
                        <Link href="/donor-portal" className="flex items-center w-full">
                          <Heart className="mr-3 h-4 w-4 opacity-60" />
                          <span>My Donor Account</span>
                        </Link>
                      </DropdownMenuItem>
                     )}

                     {(userProfile.linkedBeneficiaryId || userProfile.role === 'Beneficiary') && brandingSettings?.isBeneficiaryLoginEnabled !== false && (
                      <DropdownMenuItem asChild className="cursor-pointer h-11 font-normal text-primary hover:bg-primary/5">
                        <Link href="/beneficiary-portal" className="flex items-center w-full">
                          <HandHelping className="mr-3 h-4 w-4 opacity-60" />
                          <span>My Help History</span>
                        </Link>
                      </DropdownMenuItem>
                     )}

                    <DropdownMenuItem asChild className="cursor-pointer h-11 font-normal text-primary hover:bg-primary/5">
                      <Link href={userProfile.role === 'Donor' ? "/donor-portal/profile" : "/profile"} className="flex items-center w-full">
                        <User className="mr-3 h-4 w-4 opacity-60" />
                        <span>My Profile</span>
                      </Link>
                    </DropdownMenuItem>

                    {userProfile.role === 'Admin' && (
                      <>
                        <DropdownMenuItem asChild className="cursor-pointer h-11 font-normal text-emerald-600 hover:bg-emerald-50">
                          <Link href="/registry-index" className="flex items-center w-full">
                            <Compass className="mr-3 h-4 w-4 opacity-60" />
                            <span className="font-bold">All Website Pages</span>
                          </Link>
                        </DropdownMenuItem>
                        <DropdownMenuItem asChild className="cursor-pointer h-11 font-normal text-primary hover:bg-primary/5">
                          <Link href="/settings" className="flex items-center w-full">
                            <Settings className="mr-3 h-4 w-4 opacity-60" />
                            <span>System Settings</span>
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator className="bg-primary/5" />
                    <DropdownMenuItem
                      onClick={handleLogout}
                      className="text-destructive focus:bg-destructive/10 focus:text-destructive cursor-pointer h-11 font-normal"
                    >
                      <LogOut className="mr-3 h-4 w-4" />
                      <span>Logout</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ) : (
              pathname !== '/login' && (
                <Button asChild className="font-bold tracking-tight text-xs shadow-md px-6 h-10 transition-all active:scale-95 rounded-xl">
                    <Link href="/login">
                        <LogIn className="mr-2 h-4 w-4" />
                        <span>Login</span>
                    </Link>
                </Button>
              )
            )}
        </nav>
      </div>
    </header>
  );
}