import { forwardRef, useId, type InputHTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  error?: string;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, error, id, ...props }, ref) => {
    const generatedId = useId();
    const checkboxId = id ?? generatedId;
    const errorId = `${checkboxId}-error`;

    return (
      <div className="flex flex-col gap-1 text-left">
        <label
          htmlFor={checkboxId}
          className={cn(
            'inline-flex min-h-11 cursor-pointer items-center gap-3 select-none',
            props.disabled && 'cursor-not-allowed opacity-50',
            className,
          )}
        >
          <input
            ref={ref}
            id={checkboxId}
            type="checkbox"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className="cl-focusable h-5 w-5 shrink-0 cursor-pointer appearance-none rounded-none border-2 border-[#000000] bg-[#FFFFFF] checked:border-[#000000] checked:bg-[#FF3000]"
            {...props}
          />
          <span className="text-xs font-semibold tracking-[0.04em] text-[#000000]">{label}</span>
        </label>
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="border-l-4 border-[#FF3000] bg-[#F2F2F2] px-2.5 py-1 text-xs font-bold text-[#000000]"
          >
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);

Checkbox.displayName = 'Checkbox';
