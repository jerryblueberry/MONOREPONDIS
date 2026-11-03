import React, { useMemo } from 'react';
import PropTypes from 'prop-types';
import { CircleAlert } from 'lucide-react';
import RequiredCertificationsTab from './RequiredCertificationsTab';
import YourCertificationsCard from './YourCertificationsCard';
import { Badge } from '../../../../ui/badge/badge';

const AddCertificationsStep = ({
  loading,
  requiredCerts,
  selectedCerts,
  certificationTypes,
  filteredRequiredCerts,
  activeTab,
  setActiveTab,
  progress,
  hasExistingCertifications,
  allRequiredCertsAdded,
  getRequiredCertsAddedCount,
  isCertComplete,
  addCertification,
  editCertification,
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
  onboardingData,
}) => {
  const addedCount = getRequiredCertsAddedCount();
  const requiredCount = requiredCerts.length;
  const complete = allRequiredCertsAdded();
  const remainingCount = Math.max(requiredCount - addedCount, 0);

  const content = useMemo(() => {
    if (loading) {
      return (
        <p className="rounded-md border border-border-default bg-bg-primary px-4 py-10 text-center text-body-sm text-fg-secondary sm:px-6" role="status">
          Loading certification requirements…
        </p>
      );
    }

    return (
      <>
        {!complete && selectedCerts.length > 0 ? (
          <div
            role="status"
            className="flex items-start gap-3 rounded-md border border-border-warning bg-bg-warning-subtle px-4 py-3"
          >
            <CircleAlert className="mt-0.5 h-5 w-5 shrink-0 text-fg-warning" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-body-sm font-medium text-fg-primary">
                {remainingCount} required{' '}
                {remainingCount === 1 ? 'certification' : 'certifications'} left
              </p>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Add each remaining item below to continue. Optional documents can wait.
              </p>
            </div>
          </div>
        ) : null}

        <section className="rounded-md border border-border-default bg-bg-primary">
          <div className="flex flex-col gap-3 border-b border-border-default px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="min-w-0">
              <h2 className="text-body-md font-medium text-fg-primary">Required certifications</h2>
              <p className="mt-1 text-body-sm text-fg-secondary">
                Items marked with * are required for your residency status.
              </p>
            </div>
            <Badge
              size="lg"
              variant={complete ? 'success' : addedCount > 0 ? 'brand' : 'gray'}
              fill="subtle"
              className="tabular-nums"
            >
              {addedCount}/{requiredCount}
            </Badge>
          </div>

          <RequiredCertificationsTab
            filteredRequiredCerts={filteredRequiredCerts}
            selectedCerts={selectedCerts}
            hasExistingCertifications={hasExistingCertifications}
            allRequiredCertsAdded={allRequiredCertsAdded}
            onAddCertification={addCertification}
            onEditCertification={editCertification}
            certDetailsVisible={certDetailsVisible}
            isEditing={isEditing}
            currentCertIndex={currentCertIndex}
            pendingCertTypeId={pendingCertTypeId}
            certForm={certForm}
            certifications={certifications}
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
        </section>

        <YourCertificationsCard
          selectedCerts={selectedCerts}
          certificationTypes={certificationTypes}
          requiredCerts={requiredCerts}
          progress={progress}
          onboardingData={onboardingData}
          onEditCertification={editCertification}
          isCertComplete={isCertComplete}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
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
      </>
    );
  }, [
    loading,
    complete,
    selectedCerts,
    requiredCount,
    addedCount,
    remainingCount,
    filteredRequiredCerts,
    hasExistingCertifications,
    allRequiredCertsAdded,
    addCertification,
    editCertification,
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
    certificationTypes,
    requiredCerts,
    progress,
    onboardingData,
    isCertComplete,
    activeTab,
    setActiveTab,
  ]);

  return (
    <div className="flex flex-col gap-6">
      <header className="min-w-0">
        <h1 className="text-display-xs font-semibold text-fg-primary">Add certifications</h1>
        <p className="mt-1 max-w-2xl text-body-sm text-fg-secondary">
          Add the documents required for your residency status. You can finish optional items later.
        </p>
      </header>
      {content}
    </div>
  );
};

AddCertificationsStep.propTypes = {
  loading: PropTypes.bool,
  requiredCerts: PropTypes.array,
  selectedCerts: PropTypes.array,
  certificationTypes: PropTypes.array,
  filteredRequiredCerts: PropTypes.array,
  activeTab: PropTypes.string,
  setActiveTab: PropTypes.func,
  progress: PropTypes.number,
  hasExistingCertifications: PropTypes.bool,
  allRequiredCertsAdded: PropTypes.func,
  getRequiredCertsAddedCount: PropTypes.func,
  isCertComplete: PropTypes.func,
  addCertification: PropTypes.func,
  editCertification: PropTypes.func,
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
  onboardingData: PropTypes.object,
};

export default AddCertificationsStep;
