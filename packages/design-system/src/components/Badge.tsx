import * as React from 'react';
import { cn } from '../utils/cn.js';

export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'urgent';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const badgeVariantClasses: Record<BadgeVariant, string> = {
  neutral: 'bg-[var(--cl-surface-muted)] text-[var(--cl-text)] border-[var(--cl-border)]',
  info: 'bg-[var(--cl-info-bg)] text-[var(--cl-info-fg)] border-transparent',
  success: 'bg-[var(--cl-resolved-bg)] text-[var(--cl-resolved-fg)] border-transparent',
  warning: 'bg-[var(--cl-warning-bg)] text-[var(--cl-warning-fg)] border-transparent',
  urgent: 'bg-[var(--cl-urgent-bg)] text-[var(--cl-urgent-fg)] border-transparent',
};

export function Badge({ variant = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight',
        badgeVariantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}
