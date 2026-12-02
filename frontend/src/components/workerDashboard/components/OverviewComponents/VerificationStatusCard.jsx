import PropTypes from 'prop-types';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { Badge } from '../../../ui/badge/badge';
import { Button } from '../../../ui/button/button';
import { statusVariant, labelOf } from '../../../admin/RecordCard';

const FLAGS = [
  ['identityVerified', 'Identity'],
  ['backgroundCheckPassed', 'Background'],
  ['skillsVerified', 'Skills'],
];

const VerificationStatusCard = ({
  verificationDetail = {},
  certStats = {},
  expiringNext = null,
  expiringWithin30Days = 0,
}) => {
  const navigate = useNavigate();
  const overall = verificationDetail.overall || 'Unverified';
  const issueCount =
    (certStats.rejected || 0) + (certStats.expired || 0) + (certStats.pending || 0);
  const expiringCount = Number(expiringWithin30Days || 0);
  const nextName = expiringNext?.name || expiringNext?.title || null;

  return (
    <section aria-labelledby="overview-verification-heading" className="min-w-0">
      <div className="flex min-h-11 items-start justify-between gap-3">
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

      {expiringCount > 0 ? (
        <p className="mt-4 text-body-sm text-fg-secondary">
          <span className="tabular-nums font-medium text-fg-warning">{expiringCount}</span>
          {' '}cert{expiringCount === 1 ? '' : 's'} expiring within 30 days
          {nextName ? (
            <>
              {' · next: '}
              <span className="font-medium text-fg-primary">{nextName}</span>
            </>
          ) : null}
          .
        </p>
      ) : null}

      {issueCount > 0 ? (
        <div className="mt-4">
          <p className="text-body-sm text-fg-secondary">
            <span className="tabular-nums font-medium text-fg-primary">{issueCount}</span>
            {' '}certification item{issueCount === 1 ? '' : 's'} need review.
          </p>
          <Button
            type="button"
            variant="link"
            size="md"
            className="mt-2 h-auto cursor-pointer px-0 py-0 text-fg-brand"
            trailingIcon={<ArrowRight aria-hidden="true" />}
            onClick={() => navigate('/my-certifications')}
          >
            Review certifications
          </Button>
        </div>
      ) : null}
    </section>
  );
};

VerificationStatusCard.propTypes = {
  verificationDetail: PropTypes.object,
  certStats: PropTypes.object,
  expiringNext: PropTypes.object,
  expiringWithin30Days: PropTypes.number,
};

export default VerificationStatusCard;
