'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Checkbox,
  ErrorState,
  Input,
  LoadingState,
} from '@civiclens/design-system';
import {
  forgotPasswordInputSchema,
  loginInputSchema,
  registerInputSchema,
  resendVerificationInputSchema,
  resetPasswordInputSchema,
} from '@civiclens/validation';
import { createBrowserSupabaseClient } from '@civiclens/shared/supabase-browser';
import { createApiClient, CivicLensApiClientError } from '@civiclens/api-client';
import { sanitizeAuthRedirectPath } from '@civiclens/business-logic';

function PasswordVisibilityToggle({
  visible,
  onToggle,
}: {
  visible: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="cl-focusable cl-mechanical cursor-pointer border-2 border-[#000000] bg-[#FFFFFF] px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
    >
      {visible ? 'Hide password' : 'Show password'}
    </button>
  );
}

function SwissStatusNotice({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <div
      role="status"
      className="space-y-2 border-2 border-[#000000] border-l-8 border-l-[#000000] bg-[#F2F2F2] p-3.5 text-sm font-semibold text-[#000000]"
    >
      <div className="font-mono text-[10px] font-black tracking-[0.16em] uppercase">
        STATUS // DISPATCHED
      </div>
      <p>{message}</p>
      {children}
    </div>
  );
}

function mapLoginQueryError(code: string | null, detail: string | null): string | null {
  switch (code) {
    case 'account_suspended':
      return 'Your account has been suspended. Please contact a system administrator.';
    case 'oauth_cancelled':
      return 'Google sign-in was cancelled before completion.';
    case 'oauth_failed':
    case 'oauth_exchange_failed':
      return detail || 'Google authentication failed. Please try again.';
    case 'supabase_unconfigured':
      return 'Supabase environment variables are not configured on this server.';
    case 'forbidden':
      return 'You do not have permission to access the requested portal.';
    case 'unauthorized_department':
      return 'You are not assigned to that department dashboard.';
    default:
      return detail;
  }
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() =>
    mapLoginQueryError(searchParams.get('error'), searchParams.get('message')),
  );
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setUnverifiedEmail(null);

    const parsed = loginInputSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          setUnverifiedEmail(parsed.data.email);
          setErrorMessage(
            'Your email address has not been verified yet. Verify your inbox or request a new verification email.',
          );
        } else {
          setErrorMessage(error.message);
        }
        return;
      }

      const apiClient = createApiClient({ baseUrl: window.location.origin });
      const sessionData = await apiClient.getAuthMe();
      await apiClient.recordSecurityEvent('auth.login', 'email').catch(() => undefined);

      const requestedRedirect = searchParams.get('redirectTo');
      const target = requestedRedirect
        ? sanitizeAuthRedirectPath(requestedRedirect, sessionData.defaultHomeRoute)
        : sessionData.defaultHomeRoute;

      setStatusMessage(`Signed in as ${sessionData.role}. Redirecting...`);
      router.push(target);
      router.refresh();
    } catch (err) {
      if (err instanceof CivicLensApiClientError && err.code === 'FORBIDDEN') {
        try {
          const supabase = createBrowserSupabaseClient();
          await supabase.auth.signOut();
        } catch {
          // Ignore secondary cleanup error
        }
      }
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Unable to authenticate with Supabase. Check environment configuration.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setGoogleSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const redirectTo = new URL('/auth/callback', window.location.origin);
      const nextParam = searchParams.get('redirectTo');
      if (nextParam) {
        redirectTo.searchParams.set('next', nextParam);
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectTo.toString(),
          queryParams: { prompt: 'select_account' },
        },
      });

      if (error) {
        setErrorMessage(error.message);
        setGoogleSubmitting(false);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Google OAuth could not be started. Verify Supabase environment settings.',
      );
      setGoogleSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail) return;
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: unverifiedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setStatusMessage(`Verification email resent to ${unverifiedEmail}.`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to resend verification email.');
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="font-mono text-[10px] font-black tracking-[0.16em] uppercase">
          01 // CREDENTIALS
        </div>
        <CardTitle>Sign In to CivicLens</CardTitle>
        <CardDescription>
          Authenticate via Supabase Auth. Roles and permissions are verified server-side.
        </CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <CardContent className="space-y-5">
          {errorMessage ? <ErrorState title="Sign-in Notice" message={errorMessage} /> : null}
          {unverifiedEmail ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleResendVerification()}
            >
              Resend Verification Email
            </Button>
          ) : null}
          {statusMessage ? <SwissStatusNotice message={statusMessage} /> : null}

          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="citizen@example.org"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <div className="space-y-2">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <PasswordVisibilityToggle
                visible={showPassword}
                onToggle={() => setShowPassword((prev) => !prev)}
              />
              <Link
                href="/forgot-password"
                className="cl-focusable text-xs font-extrabold tracking-[0.08em] text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          <Button type="submit" className="w-full" isLoading={submitting}>
            Sign In
          </Button>

          <div className="flex items-center gap-3 py-1">
            <div className="h-0.5 flex-1 bg-[#000000]" />
            <span className="font-mono text-[11px] font-black tracking-[0.16em] uppercase">OR</span>
            <div className="h-0.5 flex-1 bg-[#000000]" />
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full"
            isLoading={googleSubmitting}
            onClick={() => void handleGoogleLogin()}
          >
            Continue with Google
          </Button>
        </CardContent>
      </form>
      <CardFooter className="justify-between text-xs">
        <span className="font-semibold text-[#000000]/80 uppercase">New to CivicLens?</span>
        <Link
          href="/register"
          className="cl-focusable font-black tracking-[0.1em] text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
        >
          Create citizen account →
        </Link>
      </CardFooter>
    </Card>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const parsed = registerInputSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      phone,
      acceptTerms,
    });

    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
          data: {
            full_name: parsed.data.fullName,
            ...(parsed.data.phone ? { phone: parsed.data.phone } : {}),
          },
        },
      });

      if (error) {
        setErrorMessage(error.message);
        return;
      }

      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMessage(
          'An account with this email already exists. Please sign in or recover your password.',
        );
        return;
      }

      if (data.session) {
        setStatusMessage('Account created and authenticated. Redirecting to Citizen Portal...');
        router.push('/citizen');
        router.refresh();
      } else {
        setPendingEmail(parsed.data.email);
        setStatusMessage(
          `Verification link sent to ${parsed.data.email}. Confirm your email before signing in.`,
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Supabase browser client is not configured in environment variables.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!pendingEmail) return;
    setErrorMessage(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: pendingEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setStatusMessage(`A new verification email was sent to ${pendingEmail}.`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to resend verification email.');
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="font-mono text-[10px] font-black tracking-[0.16em] uppercase">
          01 // REGISTRATION FORM
        </div>
        <CardTitle>Create Citizen Account</CardTitle>
        <CardDescription>
          New registrations are provisioned exclusively with the{' '}
          <code className="font-mono font-bold">citizen</code> role via secure database trigger.
        </CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <CardContent className="space-y-4">
          {errorMessage ? <ErrorState title="Registration Failed" message={errorMessage} /> : null}
          {statusMessage ? (
            <SwissStatusNotice message={statusMessage}>
              {pendingEmail ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleResend()}
                >
                  Resend verification email
                </Button>
              ) : null}
            </SwissStatusNotice>
          ) : null}

          <Input
            label="Full name"
            type="text"
            autoComplete="name"
            placeholder="Aarav Sharma"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="citizen@example.org"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              label="Phone number (optional)"
              type="tel"
              autoComplete="tel"
              placeholder="+91 98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              helperText="8+ chars: upper, lower, number & symbol."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Input
              label="Confirm password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
          </div>
          <div>
            <PasswordVisibilityToggle
              visible={showPassword}
              onToggle={() => setShowPassword((prev) => !prev)}
            />
          </div>

          <div className="border-2 border-[#000000] bg-[#F2F2F2] px-3.5 py-2">
            <Checkbox
              label="I accept the CivicLens Terms of Service and Privacy Policy for civic issue reporting."
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              required
            />
          </div>

          <Button type="submit" className="w-full" isLoading={submitting}>
            Create Citizen Account
          </Button>
        </CardContent>
      </form>
      <CardFooter className="justify-between text-xs">
        <span className="font-semibold text-[#000000]/80 uppercase">Already registered?</span>
        <Link
          href="/login"
          className="cl-focusable font-black tracking-[0.1em] text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
        >
          Sign in →
        </Link>
      </CardFooter>
    </Card>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const parsed = forgotPasswordInputSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setStatusMessage(
          'If an account exists for that email, a password recovery link has been sent.',
        );
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to request password recovery.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <div className="font-mono text-[10px] font-black tracking-[0.16em] uppercase">
          01 // REQUEST RECOVERY
        </div>
        <CardTitle>Recover Password</CardTitle>
        <CardDescription>
          Request a time-limited Supabase password recovery link for your CivicLens account.
        </CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <CardContent className="space-y-4">
          {errorMessage ? <ErrorState title="Recovery Error" message={errorMessage} /> : null}
          {statusMessage ? <SwissStatusNotice message={statusMessage} /> : null}
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="citizen@example.org"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Button type="submit" className="w-full" isLoading={submitting}>
            Send Recovery Link
          </Button>
        </CardContent>
      </form>
      <CardFooter className="text-xs">
        <Link
          href="/login"
          className="cl-focusable font-black tracking-[0.1em] text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
        >
          ← Return to Sign In
        </Link>
      </CardFooter>
    </Card>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function verifySession() {
      try {
        const supabase = createBrowserSupabaseClient();
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        setHasRecoverySession(Boolean(data.session));
      } catch (err) {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to validate recovery session.',
        );
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    void verifySession();
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const parsed = resetPasswordInputSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
      if (error) {
        setErrorMessage(
          error.message.toLowerCase().includes('expired')
            ? 'This recovery link has expired. Please request a new password reset.'
            : error.message,
        );
        return;
      }

      const apiClient = createApiClient({ baseUrl: window.location.origin });
      await apiClient.recordSecurityEvent('auth.password_reset', 'email').catch(() => undefined);
      await supabase.auth.signOut();

      setStatusMessage('Password updated successfully. Redirecting to sign in...');
      router.push('/login');
      router.refresh();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <div className="font-mono text-[10px] font-black tracking-[0.16em] uppercase">
          01 // CREDENTIAL UPDATE
        </div>
        <CardTitle>Set New Password</CardTitle>
        <CardDescription>Choose a strong new password for your CivicLens account.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {checkingSession ? (
          <LoadingState label="Verifying recovery session..." />
        ) : !hasRecoverySession ? (
          <div className="space-y-4">
            <ErrorState
              title="Recovery Token Missing or Expired"
              message="Your password recovery link is missing, already used, or expired. Request a fresh link to continue."
            />
            <Link
              href="/forgot-password"
              className="cl-focusable cl-mechanical inline-flex min-h-11 items-center border-2 border-[#000000] bg-[#000000] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#FFFFFF] uppercase hover:bg-[#FF3000] hover:text-[#000000]"
            >
              Request new recovery email →
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {errorMessage ? <ErrorState title="Reset Failed" message={errorMessage} /> : null}
            {statusMessage ? <SwissStatusNotice message={statusMessage} /> : null}
            <Input
              label="New password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              helperText="Minimum 8 chars with uppercase, lowercase, number, and special character."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Input
              label="Confirm new password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            <PasswordVisibilityToggle
              visible={showPassword}
              onToggle={() => setShowPassword((prev) => !prev)}
            />
            <Button type="submit" className="w-full" isLoading={submitting}>
              Update Password
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

export function VerifyEmailCard() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleResend = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    const parsed = resendVerificationInputSchema.safeParse({ email });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues.map((i) => i.message).join(' '));
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: parsed.data.email,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (error) {
        setErrorMessage(error.message);
      } else {
        setStatusMessage(`Verification email dispatched to ${parsed.data.email}.`);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to resend verification email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader>
        <div className="font-mono text-[10px] font-black tracking-[0.16em] uppercase">
          01 // INBOX VERIFICATION
        </div>
        <CardTitle>Verify Your Email</CardTitle>
        <CardDescription>
          Confirm your email address using the link sent to your inbox, or request a new link below.
        </CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleResend(e)}>
        <CardContent className="space-y-4">
          {errorMessage ? <ErrorState title="Resend Failed" message={errorMessage} /> : null}
          {statusMessage ? <SwissStatusNotice message={statusMessage} /> : null}
          <Input
            label="Registered email address"
            type="email"
            placeholder="citizen@example.org"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Button type="submit" className="w-full" isLoading={submitting}>
            Resend Verification Email
          </Button>
        </CardContent>
      </form>
      <CardFooter className="text-xs">
        <Link
          href="/login"
          className="cl-focusable font-black tracking-[0.1em] text-[#000000] uppercase underline decoration-2 underline-offset-4 hover:bg-[#FF3000]"
        >
          ← Back to Sign In
        </Link>
      </CardFooter>
    </Card>
  );
}
