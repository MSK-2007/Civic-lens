import * as React from 'react';
import { cn } from '../utils/cn.js';
import { Button } from './Button.js';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Retry',
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-2 rounded-lg border border-[var(--cl-urgent)] bg-[var(--cl-urgent-bg)] p-5 text-[var(--cl-urgent-fg)]',
        className,
      )}
    >
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-sm">{message}</p>
      {onRetry ? (
        <Button variant="danger" size="sm" onClick={onRetry} className="mt-1">
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
