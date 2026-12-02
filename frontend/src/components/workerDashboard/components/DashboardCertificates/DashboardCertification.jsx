import { useCallback, useMemo, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Clock3,
  FilePlus2,
  Layers,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '../../../ui/badge';
import { Button } from '../../../ui/button/button';
import DocumentPreview from '../../../workerForm/Modals/DocumentPreview';
import CertificationEditorDrawer from '../../../certifications/CertificationEditorDrawer';
import OtherCertificationEditorDrawer from '../../../certifications/OtherCertificationEditorDrawer';
import { applyOtherCertificationToOnboardingCache } from '../../../certifications/otherCertCache';
import { deleteOtherCertificationById } from '../../../../api/axios';
import { onboardingApi } from '../../../../stores/useOnboardingStore';
import CertificationListRow from './CertificationListRow';
import {
  getComputedStatus,
  isExpiredCert,
  isExpiringSoonDate,
  shouldShowEdit,
} from './certHelpers';

const TAB_ICONS = {
  professional: ShieldCheck,
  other: Layers,
  expired: AlertTriangle,
  expiring: Clock3,
};

const tabCountVariant = (tabId, count, selected) => {
  if (selected) return 'brand';
  if (tabId === 'expired' && count > 0) return 'error';
  if (tabId === 'expiring' && count > 0) return 'warning';
  return 'gray';
};

/** Segmented toggle: equal segments + sliding elevated pill. */
const CertTabs = ({ tabs, value, onChange }) => {
  const count = tabs.length || 1;

  return (
    <div
      role="tablist"
      aria-label="Certification sections"
      className="relative grid w-full grid-cols-4 gap-1 p-1"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 left-1 z-0 rounded-sm bg-bg-brand-subtle transition-transform duration-200 ease-out"
        style={{
          width: `calc((100% - 0.5rem - ${(count - 1) * 0.25}rem) / ${count})`,
          transform: `translateX(calc(${value} * (100% + 0.25rem)))`,
        }}
      />

      {tabs.map((tab, index) => {
        const selected = value === index;
        const Icon = TAB_ICONS[tab.id] || ShieldCheck;
        const countVariant = tabCountVariant(tab.id, tab.count, selected);
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`cert-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`cert-panel-${tab.id}`}
            onClick={() => onChange(index)}
            className={[
              'relative z-10 inline-flex h-11 min-w-0 cursor-pointer items-center justify-center gap-1 rounded-sm px-1.5 text-body-sm transition-colors sm:h-12 sm:gap-2 sm:px-3',
              'focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]',
              selected
                ? 'font-medium text-fg-brand'
                : 'text-fg-secondary hover:text-fg-primary',
            ].join(' ')}
          >
            <Icon
              className={[
                'hidden h-4 w-4 shrink-0 lg:block',
                selected ? 'text-fg-brand' : 'text-fg-tertiary',
              ].join(' ')}
              aria-hidden="true"
            />
            <span className="truncate sm:hidden">{tab.shortLabel || tab.label}</span>
            <span className="hidden truncate sm:inline">{tab.label}</span>
            <Badge
              variant={countVariant}
              size="lg"
              fill={selected ? 'solid' : 'outline'}
              className="min-w-6 shrink-0 justify-center px-1.5 tabular-nums sm:min-w-7 sm:px-2"
            >
              {tab.count}
            </Badge>
          </button>
        );
      })}
    </div>
  );
};

CertTabs.propTypes = {
  tabs: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    label: PropTypes.string.isRequired,
    shortLabel: PropTypes.string,
    count: PropTypes.number.isRequired,
  })).isRequired,
  value: PropTypes.number.isRequired,
  onChange: PropTypes.func.isRequired,
};

const EmptyPanel = ({ title, description, action }) => (
  <div className="flex flex-col items-start gap-3 py-8 sm:items-center sm:py-12 sm:text-center">
    <span className="inline-flex size-11 items-center justify-center rounded-sm bg-bg-secondary text-fg-secondary">
      <ShieldCheck className="h-5 w-5" aria-hidden="true" />
    </span>
    <div className="max-w-md">
      <p className="text-body-md font-medium text-fg-primary">{title}</p>
      <p className="mt-1 text-body-sm text-fg-secondary">{description}</p>
    </div>
    {action}
  </div>
);

EmptyPanel.propTypes = {
  title: PropTypes.string.isRequired,
  description: PropTypes.string.isRequired,
  action: PropTypes.node,
};

const DashboardCertification = ({ onboardingData }) => {
  const queryClient = useQueryClient();
  const lastPrefetchAtRef = useRef(0);
  const today = useMemo(() => new Date(), []);

  const [activeTab, setActiveTab] = useState(0);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorTypeId, setEditorTypeId] = useState(null);
  const [replaceCertId, setReplaceCertId] = useState(null);
  const [otherEditorOpen, setOtherEditorOpen] = useState(false);
  const [otherEditorId, setOtherEditorId] = useState(null);
  const [otherMode, setOtherMode] = useState('edit');
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState('');

  const certifications = useMemo(
    () => (onboardingData?.data?.profile?.certifications || []).filter((c) => !c?.supersededAt),
    [onboardingData],
  );
  const otherCertifications = useMemo(
    () => (onboardingData?.data?.profile?.otherCertifications || []).filter((c) => !c?.supersededAt),
    [onboardingData],
  );

  const expiredCertifications = useMemo(
    () => [...certifications, ...otherCertifications].filter((item) => isExpiredCert(item, today)),
    [certifications, otherCertifications, today],
  );

  const expiringSoonCertifications = useMemo(
    () => [...certifications, ...otherCertifications].filter((cert) => {
      if (isExpiredCert(cert, today)) return false;
      const status = getComputedStatus(cert, today);
      if (status === 'expiring soon') return true;
      return status === 'verified' && isExpiringSoonDate(cert.expiryDate, today);
    }),
    [certifications, otherCertifications, today],
  );

  const tabs = [
    { id: 'professional', label: 'Certifications', shortLabel: 'Certs', count: certifications.length },
    { id: 'other', label: 'Other', shortLabel: 'Other', count: otherCertifications.length },
    { id: 'expired', label: 'Expired', shortLabel: 'Expired', count: expiredCertifications.length },
    { id: 'expiring', label: 'Expiring soon', shortLabel: 'Expiring', count: expiringSoonCertifications.length },
  ];

  const panelCopy = [
    {
      title: 'Professional certifications',
      emptyTitle: 'No professional certifications yet',
      emptyDescription: 'Required credentials from onboarding will show up here.',
    },
    {
      title: 'Other certifications',
      emptyTitle: 'No other certifications yet',
      emptyDescription: 'Add training or extras that sit outside the required set.',
    },
    {
      title: 'Expired certifications',
      emptyTitle: 'Nothing expired',
      emptyDescription: 'Expired credentials will appear here when dates pass.',
    },
    {
      title: 'Expiring soon',
      emptyTitle: 'Nothing expiring soon',
      emptyDescription: 'Credentials due within 90 days will appear here.',
    },
  ];

  const prefetchOnboarding = useCallback(() => {
    const now = Date.now();
    if (now - lastPrefetchAtRef.current < 2000) return;
    const state = queryClient.getQueryState(['onboarding']);
    if (state?.dataUpdatedAt && now - state.dataUpdatedAt < 2 * 60 * 1000) return;
    lastPrefetchAtRef.current = now;
    queryClient.prefetchQuery({
      queryKey: ['onboarding'],
      queryFn: onboardingApi.fetchOnboardingProgress,
      staleTime: 5 * 60 * 1000,
    }).catch(() => {});
  }, [queryClient]);

  const openProfessional = useCallback((cert) => {
    const typeId = cert?.certificationType?._id || cert?.certificationType;
    if (!typeId) return;
    setReplaceCertId(null);
    setEditorTypeId(typeId);
    setEditorOpen(true);
  }, []);

  const openOther = useCallback((cert) => {
    const oid = cert?._id || cert?.id;
    if (!oid) return;
    setOtherMode('edit');
    setOtherEditorId(oid);
    setOtherEditorOpen(true);
  }, []);

  const openReplace = useCallback((cert, kind) => {
    if (kind === 'other') {
      const oid = cert?._id || cert?.id;
      if (!oid) return;
      setOtherMode('replace');
      setOtherEditorId(oid);
      setOtherEditorOpen(true);
      return;
    }
    const typeId = cert?.certificationType?._id || cert?.certificationType;
    const certId = cert?._id || cert?.id || cert?.documentKey;
    if (!typeId || !certId) return;
    setReplaceCertId(String(certId));
    setEditorTypeId(typeId);
    setEditorOpen(true);
  }, []);

  const addOther = useCallback(() => {
    setOtherMode('create');
    setOtherEditorId(null);
    setOtherEditorOpen(true);
  }, []);

  // Drawers already patch/invalidate onboarding; keep this as a no-op hook for callers.
  const handleSaved = useCallback(() => {}, []);

  const handleDeleteOther = useCallback(async (cert) => {
    const oid = cert?._id || cert?.id;
    if (!oid) return;
    if (!window.confirm('Delete this other certification? This cannot be undone.')) return;
    setDeletingId(oid);
    setActionError('');
    try {
      const res = await deleteOtherCertificationById(oid);
      if (!res?.data?.success) throw new Error(res?.data?.message || 'Could not delete');
      applyOtherCertificationToOnboardingCache(queryClient, { _id: oid }, 'remove');
    } catch (error) {
      setActionError(error?.message || 'Could not delete that certification.');
    } finally {
      setDeletingId(null);
    }
  }, [queryClient]);

  const lists = [
    certifications,
    otherCertifications,
    expiredCertifications,
    expiringSoonCertifications,
  ];
  const activeList = lists[activeTab] || [];
  const activeMeta = panelCopy[activeTab];

  return (
    <div className="flex w-full flex-col gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 max-w-2xl">
          <h1 className="text-display-xs font-semibold text-fg-primary">My Certifications</h1>
          <p className="mt-2 text-body-sm text-fg-secondary">
            Manage and track your professional certifications and credentials.
          </p>
        </div>
        <Button
          type="button"
          variant="primary"
          size="lg"
          leadingIcon={<Plus aria-hidden="true" />}
          onClick={addOther}
          className="cursor-pointer"
        >
          Add other
        </Button>
      </header>

      {actionError ? (
        <p role="alert" className="rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error">
          {actionError}
        </p>
      ) : null}

      {deletingId ? (
        <p className="text-body-sm text-fg-secondary" role="status">Deleting…</p>
      ) : null}

      <section className="overflow-hidden rounded-sm border border-border-default bg-bg-elevated">
        <div className="border-b border-border-default bg-bg-secondary">
          <CertTabs tabs={tabs} value={activeTab} onChange={setActiveTab} />
        </div>

        <div
          role="tabpanel"
          id={`cert-panel-${tabs[activeTab]?.id || 'professional'}`}
          aria-labelledby={`cert-tab-${tabs[activeTab]?.id || 'professional'}`}
          className="px-4 py-4 sm:px-5"
        >
          <div className="flex items-baseline justify-between gap-3 border-b border-border-default pb-3">
            <h2 className="text-body-md font-medium text-fg-primary">{activeMeta.title}</h2>
            <p className="text-body-sm tabular-nums text-fg-secondary">
              {activeList.length} listed
            </p>
          </div>

          {activeList.length === 0 ? (
            <EmptyPanel
              title={activeMeta.emptyTitle}
              description={activeMeta.emptyDescription}
              action={activeTab === 1 ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  leadingIcon={<FilePlus2 aria-hidden="true" />}
                  onClick={addOther}
                  className="cursor-pointer"
                >
                  Add other certification
                </Button>
              ) : null}
            />
          ) : (
            <ul>
              {activeList.map((cert, index) => {
                const isOther = activeTab === 1
                  || ((activeTab === 2 || activeTab === 3) && !cert?.certificationType);
                const rowKind = isOther ? 'other' : 'professional';
                return (
                  <CertificationListRow
                    key={cert._id || cert.id || `${rowKind}-${index}`}
                    cert={cert}
                    kind={rowKind}
                    showEdit={shouldShowEdit(cert, today) || rowKind === 'other' || activeTab === 0}
                    showReplace={
                      !cert?.supersededAt
                      && ['expired', 'expiring soon', 'expiring urgent', 'rejected'].includes(
                        getComputedStatus(cert, today),
                      )
                    }
                    onEditHover={prefetchOnboarding}
                    onEdit={() => (rowKind === 'other' ? openOther(cert) : openProfessional(cert))}
                    onReplace={() => openReplace(cert, rowKind)}
                    onDelete={rowKind === 'other' ? () => handleDeleteOther(cert) : undefined}
                    onPreview={(doc) => setPreviewDoc(doc)}
                  />
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <DocumentPreview
        document={previewDoc}
        visible={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
      />

      <CertificationEditorDrawer
        open={editorOpen}
        typeId={editorTypeId}
        replaceCertId={replaceCertId}
        onClose={() => {
          setEditorOpen(false);
          setEditorTypeId(null);
          setReplaceCertId(null);
        }}
        onSaved={handleSaved}
      />

      <OtherCertificationEditorDrawer
        open={otherEditorOpen}
        id={otherEditorId}
        mode={otherMode}
        onClose={() => {
          setOtherEditorOpen(false);
          setOtherEditorId(null);
          setOtherMode('edit');
        }}
        onSaved={handleSaved}
      />
    </div>
  );
};

DashboardCertification.propTypes = {
  onboardingData: PropTypes.object,
};

export default DashboardCertification;
