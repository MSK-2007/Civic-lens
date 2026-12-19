import React from 'react';
import { cn } from '../utils/cn.js';

export interface SidebarNavItem {
  label: string;
  href: string;
  active?: boolean;
  badge?: string;
}

export interface SidebarSection {
  title: string;
  items: SidebarNavItem[];
}

export interface SidebarProps {
  brandTitle: string;
  brandSubtitle?: string;
  sections: SidebarSection[];
  footer?: React.ReactNode;
  renderLink?: (
    item: SidebarNavItem,
    className: string,
    children: React.ReactNode,
  ) => React.ReactNode;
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
        'flex w-full flex-col justify-between border-b border-[#E8EAF2] bg-white lg:min-h-screen lg:w-72 lg:border-b-0 lg:border-r',
        className,
      )}
    >
      <div>
        <div className="border-b border-[#E8EAF2] px-6 py-5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#6C4CF1] to-[#3985F7] text-sm font-bold text-white shadow-xs">
              C
            </span>
            <div>
              <p className="text-base font-bold tracking-tight text-[#20243A]">{brandTitle}</p>
              {brandSubtitle ? (
                <p className="text-xs font-medium text-[#73788C]">{brandSubtitle}</p>
              ) : null}
            </div>
          </div>
        </div>

        <nav className="space-y-6 px-4 py-5" aria-label="Sidebar Navigation">
          {sections.map((section) => (
            <div key={section.title} className="space-y-1.5">
              <p className="px-3 text-xs font-semibold tracking-wide text-[#73788C] uppercase">
                {section.title}
              </p>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const itemClasses = cn(
                    'flex min-h-10 items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                    item.active
                      ? 'bg-[#EEE9FF] font-semibold text-[#6C4CF1]'
                      : 'text-[#20243A] hover:bg-[#F7F8FC] hover:text-[#6C4CF1]',
                  );
                  const content = (
                    <>
                      <span>{item.label}</span>
                      {item.badge ? (
                        <span
                          className={cn(
                            'rounded-full px-2 py-0.5 text-xs font-semibold',
                            item.active ? 'bg-[#6C4CF1] text-white' : 'bg-[#F7F8FC] text-[#73788C]',
                          )}
                        >
                          {item.badge}
                        </span>
                      ) : null}
                    </>
                  );

                  if (renderLink) {
                    return (
                      <React.Fragment key={item.href}>
                        {renderLink(item, itemClasses, content)}
                      </React.Fragment>
                    );
                  }

                  return (
                    <a key={item.href} href={item.href} className={itemClasses}>
                      {content}
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      {footer ? (
        <div className="border-t border-[#E8EAF2] bg-[#F7F8FC]/60 p-4">{footer}</div>
      ) : null}
    </aside>
  );
}
