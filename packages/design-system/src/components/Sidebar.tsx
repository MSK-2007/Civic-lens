'use client';

import { useState, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface SidebarNavItem {
  label: string;
  href: string;
  badge?: string | number;
  active?: boolean;
  onClick?: () => void;
}

export interface SidebarSection {
  title: string;
  items: SidebarNavItem[];
}

export interface SidebarProps {
  brandTitle: string;
  brandSubtitle?: string;
  sections: SidebarSection[];
  footer?: ReactNode;
  renderLink?: (item: SidebarNavItem, className: string) => ReactNode;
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
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <aside
      aria-label="Primary Sidebar Navigation"
      className={cn(
        'flex w-full shrink-0 flex-col justify-between border-b-4 border-[#000000] bg-[#FFFFFF] text-left text-[#000000] lg:w-72 lg:border-r-4 lg:border-b-0',
        className,
      )}
    >
      <div>
        <div className="flex items-center justify-between gap-3 border-b-4 border-[#000000] bg-[#000000] px-5 py-4 text-[#FFFFFF] lg:block lg:py-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-[#FF3000] uppercase">
                SYS // CH-01
              </span>
              <span
                aria-hidden="true"
                className="hidden h-2.5 w-2.5 bg-[#FF3000] lg:inline-block"
              />
            </div>
            <div className="mt-1 text-lg font-black tracking-tight text-[#FFFFFF] uppercase lg:mt-2">
              {brandTitle}
            </div>
            {brandSubtitle ? (
              <div className="mt-0.5 text-[11px] font-semibold tracking-[0.12em] text-[#FFFFFF]/75 uppercase">
                {brandSubtitle}
              </div>
            ) : null}
          </div>

          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Collapse navigation menu' : 'Expand navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="cl-focusable cl-mechanical inline-flex min-h-11 min-w-11 cursor-pointer items-center gap-2 border-2 border-[#FFFFFF] bg-[#000000] px-3 py-2 text-xs font-bold tracking-[0.12em] text-[#FFFFFF] uppercase hover:border-[#FF3000] hover:bg-[#FF3000] hover:text-[#000000] lg:hidden"
          >
            <span>{mobileOpen ? 'Close' : 'Index'}</span>
            <span
              aria-hidden="true"
              className={cn(
                'cl-rotate-plus font-mono text-sm font-black',
                mobileOpen && 'rotate-45',
              )}
            >
              +
            </span>
          </button>
        </div>

        <nav
          className={cn('divide-y-2 divide-[#000000]', mobileOpen ? 'block' : 'hidden lg:block')}
          aria-label="Sidebar Sections"
        >
          {sections.map((section, sectionIndex) => (
            <div key={section.title} className="py-3">
              <div className="mb-2 flex items-center justify-between px-5 text-[11px] font-black tracking-[0.16em] text-[#000000] uppercase">
                <span>
                  {String(sectionIndex + 1).padStart(2, '0')} — {section.title}
                </span>
              </div>
              <ul className="divide-y divide-[#000000]/15 border-t border-[#000000]/15">
                {section.items.map((item, itemIndex) => {
                  const linkClassName = cn(
                    'cl-focusable swiss-nav-slide flex min-h-11 items-center justify-between gap-2 px-5 py-2.5 text-xs font-bold tracking-[0.1em] uppercase',
                    item.active
                      ? 'border-l-4 border-[#FF3000] bg-[#000000] text-[#FFFFFF]'
                      : 'border-l-4 border-transparent bg-[#FFFFFF] text-[#000000] hover:border-l-[#FF3000] hover:bg-[#F2F2F2] hover:pl-6',
                  );

                  return (
                    <li key={item.href}>
                      {renderLink ? (
                        renderLink(item, linkClassName)
                      ) : (
                        <a
                          href={item.href}
                          onClick={() => {
                            setMobileOpen(false);
                            item.onClick?.();
                          }}
                          aria-current={item.active ? 'page' : undefined}
                          className={linkClassName}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={cn(
                                'font-mono text-[10px]',
                                item.active ? 'text-[#FF3000]' : 'text-[#000000]/55',
                              )}
                            >
                              {String(itemIndex + 1).padStart(2, '0')}
                            </span>
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge !== undefined ? (
                            <span
                              className={cn(
                                'shrink-0 border px-1.5 py-0.5 font-mono text-[10px] font-black uppercase',
                                item.active
                                  ? 'border-[#FF3000] bg-[#FF3000] text-[#000000]'
                                  : 'border-[#000000] bg-[#F2F2F2] text-[#000000]',
                              )}
                            >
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
      </div>

      {footer ? (
        <div
          className={cn(
            'border-t-4 border-[#000000] bg-[#F2F2F2] px-5 py-4 text-[11px] font-bold tracking-[0.1em] text-[#000000] uppercase',
            mobileOpen ? 'block' : 'hidden lg:block',
          )}
        >
          {footer}
        </div>
      ) : null}
    </aside>
  );
}
