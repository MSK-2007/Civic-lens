import React from 'react';
import { cn } from '../utils/cn.js';

export interface LoadingStateProps {
  label?: string;
  description?: string;
  className?: string;
}

export function LoadingState({ label = 'Loading...', description, className }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'flex items-center gap-3 rounded-2xl border border-[#E8EAF2] bg-white px-5 py-4 text-sm font-medium text-[#73788C] shadow-xs',
        className,
      )}
    >
      <span
        className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#6C4CF1] border-t-transparent"
        aria-hidden="true"
      />
      <div>
        <p className="font-semibold text-[#20243A]">{label}</p>
        {description ? <p className="text-xs text-[#73788C]">{description}</p> : null}
      </div>
    </div>
  );
}
