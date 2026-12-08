import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'urgent';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantStyles: Record<BadgeVariant, string> = {
  neutral: 'border-2 border-[#000000] bg-[#F2F2F2] text-[#000000]',
  info: 'border-2 border-[#000000] bg-[#FFFFFF] text-[#000000]',
  success: 'border-2 border-[#000000] bg-[#000000] text-[#FFFFFF]',
  warning: 'border-2 border-[#000000] border-l-4 border-l-[#FF3000] bg-[#F2F2F2] text-[#000000]',
  urgent: 'border-2 border-[#000000] bg-[#FF3000] text-[#000000]',
};

export function Badge({ className, variant = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-none px-2.5 py-0.5 text-[11px] font-bold tracking-[0.12em] uppercase',
        variantStyles[variant],
        className,
      )}
      {...props}
    />
  );
}
