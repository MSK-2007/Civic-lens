import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="w-full overflow-x-auto rounded-none border-2 border-[#000000] bg-[#FFFFFF]">
      <table
        className={cn('w-full border-collapse text-left text-sm text-[#000000]', className)}
        {...props}
      />
    </div>
  );
}

export function TableHeader({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return (
    <thead
      className={cn(
        'border-b-4 border-[#000000] bg-[#000000] text-[11px] font-extrabold tracking-[0.14em] text-[#FFFFFF] uppercase',
        className,
      )}
      {...props}
    />
  );
}

export function TableBody({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn('divide-y-2 divide-[#000000]', className)} {...props} />;
}

export function TableRow({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn('cl-mechanical transition-colors hover:bg-[#F2F2F2]', className)}
      {...props}
    />
  );
}

export function TableHead({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cn(
        'border-r border-[#FFFFFF]/20 px-4 py-3 text-left font-extrabold tracking-[0.14em] last:border-r-0',
        className,
      )}
      {...props}
    />
  );
}

export function TableCell({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        'border-r border-[#000000]/15 px-4 py-3.5 align-middle text-[#000000] last:border-r-0',
        className,
      )}
      {...props}
    />
  );
}
