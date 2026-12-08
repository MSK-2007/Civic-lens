import * as React from 'react';
import { cn } from '../utils/cn.js';

export interface SidebarNavItem {
  label: string;
  href: string;
  badge?: string;
  active?: boolean;
}

export interface SidebarSection {
  title: string;
  items: readonly SidebarNavItem[];
}

export interface SidebarProps {
  brandTitle: string;
  brandSubtitle?: string;
  sections: readonly SidebarSection[];
  footer?: React.ReactNode;
  renderLink?: (item: SidebarNavItem, className: string) => React.ReactNode;
  className?: string;
}

export function Sidebar({
  brandTitle,
  brandSubtitle,
  sections,
  footer,
  renderLink,
  className,
}: SidebarProps) {
  return (
    <aside
      className={cn(
        'flex w-full flex-col border-b border-[var(--cl-border)] bg-[var(--cl-surface)] text-[var(--cl-text)] lg:min-h-screen lg:w-64 lg:border-b-0 lg:border-r',
        className,
      )}
    >
      <div className="border-b border-[var(--cl-border)] px-5 py-4">
        <div className="text-base font-bold tracking-tight text-[var(--cl-text)]">{brandTitle}</div>
        {brandSubtitle ? (
          <div className="mt-0.5 text-xs text-[var(--cl-text-muted)]">{brandSubtitle}</div>
        ) : null}
      </div>

      <nav aria-label="Primary navigation" className="flex-1 space-y-5 px-3 py-4">
        {sections.map((section) => (
          <div key={section.title}>
            <h2 className="mb-2 px-2 text-xs font-semibold uppercase tracking-wider text-[var(--cl-text-muted)]">
              {section.title}
            </h2>
            <ul className="space-y-1">
              {section.items.map((item) => {
                const linkClassName = cn(
                  'cl-focusable flex items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  item.active
                    ? 'bg-[var(--cl-primary)] text-[var(--cl-primary-fg)]'
                    : 'text-[var(--cl-text)] hover:bg-[var(--cl-surface-muted)]',
                );
                return (
                  <li key={item.href}>
                    {renderLink ? (
                      renderLink(item, linkClassName)
                    ) : (
                      <a
                        href={item.href}
                        aria-current={item.active ? 'page' : undefined}
                        className={linkClassName}
                      >
                        <span>{item.label}</span>
                        {item.badge ? (
                          <span className="rounded bg-black/15 px-1.5 py-0.5 text-[11px]">
                            {item.badge}
                          </span>
                        ) : null}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {footer ? (
        <div className="border-t border-[var(--cl-border)] px-4 py-3 text-xs text-[var(--cl-text-muted)]">
          {footer}
        </div>
      ) : null}
    </aside>
  );
}
