'use client';

import React, { useEffect, useRef, useState } from 'react';
import { cn } from '../utils/cn.js';

export interface DropdownItem {
  id: string;
  label: string;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
}

export interface DropdownProps {
  triggerLabel: string;
  items: DropdownItem[];
  align?: 'left' | 'right';
  className?: string;
}

export function Dropdown({ triggerLabel, items, align = 'left', className }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div ref={rootRef} className={cn('relative inline-block text-left', className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#E8EAF2] bg-white px-4 py-2 text-sm font-semibold text-[#20243A] shadow-xs transition-colors hover:border-[#6C4CF1]/40 hover:bg-[#F7F8FC] focus:outline-none focus:ring-2 focus:ring-[#6C4CF1]/25"
      >
        <span>{triggerLabel}</span>
        <span aria-hidden="true" className="text-xs text-[#73788C]">
          {open ? '▲' : '▼'}
        </span>
      </button>

      {open ? (
        <div
          role="menu"
          className={cn(
            'absolute z-40 mt-2 min-w-52 overflow-hidden rounded-xl border border-[#E8EAF2] bg-white p-1.5 shadow-lg',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item) => (
            <button
              key={item.id}
              role="menuitem"
              type="button"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                'flex min-h-10 w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors',
                'disabled:cursor-not-allowed disabled:opacity-45',
                item.danger
                  ? 'text-[#E5484D] hover:bg-[#FEECEC]'
                  : 'text-[#20243A] hover:bg-[#EEE9FF] hover:text-[#6C4CF1]',
              )}
            >
              <span>{item.label}</span>
              <span aria-hidden="true" className="text-xs opacity-60">
                →
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
