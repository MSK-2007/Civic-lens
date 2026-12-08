'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '../utils/cn.js';

export interface DropdownItem {
  id: string;
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
}

export interface DropdownProps {
  triggerLabel: string;
  items: DropdownItem[];
  align?: 'left' | 'right';
}

export function Dropdown({ triggerLabel, items, align = 'left' }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="group relative inline-block text-left">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        data-state={open ? 'open' : 'closed'}
        onClick={() => setOpen((prev) => !prev)}
        className="cl-focusable cl-mechanical inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-none border-2 border-[#000000] bg-[#FFFFFF] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#000000] uppercase hover:bg-[#000000] hover:text-[#FFFFFF]"
      >
        <span>{triggerLabel}</span>
        <span
          aria-hidden="true"
          className="cl-rotate-plus font-mono text-sm leading-none font-black"
        >
          +
        </span>
      </button>

      {open ? (
        <div
          role="menu"
          className={cn(
            'absolute z-40 mt-1 min-w-56 rounded-none border-2 border-[#000000] bg-[#FFFFFF] py-0',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
              className={cn(
                'cl-mechanical flex min-h-11 w-full cursor-pointer items-center justify-between border-b border-[#000000] px-4 py-2 text-left text-xs font-bold tracking-[0.1em] uppercase last:border-b-0',
                'disabled:cursor-not-allowed disabled:opacity-45',
                item.danger
                  ? 'bg-[#FFFFFF] text-[#000000] hover:bg-[#FF3000] hover:text-[#000000]'
                  : 'bg-[#FFFFFF] text-[#000000] hover:bg-[#000000] hover:text-[#FFFFFF]',
              )}
            >
              <span>{item.label}</span>
              <span aria-hidden="true">→</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
