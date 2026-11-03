import React from 'react';
import PropTypes from 'prop-types';
import {
  AlertTriangle,
  Car,
  Check,
  FileCheck2,
  Globe,
  HeartPulse,
  IdCard,
  Landmark,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '../../../../ui/badge/badge';
import { formatFieldLabel } from '../utils/certificationHelpers';

const CATEGORY_ICONS = {
  Citizenship: IdCard,
  Identity: FileCheck2,
  Visa: Globe,
  Training: ShieldCheck,
  Industry: Shield,
  License: Car,
  Health: HeartPulse,
  Financial: Landmark,
};

const YourCertificationListItem = ({
  cert,
  certType,
  isComplete,
  onEdit,
}) => {
  const Icon = certType?.isVisa
    ? Globe
    : (certType?.category ? CATEGORY_ICONS[certType.category] : null) || ShieldCheck;

  const missingFields = (certType?.requiredFields || [])
    .filter((field) => !cert[field])
    .map((field) => formatFieldLabel(field));

  const isMissingDocuments = certType?.documentRequired
    && (!cert.documents || cert.documents.length === 0);

  return (
    <li className="border-b border-border-default last:border-b-0">
      <button
        type="button"
        onClick={onEdit}
        className="flex w-full cursor-pointer items-start gap-3 px-4 py-4 text-left hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] sm:px-6"
      >
        <span
          className={[
            'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm',
            isComplete
              ? 'bg-bg-success-subtle text-fg-success'
              : 'bg-bg-warning-subtle text-fg-warning',
          ].join(' ')}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-body-md font-medium text-fg-primary">
              {cert.certTypeName || certType?.name || 'Certification'}
            </span>
            {isComplete ? (
              <Badge size="lg" variant="success" fill="subtle" className="gap-1.5">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Completed
              </Badge>
            ) : null}
          </span>
          {!isComplete && (missingFields.length > 0 || isMissingDocuments) ? (
            <span className="mt-2 flex flex-wrap items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-fg-error" aria-hidden="true" />
              <span className="text-body-sm text-fg-error">Missing</span>
              {missingFields.map((field) => (
                <Badge key={field} size="lg" variant="error" fill="subtle">
                  {field}
                </Badge>
              ))}
              {isMissingDocuments ? (
                <Badge size="lg" variant="error" fill="subtle">Documents</Badge>
              ) : null}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
};

YourCertificationListItem.propTypes = {
  cert: PropTypes.object.isRequired,
  certType: PropTypes.object,
  isComplete: PropTypes.bool.isRequired,
  onEdit: PropTypes.func.isRequired,
};

export default YourCertificationListItem;
