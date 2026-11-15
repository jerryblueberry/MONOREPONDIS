import { FormDialog } from '../ui/dialog';
import { Button } from '../ui/button/button';

/**
 * Shared sign-out confirmation — FormDialog chrome from UX_UI.md.
 */
export function SignOutConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  confirming = false,
  actionLabel = 'Sign out',
}) {
  const close = () => {
    if (!confirming) onOpenChange?.(false);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !confirming) onOpenChange?.(false);
      }}
      title="Sign out"
      description="You will need to sign in again to access your account."
      onClose={close}
      closeDisabled={confirming}
      footer={(
        <div className="flex w-full flex-col gap-3 sm:ml-auto sm:w-auto sm:flex-row">
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="cursor-pointer"
            disabled={confirming}
            onClick={close}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="lg"
            destructive
            className="cursor-pointer"
            loading={confirming}
            onClick={onConfirm}
          >
            {actionLabel}
          </Button>
        </div>
      )}
    >
      <p className="text-body-sm text-fg-primary">
        Are you sure you want to sign out?
      </p>
    </FormDialog>
  );
}

export default SignOutConfirmDialog;
