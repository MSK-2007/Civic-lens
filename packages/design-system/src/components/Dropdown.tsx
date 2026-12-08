import * as React from 'react';
import { cn } from '../utils/cn.js';

export interface DropdownItem {
  id: string;
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
}

export interface DropdownProps {
  triggerLabel: string;
  items: readonly DropdownItem[];
  align?: 'left' | 'right';
  className?: string;
}

export function Dropdown({ triggerLabel, items, align = 'right', className }: DropdownProps) {
  const [open, setOpen] = React.useState(false);
  const menuId = React.useId();
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn('relative inline-block', className)}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        className="cl-focusable inline-flex h-9 items-center gap-2 rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface)] px-3 text-sm font-medium text-[var(--cl-text)] hover:bg-[var(--cl-surface-muted)]"
      >
        <span>{triggerLabel}</span>
        <span aria-hidden="true" className="text-xs text-[var(--cl-text-muted)]">
          ▾
        </span>
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          className={cn(
            'absolute z-40 mt-1.5 min-w-44 rounded-md border border-[var(--cl-border)] bg-[var(--cl-surface)] py-1 shadow-lg',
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
                'cl-focusable flex w-full items-center px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--cl-surface-muted)] disabled:cursor-not-allowed disabled:opacity-50',
                item.destructive ? 'text-[var(--cl-urgent)]' : 'text-[var(--cl-text)]',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
