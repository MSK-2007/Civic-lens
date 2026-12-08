import type { ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export interface HeaderProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  numberTag?: string;
  className?: string;
}

export function Header({ title, subtitle, actions, numberTag, className }: HeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-4 border-b-4 border-[#000000] bg-[#FFFFFF] px-5 py-4 text-left text-[#000000] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-6',
        className,
      )}
    >
      <div className="min-w-0 sm:min-w-[260px] sm:flex-1">
        <div className="flex flex-wrap items-center gap-2.5">
          {numberTag ? (
            <span className="shrink-0 border-2 border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-xs font-black tracking-[0.14em] text-[#000000] uppercase">
              {numberTag}
            </span>
          ) : null}
          <h1 className="text-xl font-black tracking-tight text-[#000000] uppercase sm:text-2xl">
            {title}
          </h1>
        </div>
        {subtitle ? (
          <p className="mt-1.5 text-xs font-semibold tracking-[0.06em] text-[#000000]/75 uppercase">
            {subtitle}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
