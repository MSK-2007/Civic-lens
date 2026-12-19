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

describe('CivicLens Minimal Landing Page & About Us Navigation', () => {
  it('renders only minimal navigation, hero section, and minimal footer', () => {
    const { container } = render(<HomePage />);

    // Exact Hero heading and description
    expect(
      screen.getByRole('heading', { name: 'REPORT CIVIC PROBLEMS. GET THEM RESOLVED.' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Report problems in your city and track their progress in one place.'),
    ).toBeInTheDocument();

    // Only the two hero CTAs exist inside <main>
    const main = container.querySelector('main');
    expect(main).not.toBeNull();
    const mainLinks = Array.from(main?.querySelectorAll('a') ?? []).map((a) => ({
      text: a.textContent?.trim(),
      href: a.getAttribute('href'),
    }));
    expect(mainLinks).toEqual([
      { text: 'REPORT AN ISSUE', href: '/citizen/complaints/new' },
      { text: 'SIGN IN', href: '/login' },
    ]);

    // Header & Footer contain About Us, Sign In, Register links
    const allHrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(allHrefs).toContain('/about');
    expect(allHrefs).toContain('/login');
    expect(allHrefs).toContain('/register');
    expect(allHrefs).toContain('/citizen/complaints/new');

    // Old operational sections, cards, and portal links are completely absent
    const pageText = container.textContent ?? '';
    expect(pageText).not.toMatch(/OPERATIONAL SECTION/i);
    expect(pageText).not.toMatch(/TRACKABLE ID/i);
    expect(pageText).not.toMatch(/06 CATEGORIES/i);
    expect(pageText).not.toMatch(/Supported Civic Issues/i);
    expect(pageText).not.toMatch(/Citizen Features/i);
    expect(pageText).not.toMatch(/How It Works/i);
    expect(pageText).not.toMatch(/Live System Status/i);
    expect(pageText).not.toMatch(/Department Officer/i);
    expect(pageText).not.toMatch(/Administrator/i);
    expect(allHrefs).not.toContain('/dashboard');
    expect(allHrefs).not.toContain('/admin');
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
