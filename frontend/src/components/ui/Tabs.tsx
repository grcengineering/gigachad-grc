import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface TabsProps {
  tabs: { label: ReactNode; content: ReactNode; disabled?: boolean }[];
  defaultIndex?: number;
  onChange?: (index: number) => void;
  className?: string;
}

export function Tabs({ tabs, defaultIndex = 0, onChange, className }: TabsProps) {
  const id = useId();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const [index, setIndex] = useState(defaultIndex);
  // Keep the public index in the original array, not the filtered keyboard order.
  const enabled = tabs.flatMap((tab, i) => (tab.disabled ? [] : [i]));
  const selected = enabled.find((i) => i >= index) ?? enabled[0];

  function select(i: number) {
    if (i === selected || !tabs[i] || tabs[i].disabled) return;
    setIndex(i);
    onChange?.(i);
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>, i: number) {
    const position = enabled.indexOf(i);
    const count = enabled.length;
    if (position < 0) return;
    let next: number;
    switch (event.key) {
      case 'ArrowLeft':
        next = enabled[(position + count - 1) % count];
        break;
      case 'ArrowRight':
        next = enabled[(position + 1) % count];
        break;
      case 'Home':
      case 'PageUp':
        next = enabled[0];
        break;
      case 'End':
      case 'PageDown':
        next = enabled[count - 1];
        break;
      default:
        return;
    }
    event.preventDefault();
    select(next);
    buttons.current[next]?.focus();
  }

  return (
    <>
      <div
        role="tablist"
        aria-orientation="horizontal"
        className={cn(
          'flex items-center gap-1 border-b border-surface-200 dark:border-surface-800',
          className
        )}
      >
        {tabs.map((tab, i) => (
          <button
            key={i}
            ref={(button) => {
              buttons.current[i] = button;
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${i}`}
            aria-controls={`${id}-panel-${i}`}
            aria-selected={i === selected}
            tabIndex={i === selected ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => select(i)}
            onKeyDown={(event) => navigate(event, i)}
            className={cn(
              'relative px-3 py-2 text-small font-medium transition-colors -mb-px border-b-2 outline-none',
              i === selected
                ? 'border-brand-500 text-surface-900 dark:text-surface-100'
                : 'border-transparent text-surface-600 hover:text-surface-900 dark:text-surface-400 dark:hover:text-surface-100',
              'focus-visible:ring-2 focus-visible:ring-brand-500 rounded-t-md',
              tab.disabled && 'opacity-50 cursor-not-allowed'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {tabs.map((tab, i) => (
          <div
            key={i}
            role="tabpanel"
            id={`${id}-panel-${i}`}
            aria-labelledby={`${id}-tab-${i}`}
            hidden={i !== selected}
            tabIndex={i === selected ? 0 : -1}
            className="focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            {i === selected && tab.content}
          </div>
        ))}
      </div>
    </>
  );
}
