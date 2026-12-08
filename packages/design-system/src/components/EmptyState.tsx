import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="swiss-dots flex flex-col items-start justify-center border-2 border-[#000000] bg-[#F2F2F2] p-8 text-left text-[#000000]">
      <div className="mb-3 border-2 border-[#000000] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[10px] font-black tracking-[0.16em] text-[#000000] uppercase">
        00 // NO RECORDS
      </div>
      <h3 className="text-lg font-black tracking-tight text-[#000000] uppercase">{title}</h3>
      <p className="mt-1.5 max-w-xl text-sm font-normal text-[#000000]/80">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
