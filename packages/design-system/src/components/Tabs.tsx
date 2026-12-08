import * as React from 'react';
import { cn } from '../utils/cn.js';

export interface TabItem {
  id: string;
  label: string;
  content: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: readonly TabItem[];
  defaultTabId?: string;
  activeTabId?: string;
  onTabChange?: (tabId: string) => void;
  className?: string;
}

export function Tabs({ items, defaultTabId, activeTabId, onTabChange, className }: TabsProps) {
  const baseId = React.useId();
  const [internalId, setInternalId] = React.useState<string>(defaultTabId ?? items[0]?.id ?? '');
  const currentTabId = activeTabId ?? internalId;

  const handleSelect = (id: string) => {
    if (activeTabId === undefined) {
      setInternalId(id);
    }
    onTabChange?.(id);
  };

  const activeItem = items.find((item) => item.id === currentTabId) ?? items[0];

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <div
        role="tablist"
        aria-orientation="horizontal"
        className="flex flex-wrap gap-1 border-b border-[var(--cl-border)]"
      >
        {items.map((item) => {
          const isSelected = item.id === activeItem?.id;
          return (
            <button
              key={item.id}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${item.id}`}
              disabled={item.disabled}
              onClick={() => handleSelect(item.id)}
              className={cn(
                'cl-focusable -mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                isSelected
                  ? 'border-[var(--cl-primary)] text-[var(--cl-primary)]'
                  : 'border-transparent text-[var(--cl-text-muted)] hover:text-[var(--cl-text)]',
              )}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {activeItem ? (
        <div
          id={`${baseId}-panel-${activeItem.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
        >
          {activeItem.content}
        </div>
      ) : null}
    </div>
  );
}
