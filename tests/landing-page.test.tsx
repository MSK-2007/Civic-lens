// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomePage from '../apps/web/src/app/page';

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

describe('CivicLens Citizen-Focused Landing Page', () => {
  it('renders citizen-focused sections, CTAs, and excludes officer/admin portal advertising', () => {
    const { container } = render(<HomePage />);

    expect(
      screen.getByRole('heading', { name: /Report Civic Problems\. Track Resolution\./i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /About CivicLens/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Citizen Features/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /How It Works/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Supported Civic Issues/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Live System Status/i })).not.toBeInTheDocument();

    const hrefs = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('/citizen/complaints/new');
    expect(hrefs).toContain('/citizen');
    expect(hrefs).toContain('/login');
    expect(hrefs).toContain('/register');
    expect(hrefs).not.toContain('#how-it-works');

    expect(hrefs).not.toContain('/dashboard');
    expect(hrefs).not.toContain('/admin');
    const pageText = container.textContent ?? '';
    expect(pageText).not.toMatch(/Department Officer/i);
    expect(pageText).not.toMatch(/Administrator/i);
    expect(pageText).not.toMatch(/Central Command/i);
  });
});
