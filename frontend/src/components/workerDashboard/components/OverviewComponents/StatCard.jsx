import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';

const StatCard = ({
  title,
  value,
  badges = [],
  navigateTo,
  isLoading = false,
  subtitle,
}) => {
  const navigate = useNavigate();
  const clickable = Boolean(navigateTo);
  const meta = subtitle || badges.map((b) => b.label).filter(Boolean).join(' · ') || null;

  if (isLoading) {
    return (
      <div className="min-w-0">
        <div className="h-3.5 w-16 animate-pulse rounded-sm bg-bg-tertiary" />
        <div className="mt-2 h-6 w-12 animate-pulse rounded-sm bg-bg-tertiary" />
        <div className="mt-2 h-3.5 w-20 animate-pulse rounded-sm bg-bg-tertiary" />
      </div>
    );
  }

  const body = (
    <>
      <dt className="text-body-sm text-fg-secondary">{title}</dt>
      <dd className="mt-1 text-body-md font-semibold tabular-nums text-fg-primary group-hover:text-fg-brand">
        {value}
      </dd>
      {meta ? (
        <dd className="mt-1 max-w-[14rem] truncate text-body-sm text-fg-tertiary" title={meta}>
          {meta}
        </dd>
      ) : (
        <dd className="mt-1 hidden text-body-sm sm:block sm:invisible" aria-hidden="true">
          &nbsp;
        </dd>
      )}
    </>
  );

  if (clickable) {
    return (
      <button
        type="button"
        onClick={() => navigate(navigateTo)}
        aria-label={`Open ${title}`}
        className="group min-w-0 cursor-pointer rounded-sm text-left focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
      >
        <dl>{body}</dl>
      </button>
    );
  }

  return <dl className="min-w-0">{body}</dl>;
};

StatCard.propTypes = {
  title: PropTypes.string.isRequired,
  value: PropTypes.node,
  icon: PropTypes.elementType,
  badges: PropTypes.arrayOf(
    PropTypes.shape({
      label: PropTypes.string.isRequired,
      variant: PropTypes.string,
    }),
  ),
  navigateTo: PropTypes.string,
  isLoading: PropTypes.bool,
  subtitle: PropTypes.string,
};

export default StatCard;
