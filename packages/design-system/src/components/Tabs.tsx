'use client';

import { useState, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  content: ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  defaultTabId?: string;
  className?: string;
}

export function Tabs({ items, defaultTabId, className }: TabsProps) {
  const [activeId, setActiveId] = useState(defaultTabId ?? items[0]?.id ?? '');
  const activeTab = items.find((item) => item.id === activeId) ?? items[0];

  return (
    <div className={cn('w-full text-left', className)}>
      <div
        role="tablist"
        aria-label="Sections"
        className="flex flex-wrap border-b-4 border-[#000000] bg-[#FFFFFF]"
      >
        {items.map((item, idx) => {
          const isActive = item.id === activeTab?.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`cl-tabpanel-${item.id}`}
              id={`cl-tab-${item.id}`}
              onClick={() => setActiveId(item.id)}
              className={cn(
                'cl-focusable cl-mechanical inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-none border-t-2 border-r-2 border-l-0 border-[#000000] px-4 py-2.5 text-xs font-bold tracking-[0.12em] uppercase first:border-l-2',
                isActive
                  ? 'border-t-[#FF3000] bg-[#000000] text-[#FFFFFF]'
                  : 'bg-[#FFFFFF] text-[#000000] hover:bg-[#F2F2F2]',
              )}
            >
              <span aria-hidden="true" className="font-mono text-[10px] opacity-70">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <span>{item.label}</span>
              {item.badge !== undefined ? (
                <span
                  className={cn(
                    'border border-current px-1.5 py-0.5 font-mono text-[10px] font-black',
                    isActive ? 'bg-[#FF3000] text-[#000000]' : 'bg-[#F2F2F2] text-[#000000]',
                  )}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {activeTab ? (
        <div
          role="tabpanel"
          id={`cl-tabpanel-${activeTab.id}`}
          aria-labelledby={`cl-tab-${activeTab.id}`}
          className="border-x-2 border-b-2 border-[#000000] bg-[#FFFFFF] p-5"
        >
          {activeTab.content}
        </div>
      ) : null}
    </div>
  );
}
