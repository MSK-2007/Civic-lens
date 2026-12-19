import React from 'react';
import { cn } from '../utils/cn.js';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  error?: string;
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ className, label, error, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={inputId}
          className="inline-flex cursor-pointer items-start gap-2.5 text-sm font-medium text-[#20243A]"
        >
          <input
            ref={ref}
            id={inputId}
            type="checkbox"
            className={cn(
              'mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border border-[#D4D7E5] bg-white accent-[#6C4CF1] transition-colors focus:outline-none focus:ring-2 focus:ring-[#6C4CF1]/25 disabled:cursor-not-allowed disabled:opacity-50',
              error && 'border-[#E5484D]',
              className,
            )}
            {...props}
          />
          {label ? <span className="leading-snug">{label}</span> : null}
        </label>
        {error ? (
          <p role="alert" className="text-xs font-medium text-[#E5484D]">
            {error}
          </p>
        ) : null}
      </div>
    );
  },
);

Checkbox.displayName = 'Checkbox';
