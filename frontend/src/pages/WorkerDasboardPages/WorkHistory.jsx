import { useCallback, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import WorkerNavbar from '../../components/Navbar/WorkerNavbar';
import DashboardSidebar from '../../components/workerDashboard/components/DashboardSidebar/DashboardSidebar';
import WorkExperience from '../../components/workerDashboard/components/WorkHistoryComponents/WorkExperience';
import ProfessionalReferences from '../../components/workerDashboard/components/WorkHistoryComponents/ProfessionalReferences';
import CVResumeCard from '../../components/workerDashboard/components/WorkHistoryComponents/CVResumeCard';
import DynamicEditDrawer from '../../components/workerDashboard/components/WorkHistoryComponents/DynamicEditDrawer';
import DocumentPreview from '../../components/workerForm/Modals/DocumentPreview';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { useOnboardingQuery } from '../../stores/useOnboardingStore';
import { getCurrentUser } from '../../api/auth';
import { useWorkerReferences } from '../../hooks/useReferences';

const WorkHistory = () => {
  const { data: onboardingData, isLoading: isOnboardingLoading } = useOnboardingQuery();
  const [previewDocument, setPreviewDocument] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSection, setDrawerSection] = useState(null);
  const [drawerInitialData, setDrawerInitialData] = useState(null);
  const [drawerFocusIndex, setDrawerFocusIndex] = useState(null);

  const { data: user } = useQuery({
    queryKey: ['currentUser'],
    queryFn: getCurrentUser,
    staleTime: 10 * 60 * 1000,
  });

  const {
    data: workerRefsData,
    isLoading: isRefsLoading,
    isError: isRefsError,
    error: refsError,
    refetch: refetchRefs,
  } = useWorkerReferences(user?._id, { enabled: !!user });

  const onboardingRefs = useMemo(() => {
    try {
      return onboardingData?.data?.profile?.references || [];
    } catch {
      return [];
    }
  }, [onboardingData?.data?.profile?.references]);

  const apiReferences = useMemo(() => {
    try {
      return workerRefsData?.data?.references || [];
    } catch {
      return [];
    }
  }, [workerRefsData?.data?.references]);

  const displayReferences = useMemo(() => {
    if (!Array.isArray(onboardingRefs) || !Array.isArray(apiReferences)) {
      return [];
    }

    const apiRefsByEmail = new Map();
    apiReferences.forEach((ref) => {
      if (!ref) return;
      try {
        const email = ref.referenceInfo?.email?.toLowerCase()?.trim()
          || ref.email?.toLowerCase()?.trim();
        if (email) apiRefsByEmail.set(email, ref);
      } catch {
        // ignore invalid entry
      }
    });

    const merged = onboardingRefs
      .filter((ref) => ref && typeof ref === 'object')
      .map((onboardingRef, idx) => {
        if (!onboardingRef?.email) return null;
        const email = onboardingRef.email?.toLowerCase()?.trim();
        const apiRef = email ? apiRefsByEmail.get(email) : null;

        if (apiRef) {
          return {
            _id: apiRef._id,
            name: apiRef.referenceInfo?.name || onboardingRef.name,
            company: apiRef.referenceInfo?.company || onboardingRef.company,
            position: apiRef.referenceInfo?.position || onboardingRef.position,
            email: apiRef.referenceInfo?.email || onboardingRef.email,
            phone: apiRef.referenceInfo?.phone || onboardingRef.phone,
            status: apiRef.status || 'Pending',
            statusHistory: apiRef.statusHistory || [],
            progress: apiRef.progress || null,
            responses: apiRef.responses || [],
            emailTracking: apiRef.emailTracking || null,
            completedAt: apiRef.completedAt,
            createdAt: apiRef.createdAt,
            verificationToken: apiRef.verificationToken,
            verified: onboardingRef.verified || false,
          };
        }

        return {
          _id: onboardingRef._id || onboardingRef.email || `onboarding-${idx}`,
          name: onboardingRef.name,
          company: onboardingRef.company,
          position: onboardingRef.position,
          email: onboardingRef.email,
          phone: onboardingRef.phone,
          status: onboardingRef.verified ? 'Verified' : 'Pending',
          statusHistory: [],
          progress: null,
          responses: [],
          emailTracking: null,
          verified: onboardingRef.verified || false,
          isUnsynced: true,
        };
      })
      .filter(Boolean);

    apiReferences
      .filter((ref) => ref && typeof ref === 'object')
      .forEach((apiRef) => {
        const email = apiRef.referenceInfo?.email?.toLowerCase()?.trim()
          || apiRef.email?.toLowerCase()?.trim();
        const exists = merged.some((m) => m && m.email?.toLowerCase()?.trim() === email);
        if (!exists && email) {
          merged.push({
            _id: apiRef._id,
            name: apiRef.referenceInfo?.name,
            company: apiRef.referenceInfo?.company,
            position: apiRef.referenceInfo?.position,
            email: apiRef.referenceInfo?.email,
            phone: apiRef.referenceInfo?.phone,
            status: apiRef.status || 'Pending',
            statusHistory: apiRef.statusHistory || [],
            progress: apiRef.progress || null,
            responses: apiRef.responses || [],
            emailTracking: apiRef.emailTracking || null,
            completedAt: apiRef.completedAt,
            createdAt: apiRef.createdAt,
          });
        }
      });

    return merged;
  }, [onboardingRefs, apiReferences]);

  const workHistoryList = useMemo(
    () => onboardingData?.data?.profile?.workHistory || [],
    [onboardingData?.data?.profile?.workHistory],
  );

  const cvRaw = onboardingData?.data?.profile?.CV;
  const cvUrl = typeof cvRaw === 'string' ? cvRaw : (cvRaw?.url || null);
  const cvFileName = typeof cvRaw === 'object' && cvRaw ? cvRaw.fileName : null;

  const handleDocumentPreviewClick = useCallback((doc) => {
    if (!doc?.url) return;
    setPreviewDocument(doc);
  }, []);

  const closeDocumentPreview = useCallback(() => {
    setPreviewDocument(null);
  }, []);

  const handleDownload = useCallback((url) => {
    if (!url || typeof url !== 'string') return;
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = 'CV-Resume.pdf';
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      window.open(url, '_blank');
    }
  }, []);

  const handleEditClick = useCallback((sectionName, itemData = null) => {
    const sectionMap = {
      'Work Experience': 'work-experience',
      'Professional References': 'professional-references',
      'Resume / CV': 'resume-cv',
    };
    const sectionType = sectionMap[sectionName] || sectionName;
    let initialData = null;
    let focusIndex = null;

    if (sectionType === 'work-experience') {
      initialData = workHistoryList;
      if (itemData) {
        focusIndex = workHistoryList.findIndex((job) => (
          (itemData._id && job._id === itemData._id)
          || (job.title === itemData.title && job.company === itemData.company
            && job.startDate === itemData.startDate)
        ));
        if (focusIndex < 0) focusIndex = 0;
      }
    } else if (sectionType === 'professional-references') {
      initialData = displayReferences;
      if (itemData) {
        focusIndex = displayReferences.findIndex((ref) => (
          (itemData._id && ref._id === itemData._id)
          || (ref.email && itemData.email
            && ref.email.toLowerCase() === itemData.email.toLowerCase())
        ));
        if (focusIndex < 0) focusIndex = 0;
      }
    } else if (sectionType === 'resume-cv') {
      initialData = cvUrl;
    }

    setDrawerSection(sectionType);
    setDrawerInitialData(initialData);
    setDrawerFocusIndex(focusIndex);
    setDrawerOpen(true);
  }, [workHistoryList, displayReferences, cvUrl]);

  const handleDrawerClose = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  return (
    <>
      <WorkerNavbar />
      <div className="flex h-dvh flex-col overflow-hidden bg-bg-secondary pt-[84px] min-[769px]:pt-[70px]">
        <DashboardSidebar reserveSpace={false} />
        <main className="ml-[72px] flex min-h-0 w-[calc(100%-72px)] flex-1 flex-col overflow-y-auto px-4 pb-10 pt-6 transition-[margin,width] duration-200 ease-out min-[900px]:ml-[var(--worker-sidebar-width,280px)] min-[900px]:w-[calc(100%-var(--worker-sidebar-width,280px))]">
          {isOnboardingLoading ? (
            <div className="flex flex-1 items-center justify-center py-16">
              <LoadingSpinner
                size="lg"
                showLogo
                logoSize="md"
                text="Loading work history…"
              />
            </div>
          ) : (
            <div className="flex w-full flex-col gap-6">
              <header className="min-w-0 max-w-2xl">
                <h1 className="text-display-xs font-semibold text-fg-primary">Work History</h1>
                <p className="mt-2 text-body-sm text-fg-secondary">
                  Manage your experience, references, and resume.
                </p>
              </header>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)] lg:items-start">
                <div className="flex min-w-0 flex-col gap-6">
                  <WorkExperience
                    workHistory={workHistoryList}
                    isLoading={false}
                    onEditClick={() => handleEditClick('Work Experience')}
                  />

                  <ProfessionalReferences
                    references={displayReferences}
                    isLoading={isRefsLoading && onboardingRefs.length === 0}
                    isError={isRefsError && !displayReferences.length}
                    error={refsError}
                    onRetry={() => refetchRefs()}
                    onEditClick={() => handleEditClick('Professional References')}
                  />
                </div>

                <aside className="min-w-0 lg:sticky lg:top-6">
                  <CVResumeCard
                    cvUrl={cvUrl}
                    fileName={cvFileName}
                    onEdit={() => handleEditClick('Resume / CV')}
                    onPreview={handleDocumentPreviewClick}
                    onDownload={handleDownload}
                  />
                </aside>
              </div>
            </div>
          )}
        </main>
      </div>

      {previewDocument ? (
        <DocumentPreview
          document={previewDocument}
          onClose={closeDocumentPreview}
        />
      ) : null}

      <DynamicEditDrawer
        open={drawerOpen}
        onClose={handleDrawerClose}
        sectionType={drawerSection}
        initialData={drawerInitialData}
        focusIndex={drawerFocusIndex}
      />
    </>
  );
};

export default WorkHistory;
