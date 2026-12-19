import { forwardRef, useId, type TextareaHTMLAttributes } from 'react';
import { cn } from '../utils/cn.js';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, label, error, helperText, id, rows = 4, ...props }, ref) => {
    const generatedId = useId();
    const textareaId = id ?? generatedId;
    const errorId = `${textareaId}-error`;
    const helperId = `${textareaId}-helper`;

    return (
      <div className="flex w-full flex-col gap-1.5 text-left">
        {label ? (
          <label htmlFor={textareaId} className="text-sm font-semibold text-[#20243A]">
            {label}
          </label>
        ) : null}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={cn(
            'cl-mechanical w-full rounded-xl border bg-[#FFFFFF] px-3.5 py-2.5 text-sm font-normal text-[#20243A] placeholder:text-[#73788C]/75',
            'focus:border-[#6C4CF1] focus:ring-2 focus:ring-[#6C4CF1]/15 focus:outline-none',
            error ? 'border-[#E5484D]' : 'border-[#E8EAF2]',
            'disabled:cursor-not-allowed disabled:bg-[#F7F8FC] disabled:text-[#73788C]',
            className,
          )}
          {...props}
        />
        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-[#E5484D]">
            {error}
          </p>
        ) : helperText ? (
          <p id={helperId} className="text-xs text-[#73788C]">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);

Textarea.displayName = 'Textarea';
