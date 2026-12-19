import type { HTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  pattern?: 'none' | 'grid' | 'dots' | 'diagonal' | 'noise';
  muted?: boolean;
}

export function Card({ className, muted = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-[#E8EAF2] text-left text-[#20243A] shadow-sm',
        muted ? 'bg-[#F7F8FC]' : 'bg-[#FFFFFF]',
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('flex flex-col gap-1 border-b border-[#E8EAF2] px-6 py-4', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn('text-base font-bold tracking-tight text-[#20243A]', className)} {...props} />
  );
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('text-sm font-normal text-[#73788C]', className)} {...props} />;
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-6', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-3 rounded-b-2xl border-t border-[#E8EAF2] bg-[#F7F8FC] px-6 py-4',
        className,
      )}
      {...props}
    />
  );
}
