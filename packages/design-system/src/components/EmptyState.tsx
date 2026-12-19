import React from 'react';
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
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#D4D7E5] bg-white p-10 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EEE9FF] text-lg font-bold text-[#6C4CF1]">
        —
      </div>
      <h3 className="text-base font-bold text-[#20243A]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-[#73788C]">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
