import { Button } from './Button.js';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Retry',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-none border-2 border-[#000000] border-l-8 border-l-[#FF3000] bg-[#FFFFFF] p-5 text-left text-[#000000]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="border-2 border-[#000000] bg-[#FF3000] px-2 py-0.5 font-mono text-[10px] font-black tracking-[0.16em] text-[#000000] uppercase">
          ALERT
        </span>
        <h3 className="text-sm font-black tracking-[0.06em] text-[#000000] uppercase">{title}</h3>
      </div>
      <p className="text-sm font-medium text-[#000000]">{message}</p>
      {onRetry ? (
        <Button variant="primary" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}
