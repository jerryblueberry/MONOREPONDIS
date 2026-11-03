import { X } from 'lucide-react';
import { Dialog, DialogActions, DialogContent, DialogDescription, DialogTitle } from './dialog';

export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  banner,
  size = 'default',
  onClose,
  closeDisabled = false,
}) {
  const close = () => {
    if (onClose) onClose();
    else onOpenChange?.(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size={size}>
        <div className="flex items-start justify-between gap-4 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <DialogTitle className="text-body-lg sm:text-display-xs">{title}</DialogTitle>
            {description ? (
              <DialogDescription className="mt-1 max-w-2xl">{description}</DialogDescription>
            ) : null}
          </div>
          <button
            type="button"
            aria-label="Close"
            disabled={closeDisabled}
            onClick={close}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-sm text-fg-secondary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:text-fg-disabled sm:h-8 sm:w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {banner}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </div>
        {footer ? (
          <DialogActions className="flex-col items-stretch gap-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-center sm:px-6">
            {footer}
          </DialogActions>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
