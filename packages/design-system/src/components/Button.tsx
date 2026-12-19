import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../utils/cn.js';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[#6C4CF1] text-[#FFFFFF] border border-[#6C4CF1] shadow-sm shadow-[#6C4CF1]/20 hover:bg-[#5B3BE0] hover:border-[#5B3BE0]',
  secondary: 'bg-[#EEE9FF] text-[#6C4CF1] border border-[#EEE9FF] hover:bg-[#E1D7FF]',
  outline:
    'bg-[#FFFFFF] text-[#20243A] border border-[#E8EAF2] hover:border-[#6C4CF1] hover:text-[#6C4CF1] hover:bg-[#F7F8FC]',
  ghost:
    'bg-transparent text-[#73788C] border border-transparent hover:bg-[#F7F8FC] hover:text-[#20243A]',
  danger: 'bg-[#E5484D] text-[#FFFFFF] border border-[#E5484D] shadow-sm hover:bg-[#D13B40]',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-10 px-3.5 py-2 text-xs',
  md: 'min-h-11 px-5 py-2.5 text-sm',
  lg: 'min-h-12 px-6 py-3 text-sm',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'primary',
      size = 'md',
      isLoading = false,
      disabled,
      leftIcon,
      children,
      type = 'button',
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={cn(
          'cl-focusable cl-mechanical inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold select-none',
          'disabled:cursor-not-allowed disabled:opacity-50',
          variantClasses[variant],
          sizeClasses[size],
          className,
        )}
        {...props}
      >
        {isLoading ? (
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : (
          leftIcon
        )}
        <span>{children}</span>
      </button>
    );
  },
);

Button.displayName = 'Button';
