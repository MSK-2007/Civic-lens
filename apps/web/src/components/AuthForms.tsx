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
  ErrorState,
  Input,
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
      className="text-xs font-medium text-[var(--cl-primary)] hover:underline"
    >
      {visible ? 'Hide password' : 'Show password'}
    </button>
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
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Sign In to CivicLens</CardTitle>
        <CardDescription>
          Authenticate via Supabase Auth. Roles and permissions are verified server-side.
        </CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <CardContent className="space-y-4">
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
          {statusMessage ? (
            <div
              role="status"
              className="rounded-md border border-[var(--cl-resolved)] bg-[var(--cl-resolved-bg)] p-3 text-sm text-[var(--cl-resolved-fg)]"
            >
              {statusMessage}
            </div>
          ) : null}
          <Input
            label="Email address"
            type="email"
            autoComplete="email"
            placeholder="citizen@example.org"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <div className="space-y-1">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <div className="flex items-center justify-between pt-1">
              <PasswordVisibilityToggle
                visible={showPassword}
                onToggle={() => setShowPassword((prev) => !prev)}
              />
              <Link
                href="/forgot-password"
                className="text-xs font-medium text-[var(--cl-primary)] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          <Button type="submit" className="w-full" isLoading={submitting}>
            Sign In
          </Button>

          <div className="relative py-1 text-center text-xs text-[var(--cl-text-muted)]">
            <span className="bg-[var(--cl-surface)] px-2">or</span>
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
      <CardFooter className="text-xs text-[var(--cl-text-muted)]">
        <span>New to CivicLens?</span>
        <Link href="/register" className="font-semibold text-[var(--cl-primary)] hover:underline">
          Create citizen account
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
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Create Citizen Account</CardTitle>
        <CardDescription>
          New registrations are provisioned exclusively with the{' '}
          <code className="font-mono">citizen</code> role via secure database trigger.
        </CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <CardContent className="space-y-4">
          {errorMessage ? <ErrorState title="Registration Failed" message={errorMessage} /> : null}
          {statusMessage ? (
            <div
              role="status"
              className="space-y-2 rounded-md border border-[var(--cl-resolved)] bg-[var(--cl-resolved-bg)] p-3 text-sm text-[var(--cl-resolved-fg)]"
            >
              <p>{statusMessage}</p>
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
            </div>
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
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            helperText="Minimum 8 chars with uppercase, lowercase, number, and special character."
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
          <div>
            <PasswordVisibilityToggle
              visible={showPassword}
              onToggle={() => setShowPassword((prev) => !prev)}
            />
          </div>

          <label className="flex items-start gap-2 text-xs text-[var(--cl-text)]">
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[var(--cl-border)]"
              required
            />
            <span>
              I accept the CivicLens Terms of Service and Privacy Policy for civic issue reporting.
            </span>
          </label>

          <Button type="submit" className="w-full" isLoading={submitting}>
            Create Citizen Account
          </Button>
        </CardContent>
      </form>
      <CardFooter className="text-xs text-[var(--cl-text-muted)]">
        <span>Already registered?</span>
        <Link href="/login" className="font-semibold text-[var(--cl-primary)] hover:underline">
          Sign in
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
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Recover Password</CardTitle>
        <CardDescription>
          Request a time-limited Supabase password recovery link for your CivicLens account.
        </CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <CardContent className="space-y-4">
          {errorMessage ? <ErrorState title="Recovery Error" message={errorMessage} /> : null}
          {statusMessage ? (
            <div
              role="status"
              className="rounded-md border border-[var(--cl-resolved)] bg-[var(--cl-resolved-bg)] p-3 text-sm text-[var(--cl-resolved-fg)]"
            >
              {statusMessage}
            </div>
          ) : null}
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
      <CardFooter className="text-xs text-[var(--cl-text-muted)]">
        <Link href="/login" className="font-semibold text-[var(--cl-primary)] hover:underline">
          Return to Sign In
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
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Set New Password</CardTitle>
        <CardDescription>Choose a strong new password for your CivicLens account.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {checkingSession ? (
          <p className="text-sm text-[var(--cl-text-muted)]">Verifying recovery session...</p>
        ) : !hasRecoverySession ? (
          <div className="space-y-3">
            <ErrorState
              title="Recovery Token Missing or Expired"
              message="Your password recovery link is missing, already used, or expired. Request a fresh link to continue."
            />
            <Link
              href="/forgot-password"
              className="inline-block text-sm font-semibold text-[var(--cl-primary)] hover:underline"
            >
              Request new recovery email →
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {errorMessage ? <ErrorState title="Reset Failed" message={errorMessage} /> : null}
            {statusMessage ? (
              <div
                role="status"
                className="rounded-md border border-[var(--cl-resolved)] bg-[var(--cl-resolved-bg)] p-3 text-sm text-[var(--cl-resolved-fg)]"
              >
                {statusMessage}
              </div>
            ) : null}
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
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>Verify Your Email</CardTitle>
        <CardDescription>
          Confirm your email address using the link sent to your inbox, or request a new link below.
        </CardDescription>
      </CardHeader>
      <form onSubmit={(e) => void handleResend(e)}>
        <CardContent className="space-y-4">
          {errorMessage ? <ErrorState title="Resend Failed" message={errorMessage} /> : null}
          {statusMessage ? (
            <div
              role="status"
              className="rounded-md border border-[var(--cl-resolved)] bg-[var(--cl-resolved-bg)] p-3 text-sm text-[var(--cl-resolved-fg)]"
            >
              {statusMessage}
            </div>
          ) : null}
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
      <CardFooter className="text-xs text-[var(--cl-text-muted)]">
        <Link href="/login" className="font-semibold text-[var(--cl-primary)] hover:underline">
          Back to Sign In
        </Link>
      </CardFooter>
    </Card>
  );
}
