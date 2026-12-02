import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Badge } from '../../../ui/badge/badge';
import { Button } from '../../../ui/button/button';
import { statusVariant, labelOf } from '../../../admin/RecordCard';

const RecentReferencesCard = ({ recentReferences = [], isLoading = false, stats = {} }) => {
  const navigate = useNavigate();
  const openCount = (stats.pending || 0) + (stats.inProgress || 0);

  return (
    <section aria-labelledby="overview-references-heading" className="flex h-full min-w-0 flex-col">
      <div className="flex min-h-11 items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="overview-references-heading" className="text-body-md font-semibold text-fg-primary">
            References
          </h2>
          <p className="mt-1 text-body-sm text-fg-secondary">
            <span className="tabular-nums font-medium text-fg-primary">{stats.total || 0}</span>
            {' '}total
            {openCount > 0 ? (
              <>
                {' · '}
                <span className="tabular-nums font-medium text-fg-warning">{openCount}</span>
                {' '}open
              </>
            ) : null}
          </p>
        </div>
        <Button
          type="button"
          variant="link"
          size="md"
          className="h-auto shrink-0 cursor-pointer px-0 py-0 text-fg-brand"
          trailingIcon={<ArrowRight aria-hidden="true" />}
          onClick={() => navigate('/work-history')}
        >
          View all
        </Button>
      </div>

      {isLoading ? (
        <div className="mt-4 grid gap-3">
          {[0, 1].map((key) => (
            <div key={key} className="h-14 animate-pulse rounded-sm bg-bg-tertiary" />
          ))}
        </div>
      ) : recentReferences.length === 0 ? (
        <div className="mt-4">
          <p className="text-body-sm text-fg-secondary">
            No references yet. Add them from work history.
          </p>
          <Button
            type="button"
            variant="link"
            size="md"
            className="mt-2 h-auto cursor-pointer px-0 py-0 text-fg-brand"
            trailingIcon={<ArrowRight aria-hidden="true" />}
            onClick={() => navigate('/work-history')}
          >
            Open work history
          </Button>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-border-default border-t border-border-default">
          {recentReferences.slice(0, 3).map((ref, index) => (
            <li
              key={`${ref.name}-${index}`}
              className="flex items-center justify-between gap-3 py-3.5"
            >
              <div className="min-w-0">
                <p className="truncate text-body-md font-medium text-fg-primary">{ref.name}</p>
                <p className="mt-0.5 truncate text-body-sm text-fg-secondary">
                  {ref.company || 'No company'}
                  {typeof ref.progress === 'number' ? (
                    <span className="tabular-nums"> · {ref.progress}%</span>
                  ) : null}
                </p>
              </div>
              <Badge size="lg" variant={statusVariant(ref.status)} fill="subtle" className="shrink-0">
                {labelOf(ref.status)}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

RecentReferencesCard.propTypes = {
  recentReferences: PropTypes.array,
  isLoading: PropTypes.bool,
  stats: PropTypes.object,
};

export default RecentReferencesCard;
