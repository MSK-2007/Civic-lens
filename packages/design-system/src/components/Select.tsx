import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface SelectOption {
  label: string;
  value: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options: SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, helperText, options, placeholder, id, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    const errorId = `${selectId}-error`;
    const helperId = `${selectId}-helper`;

    return (
      <div className="flex w-full flex-col gap-1.5 text-left">
        {label ? (
          <label
            htmlFor={selectId}
            className="text-xs font-bold tracking-[0.14em] text-[#000000] uppercase"
          >
            {label}
          </label>
        ) : null}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={cn(
            'cl-mechanical min-h-11 w-full rounded-none border-2 bg-[#FFFFFF] px-3.5 py-2 text-sm font-medium text-[#000000]',
            'focus:border-[#FF3000] focus:outline-none',
            error ? 'border-[#FF3000]' : 'border-[#000000]',
            'disabled:cursor-not-allowed disabled:bg-[#F2F2F2] disabled:opacity-60',
            className,
          )}
          {...props}
        >
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="border-l-4 border-[#FF3000] bg-[#F2F2F2] px-2.5 py-1 text-xs font-bold text-[#000000]"
          >
            {error}
          </p>
        ) : helperText ? (
          <p id={helperId} className="text-xs font-medium text-[#000000]/75">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);

Select.displayName = 'Select';
