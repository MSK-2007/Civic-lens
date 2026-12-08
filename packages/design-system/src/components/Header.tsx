import * as React from 'react';
import { cn } from '../utils/cn.js';

export interface HeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  leading?: React.ReactNode;
  className?: string;
}

export function Header({ title, subtitle, actions, leading, className }: HeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-wrap items-center justify-between gap-4 border-b border-[var(--cl-border)] bg-[var(--cl-surface)] px-6 py-4 text-[var(--cl-text)]',
        className,
      )}
    >
      <div className="flex items-center gap-3">
        {leading}
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--cl-text)]">{title}</h1>
          {subtitle ? <p className="text-xs text-[var(--cl-text-muted)]">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}
