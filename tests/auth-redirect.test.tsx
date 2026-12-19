// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveAuthorizedRedirectPath, sanitizeAuthRedirectPath } from '@civiclens/business-logic';

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  getAuthMe: vi.fn(),
  recordSecurityEvent: vi.fn(),
  searchParams: new URLSearchParams(),
  locationAssign: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useSearchParams: () => mocks.searchParams,
}));

vi.mock('@civiclens/shared/supabase-browser', () => ({
  createBrowserSupabaseClient: () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      signOut: mocks.signOut,
      signInWithOAuth: vi.fn(),
      resend: vi.fn(),
    },
  }),
}));

vi.mock('@civiclens/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@civiclens/api-client')>();
  return {
    ...actual,
    createApiClient: () => ({
      getAuthMe: mocks.getAuthMe,
      recordSecurityEvent: mocks.recordSecurityEvent,
    }),
  };
});

import { LoginForm } from '../apps/web/src/components/AuthForms';
import { CivicLensApiClientError } from '@civiclens/api-client';

describe('Login Redirect, Role Routing & Loop Prevention', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.searchParams = new URLSearchParams();
    mocks.recordSecurityEvent.mockResolvedValue({ recorded: true });
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        origin: 'http://localhost:3000',
        assign: mocks.locationAssign,
      },
    });
  });

  it('prevents redirect loops to auth pages and enforces role-compatible paths', () => {
    expect(sanitizeAuthRedirectPath('/login', '/citizen')).toBe('/citizen');
    expect(sanitizeAuthRedirectPath('/register?next=/citizen', '/citizen')).toBe('/citizen');
    expect(sanitizeAuthRedirectPath('/auth/callback?code=123', '/citizen')).toBe('/citizen');
    expect(sanitizeAuthRedirectPath('https://evil.example', '/citizen')).toBe('/citizen');
    expect(sanitizeAuthRedirectPath('//evil.example', '/citizen')).toBe('/citizen');

    expect(resolveAuthorizedRedirectPath('citizen', '/admin')).toBe('/citizen');
    expect(resolveAuthorizedRedirectPath('citizen', '/dashboard/roads')).toBe('/citizen');
    expect(resolveAuthorizedRedirectPath('citizen', '/citizen/complaints')).toBe(
      '/citizen/complaints',
    );
    expect(resolveAuthorizedRedirectPath('department_officer', '/admin')).toBe('/dashboard');
    expect(resolveAuthorizedRedirectPath('department_officer', '/dashboard/roads')).toBe(
      '/dashboard/roads',
    );
    expect(resolveAuthorizedRedirectPath('administrator', '/admin/users')).toBe('/admin/users');
    expect(resolveAuthorizedRedirectPath('administrator', null)).toBe('/admin');
  });

  it('redirects citizen directly via hard navigation without waiting on security event logging', async () => {
    mocks.signInWithPassword.mockResolvedValueOnce({ data: { session: {} }, error: null });
    mocks.getAuthMe.mockResolvedValueOnce({
      role: 'citizen',
      defaultHomeRoute: '/citizen',
    });
    // Simulate a slow security event request — redirect must NOT block on it
    mocks.recordSecurityEvent.mockImplementationOnce(() => new Promise(() => undefined));

    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'citizen@example.org' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'ValidPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(mocks.locationAssign).toHaveBeenCalledWith('/citizen');
    });
  });

  it('redirects department officers to /dashboard and administrators to /admin', async () => {
    mocks.signInWithPassword.mockResolvedValueOnce({ data: { session: {} }, error: null });
    mocks.getAuthMe.mockResolvedValueOnce({
      role: 'department_officer',
      defaultHomeRoute: '/dashboard',
    });
    mocks.searchParams = new URLSearchParams('redirectTo=/admin');

    const { unmount } = render(<LoginForm />);
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'officer@example.org' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'ValidPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(mocks.locationAssign).toHaveBeenCalledWith('/dashboard');
    });
    unmount();

    vi.clearAllMocks();
    mocks.searchParams = new URLSearchParams();
    mocks.signInWithPassword.mockResolvedValueOnce({ data: { session: {} }, error: null });
    mocks.getAuthMe.mockResolvedValueOnce({
      role: 'administrator',
      defaultHomeRoute: '/admin',
    });
    mocks.recordSecurityEvent.mockResolvedValueOnce({ recorded: true });

    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'admin@example.org' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'ValidPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(mocks.locationAssign).toHaveBeenCalledWith('/admin');
    });
  });

  it('shows error on invalid credentials and re-enables sign-in button', async () => {
    mocks.signInWithPassword.mockResolvedValueOnce({
      data: { session: null },
      error: { message: 'Invalid login credentials' },
    });

    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'citizen@example.org' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'WrongPass123!' },
    });
    const submitBtn = screen.getByRole('button', { name: /^Sign In$/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Invalid login credentials/i)).toBeInTheDocument();
    });
    expect(mocks.locationAssign).not.toHaveBeenCalled();
    expect(submitBtn).not.toBeDisabled();
  });

  it('cleans up partial session when profile is missing or suspended', async () => {
    mocks.signInWithPassword.mockResolvedValueOnce({ data: { session: {} }, error: null });
    mocks.getAuthMe.mockRejectedValueOnce(
      new CivicLensApiClientError({
        code: 'UNAUTHORIZED',
        message: 'Authenticated user profile could not be verified.',
        statusCode: 401,
      }),
    );

    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'orphan@example.org' },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), {
      target: { value: 'ValidPass123!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Sign In$/i }));

    await waitFor(() => {
      expect(mocks.signOut).toHaveBeenCalled();
      expect(
        screen.getByText(/Authenticated user profile could not be verified\./i),
      ).toBeInTheDocument();
    });
    expect(mocks.locationAssign).not.toHaveBeenCalled();
  });

  it('toggles password visibility cleanly via accessible button', () => {
    render(<LoginForm />);
    const pwdInput = screen.getByLabelText(/^Password$/i);
    expect(pwdInput).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: /Show password/i }));
    expect(pwdInput).toHaveAttribute('type', 'text');

    fireEvent.click(screen.getByRole('button', { name: /Hide password/i }));
    expect(pwdInput).toHaveAttribute('type', 'password');
  });
});
