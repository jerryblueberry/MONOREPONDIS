import React, { useEffect, useMemo, useState, useRef } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from "../../../api/axios";
import { format } from "date-fns";
import DocumentPreview from "../../../components/workerForm/Modals/DocumentPreview";
import { toast } from 'react-toastify';
import { Calendar, List } from 'lucide-react';
import WorkerDetailsHeader from '../../../components/workerDetails/WorkerDetailsHeader';
import WorkerDetailTabContent from '../../../components/workerDetails/WorkerDetailTabContent';
import AdminCertificationReviewDrawer from '../../../components/workerDetails/AdminCertificationReviewDrawer';
import AdminReferencesManageDrawer from '../../../components/workerDetails/AdminReferencesManageDrawer';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { actionClass, RecordTabs, StatusValue } from '../../../components/admin/RecordCard';
import { FormDialog } from '../../../components/ui/dialog';
import { Button } from '../../../components/ui/button/button';
import WeeklyAvailabilityCalendar from '../../../components/workerDashboard/components/WorkerDashboardAvailability/Components/DashboardAvailability/WeeklyAvailabilityCalendar';
import TimeslotList from '../../../components/workerDashboard/components/WorkerDashboardAvailability/Components/DashboardAvailability/TimeslotList';
import { DAYS_OF_WEEK } from '../../../components/workerDashboard/components/WorkerDashboardAvailability/Components/DashboardAvailability/scheduleShared';

const WORKER_PROFILE_TABS = ['Overview', 'Certifications', 'Availability', 'Health information', 'References and work history'];

const tabSlug = (label) =>
  String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const adminWorkerKey = (workerId) => ['admin-worker', workerId];

const slotHours = (start, end) => {
  if (!start || !end) return 0;
  const [startH, startM] = String(start).split(':').map(Number);
  const [endH, endM] = String(end).split(':').map(Number);
  if ([startH, startM, endH, endM].some((n) => Number.isNaN(n))) return 0;
  const diff = (endH * 60 + endM) - (startH * 60 + startM);
  return diff > 0 ? diff / 60 : 0;
};

/**
 * Admin worker profile. Also reused from /admin/users/:id for worker accounts
 * via workerId + breadcrumbItems + accountPanel props.
 */
const WorkerDetails = ({
  workerId: workerIdProp = null,
  breadcrumbItems = null,
  accountPanel = null,
} = {}) => {
  const { workerId: workerIdParam } = useParams();
  const workerId = workerIdProp || workerIdParam;
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const tabs = useMemo(
    () => (accountPanel ? ['Account', ...WORKER_PROFILE_TABS] : WORKER_PROFILE_TABS),
    [accountPanel],
  );
  const [activeTab, setActiveTab] = useState(0);
  const profileTabIndex = accountPanel ? activeTab - 1 : activeTab;
  const [availabilityView, setAvailabilityView] = useState('calendar');
  const [selectedCertification, setSelectedCertification] = useState(null);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [certificationStatus, setCertificationStatus] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectionDialog, setShowRejectionDialog] = useState(false);
  const [manageRefsOpen, setManageRefsOpen] = useState(false);
  const [verModalOpen, setVerModalOpen] = useState(false);
  const [verForm, setVerForm] = useState({
    identityVerified: false,
    skillsVerified: false,
    backgroundCheckPassed: false,
  });
  const [verLoading, setVerLoading] = useState(false);
  const [verError, setVerError] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const deleteTimeoutRef = useRef();

  const workerQuery = useQuery({
    queryKey: adminWorkerKey(workerId),
    queryFn: async () => {
      const response = await api.get(`/admin/workers/${workerId}`);
      return response.data.data;
    },
    enabled: Boolean(workerId),
    staleTime: 60_000,
    gcTime: 15 * 60_000,
  });

  const workerData = workerQuery.data || null;
  const loading = workerQuery.isLoading;
  const error = workerQuery.isError
    ? (workerQuery.error?.response?.data?.message || 'Failed to fetch worker details')
    : null;

  const setWorkerData = (updater) => {
    queryClient.setQueryData(adminWorkerKey(workerId), (prev) => {
      if (typeof updater === 'function') return updater(prev);
      return updater;
    });
  };

  useEffect(() => {
    const hash = String(location.hash || '').replace(/^#/, '');
    if (!hash) {
      const slug = tabSlug(tabs[activeTab]);
      if (slug) {
        navigate(
          { pathname: location.pathname, search: location.search, hash: slug },
          { replace: true },
        );
      }
      return;
    }
    const index = tabs.findIndex((tab) => tabSlug(tab) === hash);
    if (index >= 0 && index !== activeTab) setActiveTab(index);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to URL hash / tab catalog
  }, [location.hash, tabs]);

  useEffect(() => {
    if (!workerData?.verificationStatus) return;
    setVerForm({
      identityVerified: workerData.verificationStatus.identityVerified,
      skillsVerified: workerData.verificationStatus.skillsVerified,
      backgroundCheckPassed: workerData.verificationStatus.backgroundCheckPassed,
    });
  }, [workerData]);

  const handleTabChange = (index) => {
    setActiveTab(index);
    const slug = tabSlug(tabs[index]);
    if (!slug) return;
    navigate({ pathname: location.pathname, search: location.search, hash: slug }, { replace: true });
  };

  const handleBack = () => navigate(-1);
  const formatDate = (dateString) => !dateString ? "N/A" : format(new Date(dateString), "MMM dd, yyyy");

  const renderAvailabilitySchedule = () => {
    const { customTimeSlots = [], suburb, kmWillingToTravel } = workerData.availability || {};
    const groupedSlots = DAYS_OF_WEEK.reduce((acc, day) => {
      acc[day] = [];
      return acc;
    }, {});

    let totalSlots = 0;
    let totalMinutes = 0;
    customTimeSlots.forEach((slot) => {
      if (!groupedSlots[slot.dayOfWeek]) return;
      groupedSlots[slot.dayOfWeek].push(slot);
      totalSlots += 1;
      totalMinutes += slotHours(slot.startTime, slot.endTime) * 60;
    });

    const availableDays = DAYS_OF_WEEK.filter((day) => groupedSlots[day].length > 0).length;
    const totalHours = Math.round((totalMinutes / 60) * 10) / 10;
    const summaryRows = [
      ['Slots', <span key="slots" className="tabular-nums">{totalSlots}</span>],
      ['Hours / week', <span key="hours" className="tabular-nums">{totalHours}</span>],
      ['Days open', <span key="days" className="tabular-nums">{availableDays} of 7</span>],
      ['Location', suburb || 'Not set'],
      ['Travel radius', kmWillingToTravel != null && kmWillingToTravel !== ''
        ? <span key="km" className="tabular-nums">{kmWillingToTravel} km</span>
        : 'Not set'],
    ];

    return (
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <h2 className="text-ui-lg font-medium text-fg-primary">Availability</h2>
          <div
            className="inline-flex rounded-sm bg-bg-secondary p-1"
            role="tablist"
            aria-label="Schedule view"
          >
            <button
              type="button"
              role="tab"
              aria-selected={availabilityView === 'calendar'}
              onClick={() => setAvailabilityView('calendar')}
              className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-sm px-3 text-body-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                availabilityView === 'calendar'
                  ? 'bg-bg-brand-subtle font-medium text-fg-brand'
                  : 'text-fg-secondary hover:bg-bg-elevated'
              }`}
            >
              <Calendar className="size-4" aria-hidden="true" />
              Week
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={availabilityView === 'list'}
              onClick={() => setAvailabilityView('list')}
              className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-sm px-3 text-body-sm focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] ${
                availabilityView === 'list'
                  ? 'bg-bg-brand-subtle font-medium text-fg-brand'
                  : 'text-fg-secondary hover:bg-bg-elevated'
              }`}
            >
              <List className="size-4" aria-hidden="true" />
              List
            </button>
          </div>
        </div>

        <section
          className="border-b border-border-default pb-5"
          aria-label="Availability summary"
        >
          <dl className="flex flex-wrap gap-x-8 gap-y-4">
            {summaryRows.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-body-sm text-fg-secondary">{label}</dt>
                <dd
                  className={`mt-1 max-w-[16rem] truncate text-body-md font-semibold text-fg-primary ${
                    label === 'Location' && !suburb ? 'text-fg-warning' : ''
                  }`}
                  title={label === 'Location' && suburb ? suburb : undefined}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {availabilityView === 'calendar' ? (
          <WeeklyAvailabilityCalendar groupedSlots={groupedSlots} />
        ) : (
          <TimeslotList groupedSlots={groupedSlots} />
        )}
      </div>
    );
  };

  const handleStatusChange = async (newStatus) => {
    setCertificationStatus(newStatus);

    if (newStatus === 'Rejected') {
      setShowRejectionDialog(true);
      return;
    }

    await updateCertificationStatus(newStatus);
  };

  const handleCloseCertificationDrawer = () => {
    setSelectedCertification(null);
    setCertificationStatus('');
    setRejectionReason('');
    setShowRejectionDialog(false);
  };

  const handleDeleteCertification = async () => {
    if (!selectedCertification?.certificationType?._id) {
      toast.error('Certification type ID is missing');
      return;
    }
    try {
      setIsUpdating(true);
      await api.delete(
        `/admin/workers/${workerData.user._id}/certifications/${selectedCertification.certificationType._id}`,
      );
      toast.success('Certification deleted successfully');
      setWorkerData((prevData) => ({
        ...prevData,
        certifications: prevData.certifications.filter(
          (cert) =>
            cert.certificationType._id !== selectedCertification.certificationType._id,
        ),
      }));
      handleCloseCertificationDrawer();
    } catch (error) {
      toast.error(
        error.response?.data?.message || error.message || 'Failed to delete certification',
      );
    } finally {
      setIsUpdating(false);
    }
  };

  const updateCertificationStatus = async (status, reason = '') => {
    try {
      setIsUpdating(true);

      // Make sure we have the certification type ID
      if (!selectedCertification?.certificationType?._id) {
        throw new Error('Certification type ID is missing');
      }

      const response = await api.put(
        `/admin/workers/${workerData?.user?._id}/certifications/${selectedCertification.certificationType._id}/status`,
        {
          verificationStatus: status,
          rejectionReason: reason
        }
      );
      
      // Update the local state with the new status
      setWorkerData(prevData => ({
        ...prevData,
        certifications: prevData.certifications.map(cert => 
          cert.certificationType._id === selectedCertification.certificationType._id
            ? { 
                ...cert, 
                verificationStatus: status,
                rejectionReason: reason
              }
            : cert
        )
      }));

      setSelectedCertification((prev) =>
        prev
          ? { ...prev, verificationStatus: status, rejectionReason: reason }
          : prev,
      );
      toast.success('Certification status updated successfully');
      setCertificationStatus('');
      setRejectionReason('');
      setShowRejectionDialog(false);
    } catch (error) {
      console.error('Failed to update certification status:', error);
      toast.error(error.response?.data?.message || error.message || 'Failed to update certification status');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRejectionSubmit = () => {
    if (!rejectionReason.trim()) {
      toast.error('Please provide a reason for rejection');
      return;
    }
    updateCertificationStatus('Rejected', rejectionReason);
  };

  const getOverallStatus = () => {
    const { identityVerified, skillsVerified, backgroundCheckPassed } = verForm;
    if (identityVerified && skillsVerified && backgroundCheckPassed) return "Fully Verified";
    if (identityVerified && skillsVerified) return "Partially Verified";
    return "Unverified";
  };

  const handleVerModalOpen = () => setVerModalOpen(true);
  const handleVerModalClose = () => { setVerModalOpen(false); setVerError(""); };
  const handleVerChange = (field) => (e) => {
    setVerForm((prev) => ({ ...prev, [field]: e.target.checked }));
  };
  const handleVerSave = async () => {
    setVerLoading(true);
    setVerError("");
    try {
      await api.patch(`/admin/workers/${workerData.user._id}/verification-status`, verForm);
      await queryClient.invalidateQueries({ queryKey: adminWorkerKey(workerId) });
      setVerModalOpen(false);
    } catch (err) {
      setVerError(err.response?.data?.message || 'Failed to update status');
    } finally {
      setVerLoading(false);
    }
  };

  // Handler for deleting worker profile (production ready)
  const handleDeleteWorker = async () => {
    setDeleteLoading(true);
    
    try {
      // Show initial loading message
      toast.loading('Deleting worker profile and documents...', { id: 'delete-worker' });
      
      const response = await api.delete(`/admin/workers/${workerData.user._id}`);
      
      if (response.status === 200) {
        const { data } = response.data;
        
        // Show detailed success message based on what was deleted
        const deletionSummary = data.cloudinaryDeletions;
        let successMessage = 'Worker profile deleted successfully!';
        
        if (deletionSummary.cv === 'deleted' || 
            deletionSummary.certificationsDeleted > 0 || 
            deletionSummary.profileImage === 'deleted') {
          successMessage += ' All associated documents have been removed.';
        }
        
        // Dismiss loading toast and show success
        toast.dismiss('delete-worker');
        toast.success(successMessage);
        
        // Close modal first
        setDeleteModalOpen(false);
        
        // Navigate after ensuring all cleanup is complete
        // Add a small delay to ensure UI updates are processed
        setTimeout(() => {
          navigate('/admin-dashboard', { replace: true });
        }, 100);
        
      } else {
        throw new Error('Unexpected response status');
      }
      
    } catch (err) {
      // Dismiss loading toast
      toast.dismiss('delete-worker');
      
      const errorMessage = err.response?.data?.message || 
                          err.message || 
                          'Failed to delete worker profile.';
      
      console.error('Delete worker error:', err);
      toast.error(errorMessage);
      
      // Don't navigate on error - let user retry or handle the issue
      
    } finally {
      setDeleteLoading(false);
    }
  };
  // Cleanup timeout on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      if (deleteTimeoutRef.current) {
        clearTimeout(deleteTimeoutRef.current);
      }
    };
  }, []);

  if (loading) {
    return (
      <AdminPage mainClassName="overflow-hidden pb-0" contentClassName="min-h-0 flex-1">
        <p className="text-body-sm text-fg-secondary">Loading worker…</p>
      </AdminPage>
    );
  }
  if (error || !workerData) {
    return (
      <AdminPage mainClassName="overflow-hidden pb-0" contentClassName="min-h-0 flex-1">
        <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
          {error || 'This worker profile could not be opened.'}
        </div>
        <button type="button" className={actionClass} onClick={handleBack}>Go back</button>
      </AdminPage>
    );
  }

  const workerName = `${workerData.user?.firstName || ''} ${workerData.user?.lastName || ''}`.trim() || 'Worker';
  const crumbs = breadcrumbItems || [
    { label: 'Dashboard', onClick: () => navigate('/admin-dashboard') },
    { label: 'Workers', onClick: () => navigate('/admin/workers') },
    { label: workerName },
  ];

  return (
    <>
      <AdminPage mainClassName="overflow-hidden pb-0" contentClassName="min-h-0 flex-1 gap-0">
        <div className="shrink-0 space-y-6 pb-4">
          <AdminBreadcrumb items={crumbs} />
          <WorkerDetailsHeader workerData={workerData} />
        </div>

        <div className="flex min-h-0 flex-1 flex-col">
          <RecordTabs
            label="Worker records"
            tabs={tabs}
            value={activeTab}
            onChange={handleTabChange}
            className="shrink-0"
          />
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-10 pt-5">
            {accountPanel && activeTab === 0 ? (
              accountPanel
            ) : (
              <WorkerDetailTabContent
                activeTab={profileTabIndex}
                workerData={workerData}
                setSelectedCertification={setSelectedCertification}
                setSelectedDocument={setSelectedDocument}
                renderAvailabilitySchedule={renderAvailabilitySchedule}
                formatDate={formatDate}
                onManageReferences={() => setManageRefsOpen(true)}
              />
            )}

            <section className="mt-8 flex flex-col gap-3 border-t border-border-default pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-ui-lg font-medium text-fg-primary">Verification</h2>
                  <StatusValue value={workerData.verificationStatus?.overall} />
                </div>
                <p className="mt-1 text-body-sm text-fg-secondary">Identity, skills, and the background check.</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <button type="button" className="inline-flex h-10 cursor-pointer items-center justify-center rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]" onClick={() => setVerModalOpen(true)}>
                  Update verification
                </button>
                <button type="button" className="inline-flex h-10 cursor-pointer items-center justify-center rounded-sm border border-border-error bg-bg-elevated px-3 text-body-sm font-medium text-fg-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]" onClick={() => setDeleteModalOpen(true)}>
                  Delete profile
                </button>
              </div>
            </section>
          </div>
        </div>
      </AdminPage>
      {/* Dialogs and overlays (keep outside main content for proper overlay) */}
      {/* Modal for updating verification status */}
      {verModalOpen ? (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-bg-overlay p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !verLoading) handleVerModalClose(); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="verification-title" className="w-full max-w-md rounded-sm border border-border-default bg-bg-elevated p-5">
            <h2 id="verification-title" className="text-body-md font-medium text-fg-primary">Update verification</h2>
            <p className="mt-2 text-body-sm text-fg-secondary">These three checks set the status shown on the profile.</p>
            <div className="mt-4">
              {[
                ['identityVerified', 'Identity verified'],
                ['skillsVerified', 'Skills verified'],
                ['backgroundCheckPassed', 'Background check passed']
              ].map(([field, label]) => (
                <label key={field} className="flex cursor-pointer items-center justify-between gap-4 border-t border-border-default py-3 first:border-t-0">
                  <span className="text-body-md text-fg-primary">{label}</span>
                  <span className="relative inline-flex h-6 w-11 shrink-0">
                    <input
                      type="checkbox"
                      className="peer absolute inset-0 cursor-pointer opacity-0"
                      checked={verForm[field]}
                      disabled={verLoading}
                      onChange={handleVerChange(field)}
                    />
                    <span className="h-6 w-11 rounded-full bg-bg-switch-off peer-checked:bg-bg-brand-solid peer-focus-visible:shadow-[var(--shadow-glow-focus)]" />
                    <span className="pointer-events-none absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-bg-elevated transition-transform peer-checked:translate-x-5" />
                  </span>
                </label>
              ))}
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-border-default pt-4">
              <span className="text-body-sm text-fg-secondary">Result</span>
              <StatusValue value={getOverallStatus()} />
            </div>
            {verError ? <p className="mt-3 text-body-sm text-fg-error" role="alert">{verError}</p> : null}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={actionClass} onClick={handleVerModalClose} disabled={verLoading}>Cancel</button>
              <button type="button" className="inline-flex h-10 cursor-pointer items-center rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-60" onClick={handleVerSave} disabled={verLoading}>
                {verLoading ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <FormDialog
        open={showRejectionDialog}
        onOpenChange={(next) => {
          if (!next && !isUpdating) {
            setShowRejectionDialog(false);
            setRejectionReason('');
            setCertificationStatus('');
          }
        }}
        onClose={() => {
          if (isUpdating) return;
          setShowRejectionDialog(false);
          setRejectionReason('');
          setCertificationStatus('');
        }}
        closeDisabled={isUpdating}
        title="Rejection reason"
        description="This note is shared with the worker so they can correct the credential."
        footer={
          <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              disabled={isUpdating}
              onClick={() => {
                setShowRejectionDialog(false);
                setRejectionReason('');
                setCertificationStatus('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              destructive
              size="md"
              className="cursor-pointer"
              loading={isUpdating}
              onClick={handleRejectionSubmit}
            >
              Reject certification
            </Button>
          </div>
        }
      >
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-body-sm font-medium text-fg-primary">Reason for rejection</span>
          <textarea
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            disabled={isUpdating}
            rows={4}
            placeholder="Explain what needs to change"
            className="min-h-24 w-full resize-y rounded-sm border border-border-default bg-bg-secondary px-3 py-2.5 text-body-sm text-fg-primary placeholder:text-fg-tertiary hover:border-border-strong focus-visible:border-border-brand focus-visible:bg-bg-primary focus-visible:outline-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:text-fg-disabled"
          />
        </label>
      </FormDialog>

      {selectedDocument ? (
        <DocumentPreview
          document={selectedDocument.doc ? selectedDocument.doc : selectedDocument}
          certificateData={selectedDocument.certificate}
          onClose={() => setSelectedDocument(null)}
        />
      ) : null}

      {deleteModalOpen ? (
        <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-bg-overlay p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleteLoading) setDeleteModalOpen(false); }}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="delete-worker-dialog-title" className="w-full max-w-md rounded-sm border border-border-default bg-bg-elevated p-5">
            <h2 id="delete-worker-dialog-title" className="text-body-md font-medium text-fg-primary">Delete this worker profile?</h2>
            <p className="mt-2 text-body-sm text-fg-secondary">This removes the profile, certifications, and history. It cannot be undone.</p>
            {deleteLoading ? <p className="mt-3 text-body-sm text-fg-error">Deleting…</p> : null}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className={actionClass} onClick={() => setDeleteModalOpen(false)} disabled={deleteLoading}>Cancel</button>
              <button type="button" className="inline-flex h-10 cursor-pointer items-center rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)] disabled:cursor-not-allowed disabled:opacity-60" onClick={handleDeleteWorker} disabled={deleteLoading}>
                {deleteLoading ? 'Deleting…' : 'Delete profile'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <AdminCertificationReviewDrawer
        open={Boolean(selectedCertification)}
        certification={selectedCertification}
        workerId={workerData?.user?._id || workerId}
        workerDisplayName={workerName}
        updating={isUpdating}
        onClose={handleCloseCertificationDrawer}
        onStatusChange={handleStatusChange}
        onDelete={handleDeleteCertification}
        onPreviewDocument={(doc) =>
          setSelectedDocument({ doc, certificate: selectedCertification })
        }
        onReviewApplied={() => {
          queryClient.invalidateQueries({ queryKey: adminWorkerKey(workerId) })
        }}
      />

      <AdminReferencesManageDrawer
        open={manageRefsOpen}
        workerUserId={workerData?.user?._id}
        workerName={workerName}
        onClose={() => setManageRefsOpen(false)}
      />
    </>
  );
};

export default WorkerDetails;