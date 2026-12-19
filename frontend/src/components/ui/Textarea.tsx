import { TextareaHTMLAttributes, forwardRef, ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  label?: ReactNode;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, invalid, label, id, ...props }, ref) => {
    const generatedId = useId();
    const controlId = id ?? (label ? generatedId : undefined);
    const control = (
      <textarea
        ref={ref}
        id={controlId}
        className={cn(
          'w-full rounded-md border bg-white px-3 py-2 text-body text-surface-900 placeholder:text-surface-600 transition-colors dark:bg-surface-900 dark:text-surface-100 dark:placeholder:text-surface-500',
          'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 focus-visible:ring-offset-surface-50 dark:focus-visible:ring-offset-surface-950',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          invalid
            ? 'border-red-500/60 dark:border-red-500/70'
            : 'border-surface-300 hover:border-surface-400 dark:border-surface-700 dark:hover:border-surface-600',
          'min-h-[80px] resize-y',
          className
        )}
        {...props}
      />
    );
    return label ? (
      <div className="space-y-1.5 text-sm font-medium text-surface-700">
        <label htmlFor={controlId} className="block">
          {label}
          {props.required && (
            <span aria-hidden="true" className="ml-1 text-red-600">
              *
            </span>
          )}
        </label>
        {control}
      </div>
    ) : (
      control
    );
  }
);
Textarea.displayName = 'Textarea';
