import React from 'react';
import PropTypes from 'prop-types';
import { CheckCircle2 } from 'lucide-react';
import AddOtherCertificate from '../../../../WorkerCertificateOnboarding/AddOtherCertificate';
import RequiredCertificationListItem from './RequiredCertificationListItem';
import { isCertFullyComplete } from '../utils/certificationHelpers';

const RequiredCertificationsTab = ({
  filteredRequiredCerts,
  selectedCerts,
  hasExistingCertifications,
  allRequiredCertsAdded,
  onAddCertification,
  onEditCertification,
  certDetailsVisible,
  isEditing,
  currentCertIndex,
  pendingCertTypeId,
  certForm,
  certifications,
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
  if (hasExistingCertifications && allRequiredCertsAdded()) {
    return (
      <div className="px-4 py-5 sm:px-6">
        <div
          role="status"
          className="flex items-start gap-3 rounded-md border border-border-success bg-bg-success-subtle px-4 py-3"
        >
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-fg-success" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-body-sm font-medium text-fg-primary">
              All required certifications are added
            </p>
            <p className="mt-1 text-body-sm text-fg-secondary">
              You can still attach optional documents below if needed.
            </p>
          </div>
        </div>
        <div className="mt-4">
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
    );
  }

  if (filteredRequiredCerts.length === 0) {
    return (
      <p className="px-4 py-8 text-center text-body-sm text-fg-secondary sm:px-6">
        No required certifications found based on your profile.
      </p>
    );
  }

  return (
    <div>
      <ul className="divide-y-0">
        {filteredRequiredCerts.map((cert) => {
          const certIsComplete = isCertFullyComplete(cert, selectedCerts);
          const certInList = selectedCerts.some(
            (item) => String(item.certificationType || '') === String(cert._id || ''),
          );
          return (
            <RequiredCertificationListItem
              key={cert._id}
              cert={cert}
              selectedCerts={selectedCerts}
              certIsComplete={certIsComplete}
              certInList={certInList}
              onAddCertification={onAddCertification}
              onEditCertification={onEditCertification}
              certDetailsVisible={certDetailsVisible}
              isEditing={isEditing}
              currentCertIndex={currentCertIndex}
              pendingCertTypeId={pendingCertTypeId}
              certForm={certForm}
              certifications={certifications}
            />
          );
        })}
      </ul>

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
  );
};

RequiredCertificationsTab.propTypes = {
  filteredRequiredCerts: PropTypes.array.isRequired,
  selectedCerts: PropTypes.array.isRequired,
  hasExistingCertifications: PropTypes.bool,
  allRequiredCertsAdded: PropTypes.func.isRequired,
  onAddCertification: PropTypes.func.isRequired,
  onEditCertification: PropTypes.func.isRequired,
  certDetailsVisible: PropTypes.bool,
  isEditing: PropTypes.bool,
  currentCertIndex: PropTypes.number,
  pendingCertTypeId: PropTypes.string,
  certForm: PropTypes.object,
  certifications: PropTypes.array,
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

export default RequiredCertificationsTab;
