import React, { useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown } from 'lucide-react';
import AddOtherCertificate from '../../../../WorkerCertificateOnboarding/AddOtherCertificate';
import YourCertificationListItem from './YourCertificationListItem';
import { Badge } from '../../../../ui/badge/badge';

const YourCertificationsCard = ({
  selectedCerts,
  certificationTypes,
  requiredCerts,
  progress,
  onboardingData,
  onEditCertification,
  isCertComplete,
  otherCertifications,
  addOtherCertificate,
  removeOtherCertificate,
  uploadToCloudinary,
  DocumentTrackingService,
  deleteCloudinaryImage,
  currentStep,
  otherCertDrawerOpen,
  setOtherCertDrawerOpen,
  editingOtherCertIndex,
  setEditingOtherCertIndex,
}) => {
  const [open, setOpen] = useState(true);
  const hasCertifications = onboardingData?.data?.profile?.certifications?.length > 0
    || selectedCerts.length > 0;

  if (!hasCertifications) return null;

  const completeCount = selectedCerts.filter((cert) => isCertComplete(cert)).length;

  return (
    <section className="rounded-md border border-border-default bg-bg-primary">
      <button
        type="button"
        id="add-step-certifications-trigger"
        aria-expanded={open}
        aria-controls="add-step-certifications-panel"
        onClick={() => setOpen((next) => !next)}
        className="flex w-full cursor-pointer items-start gap-3 px-4 py-4 text-left sm:px-6 sm:py-5 focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-body-md font-semibold text-fg-primary">Your certifications</h2>
            <Badge
              size="lg"
              variant={progress === 100 ? 'success' : progress > 0 ? 'brand' : 'gray'}
              fill="subtle"
              className="tabular-nums"
            >
              {completeCount}/{selectedCerts.length || 0}
            </Badge>
          </div>
          <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
            Open an item to finish missing details or documents.
          </p>
          {!open ? (
            <div className="mt-3 rounded-sm border border-border-strong bg-bg-secondary px-3 py-3 sm:px-4">
              <p className="text-body-sm text-fg-secondary">Status</p>
              <p className="mt-0.5 text-body-md font-medium text-fg-primary">
                {selectedCerts.length === 0
                  ? 'No certifications added yet'
                  : completeCount === selectedCerts.length
                    ? `All ${selectedCerts.length} complete`
                    : `${completeCount} of ${selectedCerts.length} complete · ${progress}%`}
              </p>
            </div>
          ) : null}
        </div>
        <ChevronDown
          className={`mt-0.5 size-5 shrink-0 text-fg-secondary transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          id="add-step-certifications-panel"
          role="region"
          aria-labelledby="add-step-certifications-trigger"
          className="border-t border-border-default"
        >
          {selectedCerts.length > 0 ? (
            <ul>
              {selectedCerts.map((cert, index) => {
                const type = certificationTypes.find((item) => item._id === cert.certificationType);
                return (
                  <YourCertificationListItem
                    key={cert._id || `${cert.certificationType}-${index}`}
                    cert={cert}
                    certType={type}
                    isComplete={isCertComplete(cert)}
                    onEdit={() => onEditCertification(index)}
                  />
                );
              })}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-body-sm text-fg-secondary sm:px-6">
              No certifications added yet.
            </p>
          )}

          <div className="border-t border-border-default px-4 py-4 sm:px-6">
            <AddOtherCertificate
              otherCertifications={otherCertifications}
              addOtherCertificate={addOtherCertificate}
              removeOtherCertificate={removeOtherCertificate}
              uploadToCloudinary={uploadToCloudinary}
              DocumentTrackingService={DocumentTrackingService}
              deleteCloudinaryImage={deleteCloudinaryImage}
              currentStep={currentStep}
              otherCertDrawerOpen={otherCertDrawerOpen}
              setOtherCertDrawerOpen={setOtherCertDrawerOpen}
              editingOtherCertIndex={editingOtherCertIndex}
              setEditingOtherCertIndex={setEditingOtherCertIndex}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
};

YourCertificationsCard.propTypes = {
  selectedCerts: PropTypes.array.isRequired,
  certificationTypes: PropTypes.array.isRequired,
  requiredCerts: PropTypes.array.isRequired,
  progress: PropTypes.number.isRequired,
  onboardingData: PropTypes.object,
  onEditCertification: PropTypes.func.isRequired,
  isCertComplete: PropTypes.func.isRequired,
  activeTab: PropTypes.string,
  setActiveTab: PropTypes.func,
  otherCertifications: PropTypes.array,
  addOtherCertificate: PropTypes.func,
  removeOtherCertificate: PropTypes.func,
  uploadToCloudinary: PropTypes.func,
  DocumentTrackingService: PropTypes.object,
  deleteCloudinaryImage: PropTypes.func,
  currentStep: PropTypes.number,
  otherCertDrawerOpen: PropTypes.bool,
  setOtherCertDrawerOpen: PropTypes.func,
  editingOtherCertIndex: PropTypes.number,
  setEditingOtherCertIndex: PropTypes.func,
};

export default YourCertificationsCard;
