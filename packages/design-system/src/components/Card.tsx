import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  pattern?: 'none' | 'grid' | 'dots' | 'diagonal' | 'noise';
  muted?: boolean;
}

const patternClasses: Record<NonNullable<CardProps['pattern']>, string> = {
  none: '',
  grid: 'swiss-grid-pattern',
  dots: 'swiss-dots',
  diagonal: 'swiss-diagonal',
  noise: 'swiss-noise',
};

export function Card({ className, pattern = 'none', muted = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-none border-2 border-[#000000] text-left text-[#000000]',
        muted ? 'bg-[#F2F2F2]' : 'bg-[#FFFFFF]',
        patternClasses[pattern],
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1.5 border-b-2 border-[#000000] bg-[#FFFFFF] p-5',
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn('text-lg font-extrabold tracking-tight text-[#000000] uppercase', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm font-normal text-[#000000]/75', className)} {...props} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 border-t-2 border-[#000000] bg-[#F2F2F2] px-5 py-3.5',
        className,
      )}
      {...props}
    />
  );
}
