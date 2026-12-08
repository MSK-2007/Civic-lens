import * as React from 'react';
import { cn } from '../utils/cn.js';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helperText?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, helperText, error, id, className, rows = 4, ...props }, ref) => {
    const generatedId = React.useId();
    const textareaId = id ?? generatedId;
    const errorId = `${textareaId}-error`;
    const helperId = `${textareaId}-helper`;

    return (
      <div className="flex flex-col gap-1.5">
        {label ? (
          <label htmlFor={textareaId} className="text-sm font-medium text-[var(--cl-text)]">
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
            'cl-focusable w-full rounded-md border bg-[var(--cl-surface)] px-3 py-2 text-sm text-[var(--cl-text)] placeholder:text-[var(--cl-text-muted)] disabled:cursor-not-allowed disabled:opacity-60',
            error ? 'border-[var(--cl-urgent)]' : 'border-[var(--cl-border)]',
            className,
          )}
          {...props}
        />
        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-[var(--cl-urgent)]">
            {error}
          </p>
        ) : helperText ? (
          <p id={helperId} className="text-xs text-[var(--cl-text-muted)]">
            {helperText}
          </p>
        ) : null}
      </div>
    );
  },
);
Textarea.displayName = 'Textarea';
