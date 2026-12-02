import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Clock3, FileWarning, Info } from 'lucide-react';

const ICON_BY_TYPE = {
  profile_section: AlertTriangle,
  cert_issue: FileWarning,
  cert_expiry: Clock3,
  timesheet_draft: FileWarning,
  reference_pending: Clock3,
  availability: Clock3,
};

const ACTION_BY_TYPE = {
  profile_section: 'Continue profile',
  cert_issue: 'Review certifications',
  cert_expiry: 'Review certifications',
  timesheet_draft: 'Open timesheets',
  reference_pending: 'View references',
  availability: 'Set availability',
};

const TONE_BY_PRIORITY = {
  high: {
    iconWrap: 'bg-bg-error-subtle text-fg-error',
    Icon: AlertTriangle,
  },
  medium: {
    iconWrap: 'bg-bg-warning-subtle text-fg-warning',
    Icon: null,
  },
  low: {
    iconWrap: 'bg-bg-info-subtle text-fg-info',
    Icon: Info,
  },
};

const OverviewAlerts = ({ alerts = [] }) => {
  const navigate = useNavigate();
  if (!alerts.length) return null;

  return (
    <section aria-label="Action items" className="overflow-hidden rounded-sm border border-border-default bg-bg-elevated">
      <ul className="divide-y divide-border-default">
        {alerts.map((alert) => {
          const priority = alert.priority || 'medium';
          const tone = TONE_BY_PRIORITY[priority] || TONE_BY_PRIORITY.medium;
          const TypeIcon = ICON_BY_TYPE[alert.type] || AlertTriangle;
          const Icon = tone.Icon || TypeIcon;
          const actionLabel = ACTION_BY_TYPE[alert.type] || 'Review and update';

          return (
            <li key={`${alert.type}-${alert.message}`}>
              <button
                type="button"
                onClick={() => alert.href && navigate(alert.href)}
                aria-label={`${alert.message} ${actionLabel}`}
                className="group flex min-h-11 w-full cursor-pointer items-center gap-3 px-3 py-3 text-left hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] sm:px-4 sm:py-3.5"
              >
                <span
                  className={`inline-flex size-9 shrink-0 items-center justify-center rounded-sm ${tone.iconWrap}`}
                  aria-hidden="true"
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-body-sm font-medium text-fg-primary">
                    {alert.message}
                  </span>
                  <span className="mt-0.5 block text-body-sm text-fg-brand group-hover:underline">
                    {actionLabel}
                  </span>
                </span>
                <ArrowRight
                  className="size-4 shrink-0 text-fg-tertiary transition-transform group-hover:translate-x-0.5 group-hover:text-fg-brand"
                  aria-hidden="true"
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

OverviewAlerts.propTypes = {
  alerts: PropTypes.arrayOf(
    PropTypes.shape({
      type: PropTypes.string,
      message: PropTypes.string,
      href: PropTypes.string,
      priority: PropTypes.string,
    }),
  ),
};

export default OverviewAlerts;
