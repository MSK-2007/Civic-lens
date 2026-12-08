import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface SectionHeaderProps {
  number: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({ number, title, subtitle, action, className }: SectionHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-end justify-between gap-4 border-b-4 border-[#000000] pb-3 text-left',
        className,
      )}
    >
      <div>
        <div className="flex items-center gap-2.5">
          <span className="border-2 border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-xs font-black tracking-[0.14em] text-[#000000] uppercase">
            {number}
          </span>
          <span className="text-[11px] font-bold tracking-[0.18em] text-[#000000]/75 uppercase">
            OPERATIONAL SECTION
          </span>
        </div>
        <h2 className="mt-2 text-2xl font-black tracking-tight text-[#000000] uppercase sm:text-3xl">
          {title}
        </h2>
        {subtitle ? <p className="mt-1 text-sm font-medium text-[#000000]/75">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
