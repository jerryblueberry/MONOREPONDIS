import { useCallback, useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { actionClass, RecordCard, RecordRows, RecordTabs, StatusValue } from '../admin/RecordCard';
import { Badge } from '../ui/badge';

const formatWhen = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return format(date, 'd MMM yyyy, h:mm a');
};

const yesNo = (value, errorWhenYes) => (
  <Badge variant={value ? (errorWhenYes ? 'error' : 'success') : 'gray'} size="lg">{value ? 'Yes' : 'No'}</Badge>
);

const ReferenceDetailsModal = ({
  open,
  onClose,
  reference,
  isLoading,
  error,
  onRetry,
  onSendEmail,
  showEmailTracking,
  showVerificationTab,
  verificationContent,
  title = 'Reference details'
}) => {
  const [activeTab, setActiveTab] = useState(0);

  const handleClose = useCallback(() => {
    setActiveTab(0);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (open) setActiveTab(0);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose]);

  const tabs = useMemo(() => {
    const labels = ['Overview', 'Responses', 'Activity'];
    if (showEmailTracking) labels.push('Email');
    if (showVerificationTab) labels.push('Verification');
    return labels;
  }, [showEmailTracking, showVerificationTab]);

  const emailTab = showEmailTracking ? 3 : -1;
  const verificationTab = showVerificationTab ? (showEmailTracking ? 4 : 3) : -1;
  const progress = reference?.progress?.percentageComplete ?? 0;

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-bg-overlay p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reference-details-title"
        className="flex h-[min(40rem,calc(100dvh-2rem))] w-[min(56rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-sm border border-border-default bg-bg-elevated"
      >
        <header className="shrink-0 border-b border-border-default px-5 py-4">
          <h2 id="reference-details-title" className="text-ui-lg font-medium text-fg-primary">{title}</h2>
        </header>

        {reference && !isLoading && !error ? (
          <div className="shrink-0 border-b border-border-default px-5 py-3">
            <RecordTabs label="Reference details" tabs={tabs} value={activeTab} onChange={setActiveTab} />
          </div>
        ) : null}

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {isLoading ? (
            <p className="text-body-sm text-fg-secondary">Loading details…</p>
          ) : error ? (
            <div className="rounded-sm border border-border-error bg-bg-error-subtle px-4 py-5 text-fg-error" role="alert">
              <p className="font-medium">These details could not be loaded</p>
              <p className="mt-1 text-body-sm">{error?.message || 'Try again.'}</p>
              {onRetry ? (
                <button
                  type="button"
                  onClick={onRetry}
                  className="mt-3 h-10 cursor-pointer rounded-sm bg-bg-error-solid px-3 text-body-sm font-medium text-fg-on-error focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                >
                  Try again
                </button>
              ) : null}
            </div>
          ) : reference ? (
            <>
              {activeTab === 0 && (
                <div className="grid gap-4 lg:grid-cols-2">
                  <RecordCard title="Contact">
                    <RecordRows rows={[
                      ['Name', reference.referenceInfo?.name || '—'],
                      ['Email', reference.referenceInfo?.email || '—'],
                      ['Company', reference.referenceInfo?.company || '—'],
                      ['Position', reference.referenceInfo?.position || '—'],
                      ['Phone', reference.referenceInfo?.phone || '—']
                    ]} />
                  </RecordCard>
                  <RecordCard title="Status">
                    <RecordRows rows={[
                      ['Current status', <StatusValue value={reference.status} />],
                      ['Progress', (
                        <span className="inline-flex items-center justify-end gap-3">
                          <span className="h-2 w-24 overflow-hidden rounded-full bg-bg-tertiary" aria-hidden="true">
                            <span className="block h-full bg-bg-brand-solid" style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }} />
                          </span>
                          <span className="tabular-nums">{progress}%</span>
                        </span>
                      )],
                      ['Emails sent', String(reference.emailTracking?.emailsSent ?? 0)],
                      ['Last sent', formatWhen(reference.emailTracking?.lastEmailSent)],
                      ...(reference.emailTracking?.emailBounced !== undefined
                        ? [['Bounced', yesNo(reference.emailTracking.emailBounced, true)]]
                        : [])
                    ]} />
                  </RecordCard>
                </div>
              )}

              {activeTab === 1 && (
                reference.responses?.length ? (
                  <ul className="flex flex-col gap-3">
                    {reference.responses.map((item, index) => (
                      <li key={item.questionId || index} className="rounded-sm border border-border-default p-4">
                        <h3 className="text-body-md font-medium text-fg-primary">{item.questionText || 'Question'}</h3>
                        {item.skipped ? (
                          <div className="mt-2"><Badge variant="warning" size="lg">Skipped</Badge></div>
                        ) : (
                          <p className="mt-2 text-body-md text-fg-secondary">{item.answer || 'No answer provided'}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-body-sm text-fg-secondary">No responses yet.</p>
              )}

              {activeTab === 2 && (
                reference.statusHistory?.length ? (
                  <ul className="flex flex-col">
                    {reference.statusHistory.map((item, index) => (
                      <li key={item._id || index} className="flex flex-col gap-2 border-t border-border-default py-4 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0">
                          <StatusValue value={item.status} />
                          {item.notes ? <p className="mt-2 text-body-sm text-fg-secondary">{item.notes}</p> : null}
                        </div>
                        <time className="shrink-0 text-body-sm tabular-nums text-fg-secondary" dateTime={item.timestamp}>
                          {formatWhen(item.timestamp)}
                        </time>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-body-sm text-fg-secondary">No activity yet.</p>
              )}

              {activeTab === emailTab && (
                <div className="flex flex-col gap-4">
                  <div className="grid gap-4 sm:grid-cols-3">
                    {[
                      ['Emails sent', String(reference.emailTracking?.emailsSent ?? 0)],
                      ['Opened', reference.emailTracking?.opened ? 'Yes' : 'No'],
                      ['Clicked', reference.emailTracking?.clicked ? 'Yes' : 'No']
                    ].map(([label, value]) => (
                      <article key={label} className="rounded-sm border border-border-default p-4">
                        <h3 className="text-body-sm text-fg-secondary">{label}</h3>
                        <p className="mt-2 text-body-md font-medium tabular-nums text-fg-primary">{value}</p>
                      </article>
                    ))}
                  </div>
                  <RecordCard title="Email">
                    <RecordRows rows={[
                      ['Last sent', formatWhen(reference.emailTracking?.lastEmailSent)],
                      ...(reference.emailTracking?.lastOpened ? [['Last opened', formatWhen(reference.emailTracking.lastOpened)]] : []),
                      ...(reference.emailTracking?.emailBounced ? [['Bounced', yesNo(true, true)]] : [])
                    ]} />
                  </RecordCard>
                  {onSendEmail ? (
                    <div>
                      <button
                        type="button"
                        onClick={() => onSendEmail(reference._id)}
                        className="inline-flex h-10 cursor-pointer items-center rounded-sm bg-bg-brand-solid px-3 text-body-sm font-medium text-fg-on-brand focus-visible:outline-none focus-visible:shadow-[var(--shadow-glow-focus)]"
                      >
                        Send reminder email
                      </button>
                    </div>
                  ) : null}
                </div>
              )}

              {activeTab === verificationTab && (
                verificationContent || <p className="text-body-sm text-fg-secondary">No verification details on this reference.</p>
              )}
            </>
          ) : (
            <p className="text-body-sm text-fg-secondary">No reference selected.</p>
          )}
        </div>

        <footer className="flex shrink-0 justify-end border-t border-border-default px-5 py-4">
          <button type="button" className={actionClass} onClick={handleClose}>Close</button>
        </footer>
      </div>
    </div>
  );
};

export default ReferenceDetailsModal;
