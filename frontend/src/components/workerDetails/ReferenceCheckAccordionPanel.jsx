import { useEffect, useState } from 'react'
import PropTypes from 'prop-types'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button/button'
import { RecordRows, RecordTabs, StatusValue } from '../admin/RecordCard'
import { useReferenceById } from '../../hooks/useReferences'

const TABS = ['Overview', 'Responses', 'Activity', 'Email']

const formatWhen = (value) => {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

const yesNo = (value, errorWhenYes = false) => (
  <Badge
    variant={value ? (errorWhenYes ? 'error' : 'success') : 'gray'}
    size="lg"
  >
    {value ? 'Yes' : 'No'}
  </Badge>
)

/**
 * Inline reference-check details for the manage drawer.
 * Compact RecordTabs (Overview / Responses / Activity / Email) — no nested show more/less.
 */
const ReferenceCheckAccordionPanel = ({
  referenceId,
  listReference,
  open,
  onSendEmail,
  emailBusy = false,
}) => {
  const [activeTab, setActiveTab] = useState(0)

  const detailQuery = useReferenceById(referenceId, {
    enabled: open && Boolean(referenceId),
  })

  useEffect(() => {
    if (!open) setActiveTab(0)
  }, [open, referenceId])

  if (!open) return null

  const payload = detailQuery.data?.data || detailQuery.data || null
  const reference = payload || listReference
  const progress = Math.round(Number(reference?.progress?.percentageComplete) || 0)
  const responses = Array.isArray(reference?.responses) ? reference.responses : []
  const history = Array.isArray(reference?.statusHistory) ? reference.statusHistory : []
  const tracking = reference?.emailTracking || {}
  const info = reference?.referenceInfo || {}

  if (detailQuery.isLoading && !payload) {
    return (
      <div className="mt-3 space-y-2 border-t border-border-default pt-3" aria-busy="true">
        <div className="h-10 animate-pulse rounded-sm bg-bg-tertiary" />
        <div className="h-24 animate-pulse rounded-sm bg-bg-tertiary" />
      </div>
    )
  }

  if (detailQuery.isError && !listReference) {
    return (
      <div
        className="mt-3 rounded-sm border border-border-error bg-bg-error-subtle px-3 py-3 text-body-sm text-fg-error"
        role="alert"
      >
        <p>Could not load reference details.</p>
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="mt-3 cursor-pointer"
          onClick={() => detailQuery.refetch()}
        >
          Try again
        </Button>
      </div>
    )
  }

  return (
    <div className="mt-3 border-t border-border-default pt-3">
      {detailQuery.isError ? (
        <p className="mb-2 text-body-sm text-fg-warning" role="status">
          Showing list data — full detail could not be refreshed.
        </p>
      ) : null}

      <RecordTabs
        label="Reference check details"
        tabs={TABS}
        value={activeTab}
        onChange={setActiveTab}
        className="border-x-0 border-t-0"
      />

      <div className="pt-3" role="tabpanel">
        {activeTab === 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-body-sm font-medium text-fg-primary">Contact</p>
              <RecordRows
                compact
                rows={[
                  ['Name', info.name || '—'],
                  ['Email', info.email || '—'],
                  ['Company', info.company || '—'],
                  ['Position', info.position || '—'],
                  ['Phone', info.phone || '—'],
                ]}
              />
            </div>
            <div>
              <p className="mb-2 text-body-sm font-medium text-fg-primary">Status</p>
              <RecordRows
                compact
                rows={[
                  ['Status', <StatusValue value={reference?.status} />],
                  [
                    'Progress',
                    <span className="inline-flex items-center gap-2">
                      <span
                        className="h-1.5 w-16 overflow-hidden rounded-full bg-bg-tertiary"
                        aria-hidden="true"
                      >
                        <span
                          className="block h-full bg-bg-brand-solid"
                          style={{ width: `${Math.min(Math.max(progress, 0), 100)}%` }}
                        />
                      </span>
                      <span className="tabular-nums">{progress}%</span>
                    </span>,
                  ],
                  ['Emails sent', String(tracking.emailsSent ?? 0)],
                  ['Last sent', formatWhen(tracking.lastEmailSent)],
                  ...(tracking.emailBounced !== undefined
                    ? [['Bounced', yesNo(tracking.emailBounced, true)]]
                    : []),
                ]}
              />
            </div>
          </div>
        ) : null}

        {activeTab === 1 ? (
          responses.length ? (
            <ul className="flex flex-col gap-2">
              {responses.map((item, index) => (
                <li
                  key={item.questionId || index}
                  className="rounded-sm border border-border-default bg-bg-elevated px-3 py-2.5"
                >
                  <h4 className="text-body-sm font-medium text-fg-primary">
                    {item.questionText || 'Question'}
                  </h4>
                  {item.skipped ? (
                    <div className="mt-1.5">
                      <Badge variant="warning" size="lg">Skipped</Badge>
                    </div>
                  ) : (
                    <p className="mt-1 text-body-sm text-fg-secondary">
                      {item.answer || 'No answer provided'}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body-sm text-fg-secondary">No responses yet.</p>
          )
        ) : null}

        {activeTab === 2 ? (
          history.length ? (
            <ul className="flex flex-col">
              {history.map((item, index) => (
                <li
                  key={item._id || index}
                  className="flex flex-col gap-1 border-t border-border-default py-2.5 first:border-t-0 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
                >
                  <div className="min-w-0">
                    <StatusValue value={item.status} />
                    {item.notes ? (
                      <p className="mt-1 text-body-sm text-fg-secondary">{item.notes}</p>
                    ) : null}
                  </div>
                  <time
                    className="shrink-0 text-body-sm tabular-nums text-fg-tertiary"
                    dateTime={item.timestamp}
                  >
                    {formatWhen(item.timestamp)}
                  </time>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-body-sm text-fg-secondary">No activity yet.</p>
          )
        ) : null}

        {activeTab === 3 ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-body-sm font-medium text-fg-primary">Engagement</p>
                <RecordRows
                  compact
                  rows={[
                    ['Emails sent', String(tracking.emailsSent ?? 0)],
                    ['Opened', yesNo(Boolean(tracking.opened))],
                    ['Clicked', yesNo(Boolean(tracking.clicked))],
                  ]}
                />
              </div>
              <div>
                <p className="mb-2 text-body-sm font-medium text-fg-primary">Delivery</p>
                <RecordRows
                  compact
                  rows={[
                    ['Last sent', formatWhen(tracking.lastEmailSent)],
                    ['Last opened', formatWhen(tracking.lastOpened)],
                    [
                      'Bounced',
                      yesNo(Boolean(tracking.emailBounced), true),
                    ],
                  ]}
                />
              </div>
            </div>
            {onSendEmail && reference?._id ? (
              <div className="flex flex-wrap items-center gap-3 border-t border-border-default pt-3">
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  className="cursor-pointer"
                  disabled={emailBusy}
                  loading={emailBusy}
                  onClick={() => onSendEmail(reference._id)}
                >
                  Send reminder email
                </Button>
                <p className="text-body-sm text-fg-secondary">
                  Sends another reference-check request to this contact.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

ReferenceCheckAccordionPanel.propTypes = {
  referenceId: PropTypes.string.isRequired,
  listReference: PropTypes.object,
  open: PropTypes.bool.isRequired,
  onSendEmail: PropTypes.func,
  emailBusy: PropTypes.bool,
}

export default ReferenceCheckAccordionPanel
