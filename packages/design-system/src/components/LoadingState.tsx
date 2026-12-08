export interface LoadingStateProps {
  label?: string;
  description?: string;
}

export function LoadingState({ label = 'Loading...', description }: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="swiss-grid-pattern flex flex-col items-start justify-center border-2 border-[#000000] bg-[#F2F2F2] p-6 text-left text-[#000000]"
    >
      <div className="mb-3 flex items-center gap-2" aria-hidden="true">
        <span className="h-3.5 w-3.5 border-2 border-[#000000] bg-[#000000]" />
        <span className="h-3.5 w-3.5 border-2 border-[#000000] bg-[#FF3000]" />
        <span className="h-3.5 w-3.5 border-2 border-[#000000] bg-[#FFFFFF]" />
      </div>
      <p className="text-xs font-extrabold tracking-[0.14em] text-[#000000] uppercase">{label}</p>
      {description ? (
        <p className="mt-1 text-xs font-medium text-[#000000]/75">{description}</p>
      ) : null}
    </div>
  );
}
