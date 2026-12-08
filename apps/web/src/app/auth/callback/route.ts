import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';
import { getDefaultHomeRouteForRole, sanitizeAuthRedirectPath } from '@civiclens/business-logic';
import { createRequestSupabaseClient, recordUserSecurityEvent } from '@/lib/api-handler';

export async function GET(request: NextRequest): Promise<NextResponse> {
  const url = request.nextUrl;
  const code = url.searchParams.get('code');
  const tokenHash = url.searchParams.get('token_hash');
  const otpType = url.searchParams.get('type') as EmailOtpType | null;
  const providerError = url.searchParams.get('error');
  const providerErrorDescription = url.searchParams.get('error_description');
  const requestedNext = url.searchParams.get('next');

  if (providerError) {
    const loginUrl = new URL('/login', request.url);
    const isCancelled =
      providerError === 'access_denied' ||
      (providerErrorDescription ?? '').toLowerCase().includes('cancel');
    loginUrl.searchParams.set('error', isCancelled ? 'oauth_cancelled' : 'oauth_failed');
    if (providerErrorDescription) {
      loginUrl.searchParams.set('message', providerErrorDescription);
    }
    return NextResponse.redirect(loginUrl);
  }

  try {
    const supabase = await createRequestSupabaseClient();

    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        const loginUrl = new URL('/login', request.url);
        loginUrl.searchParams.set('error', 'oauth_exchange_failed');
        loginUrl.searchParams.set('message', error.message);
        return NextResponse.redirect(loginUrl);
      }
    } else if (tokenHash && otpType) {
      const { error } = await supabase.auth.verifyOtp({
        type: otpType,
        token_hash: tokenHash,
      });
      if (error) {
        const target = otpType === 'recovery' ? '/forgot-password' : '/login';
        const failUrl = new URL(target, request.url);
        failUrl.searchParams.set('error', 'token_invalid_or_expired');
        failUrl.searchParams.set('message', error.message);
        return NextResponse.redirect(failUrl);
      }
    } else {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'missing_auth_code');
      return NextResponse.redirect(loginUrl);
    }

    const {
      data: { user: authUser },
    } = await supabase.auth.getUser();

    if (!authUser) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'session_unavailable');
      return NextResponse.redirect(loginUrl);
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', authUser.id)
      .single();

    if (!profile || !profile.is_active) {
      await supabase.auth.signOut();
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'account_suspended');
      return NextResponse.redirect(loginUrl);
    }

    if (otpType === 'recovery' || requestedNext === '/reset-password') {
      await recordUserSecurityEvent({
        userId: authUser.id,
        eventType: 'auth.recovery_verified',
        provider: 'email',
      });
      return NextResponse.redirect(new URL('/reset-password', request.url));
    }

    const provider =
      typeof authUser.app_metadata?.provider === 'string'
        ? authUser.app_metadata.provider
        : 'email';

    await recordUserSecurityEvent({
      userId: authUser.id,
      eventType: provider === 'google' ? 'auth.oauth_login' : 'auth.email_verified',
      provider,
    });

    const roleHome = getDefaultHomeRouteForRole(profile.role);
    let safeNext = sanitizeAuthRedirectPath(requestedNext, roleHome);
    if (safeNext.startsWith('/admin') && profile.role !== 'administrator') {
      safeNext = roleHome;
    }
    if (safeNext.startsWith('/dashboard') && profile.role === 'citizen') {
      safeNext = roleHome;
    }
    return NextResponse.redirect(new URL(safeNext, request.url));
  } catch {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('error', 'auth_callback_failed');
    return NextResponse.redirect(loginUrl);
  }
}
