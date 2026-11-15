import { CalendarDays, List } from 'lucide-react';
import { cn } from '../../lib/cn';

/**
 * List / calendar layout switch for care-record session surfaces.
 */
export default function ViewModeToggle({ value = 'list', onChange, className }) {
  const modes = [
    { id: 'list', label: 'List', icon: List },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  ];

  return (
    <div
      role="group"
      aria-label="View mode"
      className={cn(
        'inline-flex h-10 items-center rounded-sm border border-border-default bg-bg-secondary p-0.5',
        className,
      )}
    >
      {modes.map(({ id, label, icon: Icon }) => {
        const selected = value === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange?.(id)}
            className={cn(
              'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-body-sm font-medium transition-colors focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
              selected
                ? 'bg-bg-elevated text-fg-primary shadow-sm'
                : 'text-fg-secondary hover:text-fg-primary',
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
