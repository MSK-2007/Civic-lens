import * as React from 'react';
import { cn } from '../utils/cn.js';

export interface LoadingStateProps {
  label?: string;
  description?: string;
  className?: string;
}

export function LoadingState({
  label = 'Loading civic data...',
  description,
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex flex-col items-center justify-center gap-2 rounded-lg border border-[var(--cl-border)] bg-[var(--cl-surface)] p-8 text-center',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--cl-border)] border-t-[var(--cl-primary)]"
      />
      <p className="text-sm font-medium text-[var(--cl-text)]">{label}</p>
      {description ? <p className="text-xs text-[var(--cl-text-muted)]">{description}</p> : null}
    </div>
  );
}
