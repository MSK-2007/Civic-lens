'use client';

import { useEffect, type ReactNode } from 'react';
import { Button } from './Button.js';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Dialog({ open, onClose, title, description, children, footer }: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cl-dialog-title"
    >
      <div className="w-full max-w-lg rounded-none border-4 border-[#000000] bg-[#FFFFFF] text-left text-[#000000]">
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#000000] bg-[#000000] px-6 py-4 text-[#FFFFFF]">
          <div>
            <h2
              id="cl-dialog-title"
              className="text-lg font-black tracking-tight text-[#FFFFFF] uppercase"
            >
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-xs font-medium text-[#FFFFFF]/80">{description}</p>
            ) : null}
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-11 min-w-11 px-3"
          >
            ✕
          </Button>
        </div>
        <div className="p-6 text-sm">{children}</div>
        {footer ? (
          <div className="flex flex-wrap justify-end gap-2 border-t-2 border-[#000000] bg-[#F2F2F2] px-6 py-4">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
