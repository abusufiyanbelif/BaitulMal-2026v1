'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  useAuth,
  verifyPasswordResetCode,
  confirmPasswordReset,
  signInWithEmailAndPassword,
  signOut,
} from '@/firebase';
import { syncPasswordFromVerifiedTokenAction } from '@/app/portal-login/actions';
import { useBranding } from '@/hooks/use-branding';
import { useToast } from '@/hooks/use-toast';
import { BrandedLoader } from '@/components/branded-loader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';

function resolveSafeContinuePath(raw?: string | null): string {
  if (!raw) return '/login';
  const trimmed = raw.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (typeof window !== 'undefined' && parsed.origin === window.location.origin) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}` || '/login';
    }
  } catch {
    // fallback below
  }
  return '/login';
}

function AuthActionContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const auth = useAuth();
  const { brandingSettings } = useBranding();
  const { toast } = useToast();

  const mode = searchParams.get('mode') || 'resetPassword';
  const oobCode = searchParams.get('oobCode') || '';
  const rawContinueUrl = searchParams.get('continueUrl');
  const safeLoginPath = useMemo(() => resolveSafeContinuePath(rawContinueUrl), [rawContinueUrl]);

  const [step, setStep] = useState<'verifying' | 'form' | 'success' | 'error'>('verifying');
  const [accountEmail, setAccountEmail] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [redirectSeconds, setRedirectSeconds] = useState<number>(5);

  useEffect(() => {
    if (!auth) return;
    if (mode !== 'resetPassword' || !oobCode) {
      setErrorMsg('This password reset link is missing a valid security code or is unsupported.');
      setStep('error');
      return;
    }

    let cancelled = false;
    setStep('verifying');
    verifyPasswordResetCode(auth, oobCode)
      .then((email) => {
        if (cancelled) return;
        setAccountEmail(email);
        setStep('form');
      })
      .catch((err: any) => {
        if (cancelled) return;
        const code = err?.code || '';
        const friendly =
          code === 'auth/expired-action-code'
            ? 'This password reset link has expired. Please request a fresh reset link from the Login page.'
            : code === 'auth/invalid-action-code'
              ? 'This password reset link has already been used or is invalid. Please request a new reset link.'
              : err?.message || 'Unable to verify your password reset link.';
        setErrorMsg(friendly);
        setStep('error');
      });

    return () => {
      cancelled = true;
    };
  }, [auth, mode, oobCode]);

  useEffect(() => {
    if (step !== 'success') return;
    if (redirectSeconds <= 0) {
      router.push(safeLoginPath);
      return;
    }
    const timer = setTimeout(() => setRedirectSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [step, redirectSeconds, router, safeLoginPath]);

  const passwordsMatch = newPassword.length > 0 && confirmPassword.length > 0 && newPassword === confirmPassword;
  const showMismatch = confirmPassword.length > 0 && newPassword !== confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth || !oobCode) return;

    if (newPassword.length < 6) {
      toast({
        title: 'Password Too Short',
        description: 'Please enter at least 6 characters for your new password.',
        variant: 'destructive',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      toast({
        title: 'Passwords Do Not Match',
        description: 'New Password and Confirm New Password must match exactly.',
        variant: 'destructive',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await confirmPasswordReset(auth, oobCode, newPassword);

      // Sync Firestore portal passwords so Login ID / Phone sign-in also uses the new password
      if (accountEmail) {
        try {
          const cred = await signInWithEmailAndPassword(auth, accountEmail, newPassword);
          const idToken = await cred.user.getIdToken();
          await syncPasswordFromVerifiedTokenAction(idToken, newPassword);
          await signOut(auth);
        } catch {
          // Non-fatal: Firebase Auth password is already updated
        }
      }

      setRedirectSeconds(5);
      setStep('success');
      toast({
        title: 'Password Updated',
        description: 'Your password has been reset. You can now sign in.',
        variant: 'success',
      });
    } catch (err: any) {
      toast({
        title: 'Reset Failed',
        description: err?.message || 'Could not update your password. Please request a new reset link.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[80vh] w-full flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <div>
          <Button variant="outline" asChild className="font-bold border-primary/20 text-primary">
            <Link href={safeLoginPath}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Login
            </Link>
          </Button>
        </div>

        <Card className="shadow-2xl border-primary/15 bg-white overflow-hidden rounded-2xl">
          <CardHeader className="bg-primary text-white pb-5">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-white/15">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-xl font-black tracking-tight">
                  {brandingSettings?.name || 'BaitulMal Account Security'}
                </CardTitle>
                <CardDescription className="text-white/80 text-xs">
                  {step === 'success'
                    ? 'Password reset complete'
                    : 'Set a strong new password for your account'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-6">
            {step === 'verifying' && (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <p className="text-sm font-bold text-primary">Verifying security reset link...</p>
                <p className="text-xs text-muted-foreground">Please wait while we validate your request.</p>
              </div>
            )}

            {step === 'error' && (
              <div className="space-y-4">
                <Alert variant="destructive">
                  <ShieldAlert className="h-4 w-4" />
                  <AlertTitle className="font-bold">Link Invalid or Expired</AlertTitle>
                  <AlertDescription className="text-xs leading-relaxed">{errorMsg}</AlertDescription>
                </Alert>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Button asChild className="w-full font-bold h-11">
                    <Link href="/login">Go to Staff / Email Login</Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full font-bold h-11 border-primary/20 text-primary">
                    <Link href="/portal-login">Donor / Beneficiary Portal</Link>
                  </Button>
                </div>
              </div>
            )}

            {step === 'form' && (
              <form onSubmit={handleSubmit} className="space-y-4">
                {accountEmail && (
                  <div className="rounded-xl bg-primary/5 border border-primary/15 px-3.5 py-2.5 flex items-center gap-2 text-xs">
                    <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                    <span className="text-muted-foreground">Resetting password for:</span>
                    <span className="font-bold text-primary truncate">{accountEmail}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="action-new-password" className="font-bold text-xs text-primary">
                    New Password *
                  </Label>
                  <div className="relative">
                    <Input
                      id="action-new-password"
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      required
                      disabled={isSubmitting}
                      className="h-11 pr-10 border-primary/15 rounded-xl font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="action-confirm-password" className="font-bold text-xs text-primary">
                    Confirm New Password *
                  </Label>
                  <div className="relative">
                    <Input
                      id="action-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      required
                      disabled={isSubmitting}
                      className="h-11 pr-10 border-primary/15 rounded-xl font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-primary transition-colors"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {showMismatch && (
                    <p className="text-[11px] font-semibold text-destructive">Passwords do not match.</p>
                  )}
                  {passwordsMatch && newPassword.length >= 6 && (
                    <p className="text-[11px] font-semibold text-emerald-600">Passwords match.</p>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting || newPassword.length < 6 || !passwordsMatch}
                  className="w-full h-11 font-bold text-sm shadow-lg"
                >
                  {isSubmitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
                  Save New Password
                </Button>
              </form>
            )}

            {step === 'success' && (
              <div className="py-4 text-center space-y-5 animate-fade-in-up">
                <div className="h-16 w-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto">
                  <CheckCircle2 className="h-9 w-9 text-emerald-600" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-black text-primary">Password Updated Successfully</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Your password has been updated. Redirecting you to the Login screen in{' '}
                    <span className="font-bold text-primary">{redirectSeconds}s</span>...
                  </p>
                </div>
                <div className="space-y-2.5 pt-1">
                  <Button asChild className="w-full h-11 font-bold shadow-md">
                    <Link href={safeLoginPath}>
                      Continue to Sign In <ArrowRight className="ml-2 h-4 w-4" />
                    </Link>
                  </Button>
                  <Button asChild variant="outline" className="w-full h-10 font-bold border-primary/20 text-primary text-xs">
                    <Link href="/portal-login">Go to Donor / Beneficiary Portal Login</Link>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>

          <CardFooter className="bg-primary/[0.03] border-t px-6 py-3 text-[11px] text-muted-foreground justify-center">
            Secured by {brandingSettings?.name || 'BaitulMal Authentication'}
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}

export default function AuthActionPage() {
  return (
    <Suspense fallback={<BrandedLoader message="Opening password recovery..." />}>
      <AuthActionContent />
    </Suspense>
  );
}
