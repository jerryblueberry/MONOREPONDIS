import PropTypes from 'prop-types';
import { cn } from '../../lib/cn';

/**
 * Shared section chrome for timesheet + progress-note drawers.
 * Keeps heading rhythm and spacing consistent across admin/worker/client.
 */
export default function DrawerSection({ title, hint, actions, children, className }) {
  return (
    <section className={cn('flex flex-col gap-3', className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-body-sm font-medium text-fg-primary">{title}</h3>
          {hint ? <p className="mt-0.5 text-body-sm text-fg-secondary">{hint}</p> : null}
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

DrawerSection.propTypes = {
  title: PropTypes.string.isRequired,
  hint: PropTypes.node,
  actions: PropTypes.node,
  children: PropTypes.node,
  className: PropTypes.string,
};
