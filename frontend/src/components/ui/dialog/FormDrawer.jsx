import { X } from 'lucide-react';
import * as AlertDialogPrimitive from '@radix-ui/react-alert-dialog';
import { cn } from '../../../lib/cn';
import { Dialog, DialogActions, DialogDescription, DialogTitle } from './dialog';

const MOTION = 'transition-transform duration-200 ease-out starting:translate-x-full motion-reduce:transition-none motion-reduce:starting:translate-x-0';

const WIDTH = {
  default: 'sm:w-[min(36rem,100vw)]',
  wide: 'sm:w-[min(48rem,100vw)]',
};

export function FormDrawer({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  banner,
  onClose,
  closeDisabled = false,
  size = 'default',
}) {
  const close = () => {
    if (onClose) onClose();
    else onOpenChange?.(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPrimitive.Portal>
        <AlertDialogPrimitive.Overlay className="fixed inset-0 z-[1100] bg-bg-overlay transition-opacity duration-200 ease-out starting:opacity-0 motion-reduce:transition-none" />
        <AlertDialogPrimitive.Content
          aria-modal="true"
          className={cn(
            'fixed z-[1110] flex h-dvh w-full max-w-none flex-col overflow-hidden rounded-none bg-bg-primary shadow-lg',
            'inset-0',
            'sm:inset-y-0 sm:right-0 sm:left-auto sm:border-l sm:border-border-default',
            WIDTH[size] || WIDTH.default,
            MOTION,
          )}
        >
          <div className="flex items-start justify-between gap-4 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 sm:pt-6">
            <div className="min-w-0">
              <DialogTitle className="text-body-lg sm:text-display-xs">{title}</DialogTitle>
              {description ? (
                <DialogDescription className="mt-1">{description}</DialogDescription>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="Close"
              disabled={closeDisabled}
              onClick={close}
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {banner}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {children}
          </div>
          {footer ? (
            <DialogActions className="flex-col items-stretch gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
              {footer}
            </DialogActions>
          ) : null}
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Portal>
    </Dialog>
  );
}
