import PropTypes from 'prop-types';
import { Badge } from '../../../ui/badge/badge';
import { statusVariant, labelOf } from '../../../admin/RecordCard';

const FLAGS = [
  ['identityVerified', 'Identity'],
  ['backgroundCheckPassed', 'Background'],
  ['skillsVerified', 'Skills'],
];

const VerificationStatusCard = ({ verificationDetail = {}, certStats = {} }) => {
  const overall = verificationDetail.overall || 'Unverified';
  const issueCount =
    (certStats.rejected || 0) + (certStats.expired || 0) + (certStats.pending || 0);

  return (
    <section aria-labelledby="overview-verification-heading" className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <h2 id="overview-verification-heading" className="min-w-0 text-body-md font-semibold text-fg-primary">
          Verification
        </h2>
        <Badge size="lg" variant={statusVariant(overall)} fill="subtle" className="shrink-0 capitalize">
          {labelOf(overall)}
        </Badge>
      </div>
      <ul className="mt-4 divide-y divide-border-default border-t border-border-default">
        {FLAGS.map(([key, label]) => {
          const ok = Boolean(verificationDetail[key]);
          return (
            <li key={key} className="flex items-center justify-between gap-3 py-2.5">
              <span className="text-body-sm text-fg-secondary">{label}</span>
              <Badge size="lg" variant={ok ? 'success' : 'gray'} fill="subtle" className="shrink-0">
                {ok ? 'Verified' : 'Pending'}
              </Badge>
            </li>
          );
        })}
      </ul>

      {issueCount > 0 ? (
        <p className="mt-4 text-body-sm text-fg-secondary">
          <span className="tabular-nums font-medium text-fg-primary">{issueCount}</span>
          {' '}certification item{issueCount === 1 ? '' : 's'} need review.
        </p>
      ) : null}
    </section>
  );
};

VerificationStatusCard.propTypes = {
  verificationDetail: PropTypes.object,
  certStats: PropTypes.object,
};

export default VerificationStatusCard;
