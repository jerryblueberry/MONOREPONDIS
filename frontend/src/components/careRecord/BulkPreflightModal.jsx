import { FormDialog } from '../ui/dialog';
import { Button } from '../ui/button/button';
import { messageForBlocker } from '../../constants/careRecordBlockers';

/**
 * Lists blocked bulk-approve rows before confirm.
 */
export default function BulkPreflightModal({
  open,
  onOpenChange,
  preflight,
  loading,
  onConfirm,
  onCancel,
}) {
  const approved = preflight?.approved || [];
  const forced = preflight?.forced || [];
  const blocked = preflight?.blocked || [];
  const approveCount = approved.length + forced.length;

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Bulk approve preflight"
      description="Review eligibility before confirming. Blocked rows will be skipped."
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button
            type="button"
            loading={loading}
            disabled={approveCount === 0}
            onClick={onConfirm}
          >
            Approve {approveCount} eligible
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-body-sm text-fg-secondary">
          {approveCount} eligible · {blocked.length} blocked
        </p>

        {blocked.length > 0 && (
          <div className="max-h-56 space-y-2 overflow-y-auto">
            {blocked.map((row) => (
              <div key={row.id} className="border-b border-border-default pb-2 last:border-0">
                <p className="text-body-sm font-medium text-fg-primary">
                  …{String(row.id).slice(-6).toUpperCase()}
                </p>
                <ul className="mt-1 list-disc pl-5">
                  {(row.blockers || [{ code: row.code, message: row.message }]).map((b) => (
                    <li key={`${row.id}-${b.code}`} className="text-body-sm text-fg-secondary">
                      {messageForBlocker(b.code, b.message)}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </FormDialog>
  );
}
