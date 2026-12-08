import * as React from 'react';
import { cn } from '../utils/cn.js';

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--cl-border)] bg-[var(--cl-surface)] p-8 text-center',
        className,
      )}
    >
      <h3 className="text-base font-semibold text-[var(--cl-text)]">{title}</h3>
      <p className="max-w-md text-sm text-[var(--cl-text-muted)]">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
