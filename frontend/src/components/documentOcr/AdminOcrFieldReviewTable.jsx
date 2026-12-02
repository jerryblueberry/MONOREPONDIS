import PropTypes from 'prop-types'
import { Badge } from '../ui/badge'
import { Input } from '../ui/input/input'
import { filterSelectClass } from '../admin/RecordCard'

const formatValue = (value) => {
  if (value == null || value === '') return '—'
  if (Array.isArray(value)) return value.filter(Boolean).join(', ') || '—'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

const confidenceLabel = (confidence) => {
  if (typeof confidence !== 'number') return null
  return `${Math.round(confidence * 100)}%`
}

const sourceVariant = (source) => {
  const key = String(source || '').toLowerCase()
  if (key.includes('llm') || key === 'groq') return 'brand'
  if (key.includes('human')) return 'success'
  return 'gray'
}

/**
 * Side-by-side profile vs OCR field decisions for admin review.
 */
const AdminOcrFieldReviewTable = ({
  rows = [],
  decisions = {},
  onDecisionChange,
  disabled = false,
}) => {
  if (!rows.length) {
    return (
      <p className="text-body-sm text-fg-secondary">
        No extracted fields in this review yet. Run Extract first.
      </p>
    )
  }

  return (
    <div className="overflow-x-auto rounded-sm border border-border-default">
      <table className="min-w-full text-left" aria-label="OCR field review">
        <thead className="border-b border-border-default bg-bg-secondary">
          <tr>
            <th className="px-3 py-2 text-body-sm font-medium text-fg-secondary">Field</th>
            <th className="px-3 py-2 text-body-sm font-medium text-fg-secondary">Profile</th>
            <th className="px-3 py-2 text-body-sm font-medium text-fg-secondary">OCR</th>
            <th className="px-3 py-2 text-body-sm font-medium text-fg-secondary">Decision</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-default bg-bg-primary">
          {rows.map((row) => {
            const decision = decisions[row.key] || {
              decision: 'accept',
              finalValue: row.ocrValue ?? '',
            }
            return (
              <tr key={row.key}>
                <td className="align-top px-3 py-3">
                  <p className="text-body-sm font-medium text-fg-primary">{row.label || row.key}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {confidenceLabel(row.confidence) ? (
                      <Badge size="lg" fill="subtle" variant="gray">
                        {confidenceLabel(row.confidence)}
                      </Badge>
                    ) : null}
                    {row.source ? (
                      <Badge size="lg" fill="subtle" variant={sourceVariant(row.source)}>
                        {row.source}
                      </Badge>
                    ) : null}
                  </div>
                </td>
                <td className="align-top px-3 py-3 text-body-sm text-fg-secondary">
                  {formatValue(row.profileValue)}
                </td>
                <td className="align-top px-3 py-3 text-body-sm text-fg-primary">
                  {formatValue(row.ocrValue)}
                </td>
                <td className="align-top px-3 py-3">
                  <div className="flex min-w-[12rem] flex-col gap-2">
                    <select
                      className={filterSelectClass}
                      value={decision.decision}
                      disabled={disabled}
                      aria-label={`Decision for ${row.key}`}
                      onChange={(event) => {
                        onDecisionChange?.(row.key, {
                          ...decision,
                          decision: event.target.value,
                          finalValue:
                            event.target.value === 'reject'
                              ? decision.finalValue
                              : (decision.finalValue ?? row.ocrValue ?? ''),
                        })
                      }}
                    >
                      <option value="accept">Accept OCR</option>
                      <option value="correct">Correct</option>
                      <option value="reject">Reject</option>
                      <option value="skip">Skip</option>
                    </select>
                    {decision.decision === 'correct' || decision.decision === 'accept' ? (
                      <Input
                        size="md"
                        value={decision.finalValue ?? ''}
                        disabled={disabled || decision.decision === 'accept'}
                        onChange={(event) => {
                          onDecisionChange?.(row.key, {
                            ...decision,
                            decision: 'correct',
                            finalValue: event.target.value,
                          })
                        }}
                        aria-label={`Final value for ${row.key}`}
                      />
                    ) : null}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

AdminOcrFieldReviewTable.propTypes = {
  rows: PropTypes.arrayOf(PropTypes.object),
  decisions: PropTypes.object,
  onDecisionChange: PropTypes.func,
  disabled: PropTypes.bool,
}

export default AdminOcrFieldReviewTable
