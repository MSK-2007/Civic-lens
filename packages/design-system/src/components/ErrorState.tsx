import React from 'react';
import { cn } from '../utils/cn.js';

export interface ErrorStateProps {
  title?: string;
  message: string;
  action?: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  action,
  onRetry,
  retryLabel = 'Retry',
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-2xl border border-[#F5C2C4] bg-[#FEECEC] p-6 text-[#20243A]',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E5484D] text-xs font-bold text-white">
          !
        </span>
        <div className="space-y-1">
          <h3 className="text-base font-bold text-[#B4232A]">{title}</h3>
          <p className="text-sm text-[#7A272B]">{message}</p>
          {action || onRetry ? (
            <div className="flex flex-wrap items-center gap-3 pt-3">
              {onRetry ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-9 cursor-pointer items-center justify-center rounded-xl bg-[#E5484D] px-4 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-[#D13B40]"
                >
                  {retryLabel}
                </button>
              ) : null}
              {action}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
