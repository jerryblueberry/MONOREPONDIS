import { AlertTriangle, CheckCircle2, Info, Lock } from 'lucide-react';
import { Badge } from '../../ui/badge';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../../ui/select/select';
import { cn } from '../../../lib/cn';

/** Match Input lg: secondary fill, single brand border on focus, px-3. */
export const profileSelectTriggerClass = (error) =>
  cn(
    'w-full cursor-pointer bg-bg-secondary px-3',
    'focus-visible:border focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:shadow-none focus-visible:ring-0',
    error && 'border-border-error',
  );

/**
 * Select field that matches Paubha `Field` + `TextField` label/control rhythm
 * (`text-ui-sm` label, `h-12` control) so grid rows stay aligned.
 */
export const ProfileFieldSelect = ({
  label,
  value,
  onChange,
  options = [],
  error,
  name,
  disabled = false,
  placeholder = 'Select',
  description,
  required = false,
}) => {
  const labelId = `${name}-label`;
  return (
    <div className="flex min-w-0 w-full flex-col gap-1.5" data-field={name}>
      {label ? (
        <label
          id={labelId}
          className={cn(
            'text-ui-sm font-medium',
            disabled ? 'text-fg-disabled' : 'text-fg-primary',
          )}
        >
          {label}
          {required ? (
            <span className="text-fg-error" aria-hidden="true">
              {' '}
              *
            </span>
          ) : null}
        </label>
      ) : null}
      <SelectV2 value={value || undefined} onValueChange={onChange} disabled={disabled}>
        <SelectTriggerV2
          size="lg"
          aria-labelledby={label ? labelId : undefined}
          error={Boolean(error)}
          className={profileSelectTriggerClass(error)}
        >
          <SelectValue placeholder={placeholder} />
        </SelectTriggerV2>
        <SelectContentV2>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContentV2>
      </SelectV2>
      {error ? (
        <p className="text-ui-xs font-medium text-fg-error">{error}</p>
      ) : null}
      {!error && description ? (
        <p className="text-ui-xs font-medium text-fg-tertiary">{description}</p>
      ) : null}
    </div>
  );
};

export const SettingsCard = ({ title, description, children, footer = null }) => (
  <section className="rounded-md border border-border-default bg-bg-primary">
    <div className="border-b border-border-default px-4 py-4 sm:px-5">
      <h2 className="text-body-md font-medium text-fg-primary">{title}</h2>
      {description ? (
        <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">{description}</p>
      ) : null}
    </div>
    <div className="flex flex-col divide-y divide-border-default px-4 sm:px-5">{children}</div>
    {footer ? (
      <div className="border-t border-border-default px-4 py-4 sm:px-5">{footer}</div>
    ) : null}
  </section>
);

export const SettingsRow = ({ label, description, children, className, wide = false }) => (
  <div
    className={cn(
      'flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:gap-6',
      wide ? 'sm:justify-start' : 'sm:justify-between',
      className,
    )}
  >
    {label || description ? (
      <div className={cn('min-w-0', wide ? 'sm:w-44 sm:shrink-0' : 'sm:max-w-sm')}>
        {label ? <p className="text-body-sm font-medium text-fg-primary">{label}</p> : null}
        {description ? <p className="mt-1 text-body-sm text-fg-secondary">{description}</p> : null}
      </div>
    ) : null}
    <div className={cn('min-w-0 w-full', wide ? 'sm:flex-1' : 'sm:max-w-sm')}>{children}</div>
  </div>
);

export const SettingsToggle = ({ checked, onChange, disabled, label, description, id, className }) => (
  <div className={cn('flex items-start justify-between gap-4 py-4', className)}>
    <div className="min-w-0">
      <label htmlFor={id} className="text-body-sm font-medium text-fg-primary">
        {label}
      </label>
      {description ? <p className="mt-1 text-body-sm text-fg-secondary">{description}</p> : null}
    </div>
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative mt-0.5 h-7 w-12 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-50',
        checked
          ? 'border-border-brand bg-bg-brand-solid'
          : 'border-border-default bg-bg-tertiary',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute top-0.5 h-5 w-5 rounded-full bg-bg-primary shadow-sm transition-transform',
          checked ? 'left-6' : 'left-0.5',
        )}
      />
    </button>
  </div>
);

export const selectClass =
  'h-12 w-full appearance-none rounded-sm border border-border-default bg-bg-secondary px-3 text-body-sm text-fg-primary hover:border-border-strong focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:outline-none focus-visible:ring-0 focus-visible:shadow-none disabled:cursor-not-allowed disabled:text-fg-disabled';

const STATUS_BANNER = {
  success: {
    iconWrap: 'bg-bg-success-subtle text-fg-success',
    Icon: CheckCircle2,
    badgeVariant: 'success',
  },
  error: {
    iconWrap: 'bg-bg-error-subtle text-fg-error',
    Icon: AlertTriangle,
    badgeVariant: 'error',
  },
  warning: {
    iconWrap: 'bg-bg-warning-subtle text-fg-warning',
    Icon: AlertTriangle,
    badgeVariant: 'warning',
  },
  info: {
    iconWrap: 'bg-bg-brand-subtle text-fg-brand',
    Icon: Info,
    badgeVariant: 'brand',
  },
  locked: {
    iconWrap: 'bg-bg-secondary text-fg-secondary',
    Icon: Lock,
    badgeVariant: 'success',
  },
};

/**
 * Inline status callout for profile/settings shells.
 * Card chrome matches SettingsCard; semantic color lives on the icon (and badge).
 * Prefer `title` + body children; optional `badge` for a status pill on the right.
 */
export const StatusBanner = ({
  variant = 'info',
  title,
  badge,
  badgeVariant,
  children,
  className,
}) => {
  const config = STATUS_BANNER[variant] || STATUS_BANNER.info;
  const Icon = config.Icon;
  const resolvedBadgeVariant = badgeVariant || config.badgeVariant;

  const hasHeading = Boolean(title || badge);

  return (
    <div
      className={cn(
        'rounded-md border border-border-default bg-bg-primary px-4 py-3 sm:px-5',
        className,
      )}
      role="status"
    >
      <div className="flex gap-3">
        <span
          className={cn(
            'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm',
            config.iconWrap,
          )}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          {hasHeading ? (
            <div className="flex flex-wrap items-center gap-2">
              {title ? (
                <p className="text-body-sm font-medium text-fg-primary">{title}</p>
              ) : null}
              {badge ? (
                <Badge
                  variant={resolvedBadgeVariant}
                  fill="subtle"
                  size="lg"
                  className="capitalize"
                >
                  {badge}
                </Badge>
              ) : null}
            </div>
          ) : null}
          {children ? (
            <div
              className={cn(
                'text-body-sm text-fg-secondary',
                hasHeading ? 'mt-1' : null,
              )}
            >
              {children}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
