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
          <label
            htmlFor={textareaId}
            className="text-xs font-bold tracking-[0.14em] text-[#000000] uppercase"
          >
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
            'cl-mechanical w-full rounded-none border-2 bg-[#FFFFFF] px-3.5 py-2.5 text-sm font-medium text-[#000000] placeholder:text-[#000000]/45',
            'focus:border-[#FF3000] focus:outline-none',
            error ? 'border-[#FF3000]' : 'border-[#000000]',
            'disabled:cursor-not-allowed disabled:bg-[#F2F2F2] disabled:opacity-60',
            className,
          )}
          {...props}
        />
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

Textarea.displayName = 'Textarea';
