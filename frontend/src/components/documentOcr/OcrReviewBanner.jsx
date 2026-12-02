import PropTypes from 'prop-types'
import { Badge } from '../ui/badge'

const formatSummaryDate = (value) => {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Shared review strip after Document Intelligence process.
 * Shows type/title/expiry/number summary, LLM / OCR hints, and mismatch callouts.
 */
const OcrReviewBanner = ({
  extracting = false,
  review = null,
  hint = '',
}) => {
  if (!extracting && !review && !hint) return null

  if (extracting) {
    return (
      <div
        className="rounded-sm border border-border-brand bg-bg-brand-subtle px-3 py-3"
        role="status"
        aria-live="polite"
      >
        <p className="text-body-sm font-medium text-fg-brand">Reading your document…</p>
        <p className="mt-1 text-body-sm text-fg-secondary">
          Extracting document details. Manual entry stays available if anything looks wrong.
        </p>
      </div>
    )
  }

  const tone = review?.needsReview
    ? 'border-border-warning bg-bg-warning-subtle'
    : 'border-border-success bg-bg-success-subtle'
  const titleClass = review?.needsReview ? 'text-fg-warning' : 'text-fg-success'
  const message = review?.hint || hint
  const summary = review?.extractedSummary || null
  const summaryRows = summary
    ? [
      {
        label: 'Detected type',
        value: summary.detectedTitle
          || review?.detectedDocumentLabel
          || (summary.suggestedClientType
            ? String(summary.suggestedClientType).replace(/_/g, ' ')
            : null),
      },
      {
        label: 'Name on document',
        value: summary.holderName || null,
      },
      {
        label: 'Number',
        value: summary.number || null,
      },
      {
        label: 'Issuer',
        value: summary.issuer || null,
      },
      {
        label: 'Country',
        value: summary.country || null,
      },
      {
        label: 'Issued',
        value: formatSummaryDate(summary.issuedAt),
      },
      {
        label: 'Expiry',
        value: formatSummaryDate(summary.expiresAt),
      },
    ].filter((row) => row.value)
    : []

  return (
    <div className={`rounded-sm border px-3 py-3 ${tone}`} role="status">
      <div className="flex flex-wrap items-center gap-2">
        <p className={`text-body-sm font-medium ${titleClass}`}>
          {review?.needsReview ? 'Review suggested details' : 'Document suggestions'}
        </p>
        {review?.aiSuggestedKeys?.length ? (
          <Badge variant="brand" fill="subtle" size="lg">
            {review.aiSuggestedKeys.length} AI-suggested — confirm
          </Badge>
        ) : null}
        {review?.status === 'needs_review' ? (
          <Badge variant="warning" fill="subtle" size="lg">Needs review</Badge>
        ) : null}
        {review?.complianceOverall === 'fail' ? (
          <Badge variant="error" fill="subtle" size="lg">Compliance fail</Badge>
        ) : null}
        {review?.hintMismatch ? (
          <Badge variant="warning" fill="subtle" size="lg">Type mismatch</Badge>
        ) : null}
      </div>

      {message ? (
        <p className="mt-1 text-body-sm text-fg-secondary">{message}</p>
      ) : null}

      {summaryRows.length ? (
        <dl className="mt-2 grid gap-1 rounded-sm border border-border-default bg-bg-elevated px-3 py-2 text-body-sm">
          {summaryRows.map((row) => (
            <div key={row.label} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
              <dt className="text-fg-secondary">{row.label}:</dt>
              <dd className="min-w-0 break-words text-fg-primary">{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}

      {review?.hintMismatch ? (
        <div className="mt-2 rounded-sm border border-border-default bg-bg-elevated px-3 py-2">
          <p className="text-body-sm font-medium text-fg-primary">Document type looks different</p>
          <p className="mt-0.5 text-body-sm text-fg-secondary">
            {review.detectedDocumentLabel
              ? `We detected “${review.detectedDocumentLabel}”. Update the Type field if that is correct, then confirm the title and expiry.`
              : 'The file content does not match the selected type. Confirm Type before saving.'}
          </p>
        </div>
      ) : null}

      {review?.nameMismatch ? (
        <div className="mt-2 rounded-sm border border-border-default bg-bg-elevated px-3 py-2">
          <p className="text-body-sm font-medium text-fg-primary">Name mismatch</p>
          <p className="mt-0.5 text-body-sm text-fg-secondary">
            {review.workerDisplayName
              ? 'Titles like Mr/Mrs/Sir/Madam and middle names are ignored when comparing — still confirm these are the same person.'
              : 'We could not compare against a registered profile name. Confirm the name on the document manually.'}
            {typeof review.nameMatchScore === 'number' ? (
              <span className="tabular-nums">
                {' '}(match score {review.nameMatchScore.toFixed(2)})
              </span>
            ) : null}
          </p>
          <dl className="mt-1 grid gap-1 text-body-sm">
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
              <dt className="text-fg-secondary">Registered:</dt>
              <dd className="min-w-0 break-words text-fg-primary">
                {review.workerDisplayName || '—'}
              </dd>
            </div>
            <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
              <dt className="text-fg-secondary">On document:</dt>
              <dd className="min-w-0 break-words text-fg-primary">
                {review.extractedFullName || '—'}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}

      {review?.issueMessages?.length ? (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-body-sm text-fg-secondary">
          {review.issueMessages.slice(0, 4).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : null}

      {review?.unseenDocument && review?.topCandidateTypes?.length ? (
        <p className="mt-2 text-body-sm text-fg-secondary">
          Possible types: {review.topCandidateTypes.slice(0, 4).join(', ')}. Confirm the document type before saving.
        </p>
      ) : null}
    </div>
  )
}

OcrReviewBanner.propTypes = {
  extracting: PropTypes.bool,
  review: PropTypes.shape({
    needsReview: PropTypes.bool,
    hint: PropTypes.string,
    aiSuggestedKeys: PropTypes.arrayOf(PropTypes.string),
    status: PropTypes.string,
    complianceOverall: PropTypes.string,
    nameMismatch: PropTypes.bool,
    hintMismatch: PropTypes.bool,
    workerDisplayName: PropTypes.string,
    extractedFullName: PropTypes.string,
    detectedDocumentLabel: PropTypes.string,
    nameMatchScore: PropTypes.number,
    issueMessages: PropTypes.arrayOf(PropTypes.string),
    unseenDocument: PropTypes.bool,
    topCandidateTypes: PropTypes.arrayOf(PropTypes.string),
    extractedSummary: PropTypes.shape({
      detectedTitle: PropTypes.string,
      suggestedClientType: PropTypes.string,
      holderName: PropTypes.string,
      number: PropTypes.string,
      issuer: PropTypes.string,
      country: PropTypes.string,
      issuedAt: PropTypes.oneOfType([
        PropTypes.instanceOf(Date),
        PropTypes.string,
        PropTypes.number,
      ]),
      expiresAt: PropTypes.oneOfType([
        PropTypes.instanceOf(Date),
        PropTypes.string,
        PropTypes.number,
      ]),
    }),
  }),
  hint: PropTypes.string,
}

export default OcrReviewBanner
