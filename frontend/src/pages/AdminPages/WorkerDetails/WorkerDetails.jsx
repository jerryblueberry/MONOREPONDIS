import React, { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import api from "../../../api/axios";
import { format } from "date-fns";
import DocumentPreview from "../../../components/workerForm/Modals/DocumentPreview";
import { toast } from 'react-toastify';
import {
  Box,
  Typography,
  Grid,
  Chip,
  Button,
  Divider,
  Stack,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  TextField,
  CircularProgress,
} from "@mui/material";
import {
  School as SchoolIcon,
  Description as DescriptionIcon,
} from "@mui/icons-material";
import { Calendar, List } from 'lucide-react';
import WorkerDetailsHeader from '../../../components/workerDetails/WorkerDetailsHeader';
import WorkerDetailTabContent from '../../../components/workerDetails/WorkerDetailTabContent';
import AdminPage from '../../../components/admin/AdminPage';
import AdminBreadcrumb from '../../../components/admin/AdminBreadcrumb';
import { actionClass, RecordTabs, StatusValue } from '../../../components/admin/RecordCard';
import WeeklyAvailabilityCalendar from '../../../components/workerDashboard/components/WorkerDashboardAvailability/Components/DashboardAvailability/WeeklyAvailabilityCalendar';
import TimeslotList from '../../../components/workerDashboard/components/WorkerDashboardAvailability/Components/DashboardAvailability/TimeslotList';
import { DAYS_OF_WEEK } from '../../../components/workerDashboard/components/WorkerDashboardAvailability/Components/DashboardAvailability/scheduleShared';

const WORKER_PROFILE_TABS = ['Overview', 'Certifications', 'Availability', 'Health information', 'References and work history'];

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
  const [workerData, setWorkerData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState(0);
  const [availabilityView, setAvailabilityView] = useState('calendar');
  const tabs = accountPanel ? ['Account', ...WORKER_PROFILE_TABS] : WORKER_PROFILE_TABS;
  const profileTabIndex = accountPanel ? activeTab - 1 : activeTab;
  const [selectedCertification, setSelectedCertification] = useState(null);
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [certificationStatus, setCertificationStatus] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [showRejectionDialog, setShowRejectionDialog] = useState(false);
  const [verModalOpen, setVerModalOpen] = useState(false);
  const [verForm, setVerForm] = useState({
    identityVerified: workerData?.verificationStatus?.identityVerified || false,
    skillsVerified: workerData?.verificationStatus?.skillsVerified || false,
    backgroundCheckPassed: workerData?.verificationStatus?.backgroundCheckPassed || false,
  });
  const [verLoading, setVerLoading] = useState(false);
  const [verError, setVerError] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const deleteTimeoutRef = useRef();
  // REMOVE: theme, isMobile, mobileSidebarOpen, setMobileSidebarOpen

  useEffect(() => {
    const fetchWorkerDetails = async () => {
      try {
        setLoading(true);
        const response = await api.get(`/admin/workers/${workerId}`);
        setWorkerData(response.data.data);
        setError(null);
      } catch (err) {
        setError(err.response?.data?.message || "Failed to fetch worker details");
      } finally {
        setLoading(false);
      }
    };
    fetchWorkerDetails();
  }, [workerId]);

  useEffect(() => {
    if (workerData) {
      setVerForm({
        identityVerified: workerData.verificationStatus.identityVerified,
        skillsVerified: workerData.verificationStatus.skillsVerified,
        backgroundCheckPassed: workerData.verificationStatus.backgroundCheckPassed,
      });
    }
  }, [workerData]);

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

  const handleStatusChange = async (event) => {
    const newStatus = event.target.value;
    setCertificationStatus(newStatus);
    
    // If status is Rejected, show rejection reason dialog
    if (newStatus === 'Rejected') {
      setShowRejectionDialog(true);
      return;
    }

    await updateCertificationStatus(newStatus);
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

      // Show success toast
      toast.success('Certification status updated successfully');
      
      // Close the certification dialog
      setSelectedCertification(null);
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
      // Refetch worker data
      const response = await api.get(`/admin/workers/${workerData._id}`);
      setWorkerData(response.data.data);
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
      <AdminPage>
        <p className="text-body-sm text-fg-secondary">Loading worker…</p>
      </AdminPage>
    );
  }
  if (error || !workerData) {
    return (
      <AdminPage>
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
      <AdminPage>
        <AdminBreadcrumb items={crumbs} />
        <WorkerDetailsHeader workerData={workerData} />

        <section className="flex flex-col gap-5">
          <RecordTabs
            label="Worker records"
            tabs={tabs}
            value={activeTab}
            onChange={setActiveTab}
          />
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
            />
          )}
        </section>

        <section className="flex flex-col gap-3 border-t border-border-default pt-5 sm:flex-row sm:items-center sm:justify-between">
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
      {/* Rejection Reason Dialog */}
      <Dialog
        open={showRejectionDialog}
        onClose={() => {
          setShowRejectionDialog(false);
          setRejectionReason('');
          setCertificationStatus('');
        }}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Rejection Reason</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Reason for Rejection"
            type="text"
            fullWidth
            multiline
            rows={4}
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
            disabled={isUpdating}
          />
        </DialogContent>
        <DialogActions>
          <Button 
            onClick={() => {
              setShowRejectionDialog(false);
              setRejectionReason('');
              setCertificationStatus('');
            }}
            disabled={isUpdating}
          >
            Cancel
          </Button>
          <Button 
            onClick={handleRejectionSubmit}
            variant="contained"
            color="error"
            disabled={isUpdating}
          >
            {isUpdating ? <CircularProgress size={24} /> : 'Submit'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Document Preview */}
      {selectedDocument && (
        <DocumentPreview
          document={selectedDocument.doc ? selectedDocument.doc : selectedDocument}
          certificateData={selectedDocument.certificate}
          onClose={() => setSelectedDocument(null)}
        />
      )}

      {/* Delete Worker Profile Dialog */}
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

      {/* Certification Details Dialog */}
      <Dialog
        open={Boolean(selectedCertification)}
        onClose={() => {
          setSelectedCertification(null);
          setCertificationStatus('');
          setRejectionReason('');
          setShowRejectionDialog(false);
        }}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 4,
            p: 0,
            m: 1,
            maxWidth: { xs: '95vw', sm: 600 },
          },
        }}
      >
        {selectedCertification && (
          <Box>
            {/* Header */}
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                px: 3,
                py: 2.5,
                bgcolor: 'primary.light',
                borderTopLeftRadius: 16,
                borderTopRightRadius: 16,
                borderBottom: '1px solid',
                borderColor: 'divider',
              }}
            >
              <SchoolIcon sx={{ fontSize: 40, color: 'primary.main' }} />
              <Box sx={{ flex: 1 }}>
                <Typography variant="h6" fontWeight={700}>
                  {selectedCertification.certificationType.name}
                </Typography>
                <Typography variant="subtitle2" color="text.secondary">
                  {selectedCertification.certificationType.description}
                </Typography>
              </Box>
              <Chip
                label={selectedCertification.verificationStatus}
                color={
                  selectedCertification.verificationStatus === 'Verified'
                    ? 'success'
                    : selectedCertification.verificationStatus === 'Rejected'
                    ? 'error'
                    : selectedCertification.verificationStatus === 'Expiring Soon'
                    ? 'warning'
                    : 'primary'
                }
                size="medium"
                sx={{ fontWeight: 600, fontSize: '1rem' }}
              />
            </Box>

            {/* Details & Actions */}
            <Box sx={{ px: { xs: 2, sm: 4 }, py: 3 }}>
              <Grid container spacing={3}>
                {/* Details Section */}
                <Grid item xs={12} sm={7}>
                  <Stack spacing={2}>
                    <Box>
                      <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                        Details
                      </Typography>
                      <Grid container spacing={1}>
                        {selectedCertification.number && (
                          <Grid item xs={12} sm={6}>
                            <Typography variant="body2">
                              <strong>Number:</strong> {selectedCertification.number}
                            </Typography>
                          </Grid>
                        )}
                        {selectedCertification.issuer && (
                          <Grid item xs={12} sm={6}>
                            <Typography variant="body2">
                              <strong>Issuer:</strong> {selectedCertification.issuer}
                            </Typography>
                          </Grid>
                        )}
                        {selectedCertification.issuedDate && (
                          <Grid item xs={12} sm={6}>
                            <Typography variant="body2">
                              <strong>Issued:</strong> {formatDate(selectedCertification.issuedDate)}
                            </Typography>
                          </Grid>
                        )}
                        {selectedCertification.expiryDate && (
                          <Grid item xs={12} sm={6}>
                            <Typography variant="body2">
                              <strong>Expires:</strong> {formatDate(selectedCertification.expiryDate)}
                            </Typography>
                          </Grid>
                        )}
                        {selectedCertification.degree && (
                          <Grid item xs={12} sm={6}>
                            <Typography variant="body2">
                              <strong>Degree:</strong> {selectedCertification.degree}
                            </Typography>
                          </Grid>
                        )}
                      </Grid>
                    </Box>
                    {selectedCertification.documents && selectedCertification.documents.length > 0 && (
                      <Box>
                        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                          Documents
                        </Typography>
                        <Stack direction="row" spacing={1} flexWrap="wrap">
                          {selectedCertification.documents.map((doc, index) => (
                            <Button
                              key={index}
                              variant="outlined"
                              size="small"
                              startIcon={<DescriptionIcon />}
                              sx={{ mb: 1 }}
                              onClick={e => {
                                e.stopPropagation();
                                setSelectedDocument({ doc, certificate: selectedCertification });
                              }}
                            >
                              {doc.fileName || `Document ${index + 1}`}
                            </Button>
                          ))}
                        </Stack>
                      </Box>
                    )}
                  </Stack>
                </Grid>
                {/* Actions Section */}
                <Grid item xs={12} sm={5}>
                  <Stack spacing={2} alignItems={{ xs: 'stretch', sm: 'flex-end' }}>
                    <FormControl fullWidth sx={{ minWidth: 180 }}>
                      <InputLabel id="certification-status-label">Status</InputLabel>
                      <Select
                        labelId="certification-status-label"
                        id="certification-status"
                        value={selectedCertification?.verificationStatus}
                        label="Status"
                        onChange={handleStatusChange}
                        disabled={isUpdating}
                      >
                        <MenuItem value="Pending">Pending</MenuItem>
                        <MenuItem value="Verified">Verified</MenuItem>
                        <MenuItem value="Rejected">Rejected</MenuItem>
                        <MenuItem value="Expiring Soon">Expiring Soon</MenuItem>
                        <MenuItem value="Expired">Expired</MenuItem>
                      </Select>
                    </FormControl>
                    <Button
                      onClick={async () => {
                        if (!selectedCertification?.certificationType?._id) {
                          toast.error('Certification type ID is missing');
                          return;
                        }
                        try {
                          setIsUpdating(true);
                          console.log("WORKer id",workerData?.user?._id);
                          console.log("Certification Id",selectedCertification?.certificationType?._id)
                          await api.delete(`/admin/workers/${workerData.user._id}/certifications/${selectedCertification.certificationType._id}`);
                          toast.success('Certification deleted successfully');
                          // Remove the deleted certification from local state
                          setWorkerData(prevData => ({
                            ...prevData,
                            certifications: prevData.certifications.filter(cert => cert.certificationType._id !== selectedCertification.certificationType._id)
                          }));
                          setSelectedCertification(null);
                        } catch (error) {
                          toast.error(error.response?.data?.message || error.message || 'Failed to delete certification');
                        } finally {
                          setIsUpdating(false);
                        }
                      }}
                      variant="outlined"
                      color="error"
                      disabled={isUpdating}
                      sx={{ fontWeight: 600, borderRadius: 2, py: 1 }}
                    >
                      {isUpdating ? <CircularProgress size={20} color="error" /> : 'Delete'}
                    </Button>
                    {isUpdating && (
                      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 1 }}>
                        <CircularProgress size={24} />
                      </Box>
                    )}
                  </Stack>
                </Grid>
              </Grid>
            </Box>

            {/* Footer */}
            <Box sx={{ px: 3, py: 2, borderTop: '1px solid', borderColor: 'divider', display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
              <Button
                onClick={() => {
                  setSelectedCertification(null);
                  setCertificationStatus('');
                  setRejectionReason('');
                  setShowRejectionDialog(false);
                }}
                disabled={isUpdating}
                variant="contained"
                color="primary"
                sx={{ fontWeight: 600, borderRadius: 2 }}
              >
                Close
              </Button>
            </Box>
          </Box>
        )}
      </Dialog>
    </>
  );
};

export default WorkerDetails;