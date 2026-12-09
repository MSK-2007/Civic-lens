import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { validatePublicWebEnv } from '@civiclens/validation';
import { getDefaultHomeRouteForRole, getDepartmentBySlug } from '@civiclens/business-logic';
import { DEPARTMENT_SLUGS, type DepartmentSlug } from '@civiclens/types';
import type { Database } from '@civiclens/shared/supabase-server';

const PROTECTED_PREFIXES = ['/citizen', '/dashboard', '/admin', '/profile', '/settings'];

function isProtectedRoute(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  let response = NextResponse.next({ request });

  const envCheck = validatePublicWebEnv({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
  });

  if (!envCheck.success) {
    if (isProtectedRoute(pathname)) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'supabase_unconfigured');
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const supabase = createServerClient<Database>(
    envCheck.data.NEXT_PUBLIC_SUPABASE_URL,
    envCheck.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!isProtectedRoute(pathname)) {
    return response;
  }

  if (!authUser) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirectTo', pathname);
    return NextResponse.redirect(loginUrl);
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', authUser.id)
    .single();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    const suspendedUrl = new URL('/login', request.url);
    suspendedUrl.searchParams.set('error', 'account_suspended');
    return NextResponse.redirect(suspendedUrl);
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (profile.role !== 'administrator') {
      const fallbackUrl = new URL(getDefaultHomeRouteForRole(profile.role), request.url);
      fallbackUrl.searchParams.set('error', 'forbidden');
      return NextResponse.redirect(fallbackUrl);
    }
  }

  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    if (profile.role === 'citizen') {
      const citizenUrl = new URL('/citizen', request.url);
      citizenUrl.searchParams.set('error', 'forbidden');
      return NextResponse.redirect(citizenUrl);
    }

    if (profile.role === 'department_officer') {
      const parts = pathname.split('/').filter(Boolean);
      const maybeSlug = parts[1];
      if (maybeSlug && (DEPARTMENT_SLUGS as readonly string[]).includes(maybeSlug)) {
        const dept = getDepartmentBySlug(maybeSlug as DepartmentSlug);
        if (dept) {
          const { data: membership } = await supabase
            .from('user_departments')
            .select('id')
            .eq('user_id', authUser.id)
            .eq('department_id', dept.id)
            .eq('is_active', true)
            .maybeSingle();

          if (!membership) {
            const dashUrl = new URL('/dashboard', request.url);
            dashUrl.searchParams.set('error', 'unauthorized_department');
            return NextResponse.redirect(dashUrl);
          }
        }
      }
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|opengraph-image|icon|apple-icon|.*\\.(?:svg|png|jpg|jpeg|gif|webp|html)$).*)',
  ],
};
