// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomePage from '../apps/web/src/app/page';
import AboutPage from '../apps/web/src/app/about/page';

vi.mock('gsap', () => {
  const noop = () => undefined;
  const tlMock = {
    fromTo: () => tlMock,
    to: () => tlMock,
    eventCallback: noop,
    play: noop,
    kill: noop,
  };
  return {
    gsap: {
      context: (fn: () => void) => {
        fn();
        return { revert: noop };
      },
      set: noop,
      to: () => ({ kill: noop }),
      timeline: () => tlMock,
    },
  };
});

describe('CivicLens Simplified Landing Page & About Us Navigation', () => {
  it('removes unnecessary operational sections and keeps clean citizen links including About Us nav', () => {
    const { container } = render(<HomePage />);

    expect(
      screen.getByRole('heading', { name: /Report Civic Problems\. Track Resolution\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Supported Civic Issues/i })).toBeInTheDocument();

    // Removed sections are absent from the homepage
    expect(screen.queryByRole('heading', { name: /About CivicLens/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Citizen Features/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /How It Works/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Live System Status/i })).not.toBeInTheDocument();
    expect(container.textContent ?? '').not.toMatch(/OPERATIONAL SECTION/i);

    // Simplified hero feature cards present
    expect(screen.getByText(/Trackable ID/i)).toBeInTheDocument();
    expect(screen.getByText(/06 Categories/i)).toBeInTheDocument();

    // Valid public navigation & citizen CTAs (including About Us link in nav)
    const hrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/about');
    expect(hrefs).toContain('/citizen/complaints/new');
    expect(hrefs).toContain('/citizen');
    expect(hrefs).toContain('/login');
    expect(hrefs).toContain('/register');

    // No public officer/admin/command portal advertising
    expect(hrefs).not.toContain('/dashboard');
    expect(hrefs).not.toContain('/admin');
    const pageText = container.textContent ?? '';
    expect(pageText).not.toMatch(/Department Officer/i);
    expect(pageText).not.toMatch(/Administrator/i);
    expect(pageText).not.toMatch(/Central Command/i);
  });

  it('renders dedicated /about page with factual purpose and no invented claims', () => {
    render(<AboutPage />);

    expect(
      screen.getByRole('heading', { name: /Clear Civic Reporting & Trackable Resolution\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Why CivicLens Exists/i })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /How Citizens Report Problems/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /How Departments Manage Complaints/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Transparency & Accountability/i }),
    ).toBeInTheDocument();
  });
});
