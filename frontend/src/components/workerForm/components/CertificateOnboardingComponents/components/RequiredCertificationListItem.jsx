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
  Pencil,
  Plus,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '../../../../ui/badge/badge';
import { Button } from '../../../../ui/button/button';
import {
  formatFieldLabel,
  getMissingFields,
  getUserCertData,
  isWorkingWithChildrenCheck,
} from '../utils/certificationHelpers';

const sameCertTypeId = (left, right) => String(left || '') === String(right || '');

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

const RequiredCertificationListItem = ({
  cert,
  selectedCerts,
  certIsComplete,
  certInList,
  onAddCertification,
  onEditCertification,
  certDetailsVisible,
  isEditing,
  currentCertIndex,
  pendingCertTypeId,
  certForm,
  certifications,
}) => {
  const Icon = cert.isVisa ? Globe : (CATEGORY_ICONS[cert.category] || ShieldCheck);

  const handleOpen = () => {
    const idx = selectedCerts.findIndex((item) =>
      sameCertTypeId(item.certificationType, cert._id)
    );
    if (idx >= 0) onEditCertification(idx);
    else onAddCertification(cert._id);
  };

  const userCert = getUserCertData({
    certDetailsVisible,
    isEditing,
    currentCertIndex,
    selectedCerts,
    pendingCertTypeId,
    certForm,
    certifications,
    certId: cert._id,
  });

  const missingFields = !certIsComplete && certInList
    ? getMissingFields(cert, userCert, cert.documentRequired)
    : [];

  return (
    <li className="border-b border-border-default last:border-b-0">
      <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-6">
        <button
          type="button"
          onClick={handleOpen}
          aria-label={
            certIsComplete
              ? `Edit ${cert.name}`
              : certInList
                ? `Continue ${cert.name}`
                : `Add ${cert.name}`
          }
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-sm text-left hover:bg-bg-secondary focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
        >
          <span
            className={[
              'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-sm',
              certIsComplete
                ? 'bg-bg-success-subtle text-fg-success'
                : certInList
                  ? 'bg-bg-warning-subtle text-fg-warning'
                  : 'bg-bg-secondary text-fg-secondary',
            ].join(' ')}
            aria-hidden="true"
          >
            <Icon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="text-body-md font-medium text-fg-primary">{cert.name}</span>
              {!isWorkingWithChildrenCheck(cert) ? (
                <span className="text-fg-error" aria-hidden="true">*</span>
              ) : (
                <Badge size="lg" variant="gray" fill="subtle">Optional</Badge>
              )}
              {certIsComplete ? (
                <Badge size="lg" variant="success" fill="subtle" className="gap-1.5">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Completed
                </Badge>
              ) : null}
            </span>
            {missingFields.length > 0 ? (
              <span className="mt-2 flex flex-wrap items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-fg-error" aria-hidden="true" />
                <span className="text-body-sm text-fg-error">Missing</span>
                {missingFields.map((field) => (
                  <Badge key={field} size="lg" variant="error" fill="subtle">
                    {formatFieldLabel(field)}
                  </Badge>
                ))}
              </span>
            ) : certIsComplete ? (
              <span className="mt-1 block text-body-sm text-fg-secondary">
                Click to review or edit the saved details and documents.
              </span>
            ) : cert.description ? (
              <span className="mt-1 block text-body-sm text-fg-secondary line-clamp-2">
                {cert.description}
              </span>
            ) : null}
          </span>
        </button>

        <div className="shrink-0 sm:self-center">
          {certIsComplete ? (
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="w-full cursor-pointer sm:w-auto"
              leadingIcon={<Pencil aria-hidden="true" />}
              onClick={handleOpen}
            >
              Edit
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="md"
              className="w-full cursor-pointer sm:w-auto"
              leadingIcon={<Plus aria-hidden="true" />}
              onClick={handleOpen}
            >
              {certInList ? 'Continue' : 'Add'}
            </Button>
          )}
        </div>
      </div>
    </li>
  );
};

RequiredCertificationListItem.propTypes = {
  cert: PropTypes.object.isRequired,
  selectedCerts: PropTypes.array.isRequired,
  certIsComplete: PropTypes.bool.isRequired,
  certInList: PropTypes.bool.isRequired,
  onAddCertification: PropTypes.func.isRequired,
  onEditCertification: PropTypes.func.isRequired,
  certDetailsVisible: PropTypes.bool,
  isEditing: PropTypes.bool,
  currentCertIndex: PropTypes.number,
  pendingCertTypeId: PropTypes.string,
  certForm: PropTypes.object,
  certifications: PropTypes.array,
};

export default RequiredCertificationListItem;
