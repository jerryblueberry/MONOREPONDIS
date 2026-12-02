import { Badge } from '../ui/badge';
import { cn } from '../../lib/cn';

export const actionClass =
  'inline-flex h-10 cursor-pointer items-center rounded-sm border border-border-default bg-bg-elevated px-3 text-body-sm text-fg-primary hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:bg-bg-elevated disabled:text-fg-disabled';

export const labelOf = (value) => {
  if (!value) return '—';
  return String(value).replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
};

export const statusVariant = (value) => {
  const key = String(value || '').toLowerCase();
  if (['verified', 'fully verified', 'approved', 'completed', 'active'].includes(key)) return 'success';
  if (['rejected', 'expired', 'bounced', 'unverified'].includes(key)) return 'error';
  if (
    [
      'submitted',
      'pending',
      'pending_review',
      'partially verified',
      'inprogress',
      'emailsent',
      'viewed',
      'draft',
      'expiring soon',
      'expiring urgent',
    ].includes(key)
  ) {
    return 'warning';
  }
  return 'gray';
};

export const StatusValue = ({ value }) => (
  value ? <Badge variant={statusVariant(value)} size="lg" className="capitalize">{labelOf(value)}</Badge> : '—'
);

export const RecordCard = ({ title, children }) => (
  <article className="flex h-full flex-col rounded-sm border border-border-default bg-bg-elevated p-5">
    <h2 className="text-ui-lg font-medium text-fg-primary">{title}</h2>
    <div className="mt-4 flex flex-1 flex-col">{children}</div>
  </article>
);

export const RecordRows = ({ rows, compact = false }) => (
  <dl className={compact ? 'grid gap-2' : 'grid gap-4'}>
    {rows.filter((row) => row).map(([label, value]) => {
      const labelText = compact && !String(label).endsWith(':')
        ? `${label}:`
        : label
      return (
        <div
          key={label}
          className={
            compact
              ? 'grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2'
              : 'grid grid-cols-1 gap-1 sm:grid-cols-[9.5rem_minmax(0,1fr)] sm:items-baseline sm:gap-4'
          }
        >
          <dt className="shrink-0 text-body-sm text-fg-secondary">{labelText}</dt>
          <dd className="min-w-0 break-words text-body-md text-fg-primary tabular-nums">{value}</dd>
        </div>
      )
    })}
  </dl>
);

export const EmptyRecord = ({ children }) => (
  <p className="text-body-sm text-fg-secondary">{children}</p>
);

export const DetailHeader = ({ title, description, badges, actions }) => (
  <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
    <div className="min-w-0">
      <h1 className="text-display-xs font-semibold text-fg-primary">{title}</h1>
      {badges && <div className="mt-3 flex flex-wrap items-center gap-2">{badges}</div>}
      {description && (
        <p className="mt-2 max-w-2xl text-body-sm text-fg-secondary">{description}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </header>
);

/**
 * Underline record tab strip (UX_UI RecordTabs).
 * Label-width tabs, h-12, brand underline when selected. Wraps instead of scrolling.
 * Pass sticky for profile/settings shells so the strip stays under the navbar while main scrolls.
 */
export const RecordTabs = ({ label, tabs, value, onChange, sticky = false, className }) => (
  <div
    role="tablist"
    aria-label={label}
    className={cn(
      'flex flex-wrap gap-0 border-y border-border-default',
      sticky && 'sticky top-0 z-10 bg-bg-secondary',
      className,
    )}
  >
    {tabs.map((tab, index) => {
      const selected = value === index;
      return (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={selected}
          className={cn(
            '-mb-px inline-flex h-12 shrink-0 cursor-pointer items-center border-b-2 px-4 text-body-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
            selected
              ? 'border-border-brand font-medium text-fg-brand'
              : 'border-transparent text-fg-secondary hover:border-border-strong hover:text-fg-primary',
          )}
          onClick={() => onChange(index)}
        >
          {tab}
        </button>
      );
    })}
  </div>
);

/** Shared chrome for directory/filter rows — same height and fill as Input/DateField md. */
export const filterFieldClass =
  'h-10 w-full rounded-sm border border-border-default bg-bg-secondary px-3 text-body-sm text-fg-primary placeholder:text-fg-tertiary transition-colors hover:border-border-strong focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:border-border-disabled disabled:bg-bg-disabled disabled:text-fg-disabled';

export const filterSelectClass =
  'h-10 w-full cursor-pointer appearance-none rounded-sm border border-border-default bg-bg-secondary pl-3 pr-10 text-body-sm text-fg-primary transition-colors hover:border-border-strong focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:border-border-disabled disabled:bg-bg-disabled disabled:text-fg-disabled';

/** @deprecated Prefer filterSelectClass for filter bars; kept for existing detail selects. */
export const selectClass = filterSelectClass;
