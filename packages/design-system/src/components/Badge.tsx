import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'urgent' | 'purple';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantStyles: Record<BadgeVariant, string> = {
  neutral: 'bg-[#F7F8FC] text-[#73788C] border border-[#E8EAF2]',
  info: 'bg-[#EAF2FF] text-[#226CE0] border border-[#3985F7]/20',
  success: 'bg-[#E6F8F1] text-[#158A65] border border-[#20B486]/25',
  warning: 'bg-[#FFF3DF] text-[#B86E00] border border-[#F5A623]/30',
  urgent: 'bg-[#FEECEC] text-[#D1363B] border border-[#E5484D]/25',
  purple: 'bg-[#EEE9FF] text-[#6C4CF1] border border-[#6C4CF1]/20',
};

export function Badge({ className, variant = 'neutral', ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold',
        variantStyles[variant],
        className,
      )}
      {...props}
    />
  );
}
