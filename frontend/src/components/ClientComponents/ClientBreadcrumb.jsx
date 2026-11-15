import { Fragment } from 'react';
import { Home } from 'lucide-react';

const ClientBreadcrumb = ({ items = [] }) => (
  <nav aria-label="breadcrumb">
    <ol className="flex flex-wrap items-center gap-2 text-body-sm text-fg-secondary">
      {items.map((item, index) => {
        const current = index === items.length - 1;
        return (
          <Fragment key={`${item.label}-${index}`}>
            {index > 0 && (
              <li aria-hidden="true" className="text-fg-tertiary">/</li>
            )}
            <li className={current ? 'font-medium text-fg-primary' : undefined}>
              {current || !item.onClick ? (
                item.label
              ) : (
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1 rounded-sm hover:text-fg-primary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                  onClick={item.onClick}
                >
                  {index === 0 && <Home className="h-4 w-4" aria-hidden="true" />}
                  {item.label}
                </button>
              )}
            </li>
          </Fragment>
        );
      })}
    </ol>
  </nav>
);

export default ClientBreadcrumb;
