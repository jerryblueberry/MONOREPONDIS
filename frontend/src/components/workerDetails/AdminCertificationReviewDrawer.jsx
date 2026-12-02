import { useEffect, useMemo, useState } from 'react'
import { Eye, Loader2, Sparkles, ScanLine } from 'lucide-react'
import PropTypes from 'prop-types'
import toast from 'react-hot-toast'
import { FormDrawer } from '../ui/dialog'
import { Badge } from '../ui/badge'
import { Button } from '../ui/button/button'
import { Input } from '../ui/input/input'
import { RecordRows, StatusValue, filterSelectClass } from '../admin/RecordCard'
import { ProfileFieldSelect } from '../ClientComponents/ClientSettings/SettingsPrimitives'
import { DocumentThumb } from '../documents/DocumentThumb'
import OcrReviewBanner from '../documentOcr/OcrReviewBanner'
import AdminOcrFieldReviewTable from '../documentOcr/AdminOcrFieldReviewTable'
import { summarizeOcrReview } from '../../lib/documentOcr/ocrReview'
import {
  processWorkerDocument,
  listWorkerDocumentReviews,
  submitDocumentReview,
} from '../../api/adminDocumentIntelligence'
import { formatApiError } from '../../utils/errorFormatter'
import {
  certStatusLabel,
  certStatusVariant,
  formatCertDate,
  getComputedStatus,
} from '../workerDashboard/components/DashboardCertificates/certHelpers'

const STATUS_OPTIONS = [
  { value: 'Pending', label: 'Pending' },
  { value: 'Verified', label: 'Verified' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Expiring Soon', label: 'Expiring soon' },
  { value: 'Expired', label: 'Expired' },
]

const formatDegree = (degree) => {
  if (!degree) return null
  const raw = Array.isArray(degree) ? degree.filter(Boolean).join(', ') : String(degree)
  if (!raw) return null
  if (raw.startsWith('Other|')) return raw.slice(6) || 'Other'
  return raw
}

const fieldLabel = (key) => {
  const map = {
    number: 'Number',
    issuer: 'Issuer',
    issuedDate: 'Issued',
    expiryDate: 'Expires',
    dateOfCompletion: 'Completed',
    insuranceType: 'Insurance type',
    degree: 'Degree',
    state: 'State',
    fullName: 'Full name',
    full_name: 'Full name',
  }
  return map[key] || key
}

/**
 * Admin review drawer — status, docs, Document Intelligence extract + field review.
 */
const AdminCertificationReviewDrawer = ({
  open,
  certification,
  workerId,
  workerDisplayName = '',
  updating = false,
  onClose,
  onStatusChange,
  onDelete,
  onPreviewDocument,
  onReviewApplied,
}) => {
  const [processing, setProcessing] = useState(false)
  const [submittingReview, setSubmittingReview] = useState(false)
  const [activeReview, setActiveReview] = useState(null)
  const [ocrPayload, setOcrPayload] = useState(null)
  const [profileFields, setProfileFields] = useState({})
  const [decisions, setDecisions] = useState({})
  const [history, setHistory] = useState([])
  const [complianceStatus, setComplianceStatus] = useState('Pending')
  const [rejectionReason, setRejectionReason] = useState('')
  const [notes, setNotes] = useState('')
  const [applyToProfile, setApplyToProfile] = useState(true)
  const [selectedDocUrl, setSelectedDocUrl] = useState('')

  useEffect(() => {
    if (!open || !certification) return
    setActiveReview(null)
    setOcrPayload(null)
    setDecisions({})
    setNotes('')
    setRejectionReason('')
    setComplianceStatus(certification.verificationStatus || 'Pending')
    setApplyToProfile(true)
    const docs = Array.isArray(certification.documents) ? certification.documents : []
    setSelectedDocUrl(docs[0]?.url || '')
    setProfileFields({
      number: certification.number,
      issuer: certification.issuer,
      issuedDate: certification.issuedDate,
      expiryDate: certification.expiryDate,
      degree: certification.degree,
      insuranceType: certification.insuranceType,
      state: certification.state,
    })
  }, [open, certification])

  useEffect(() => {
    if (!open || !workerId) return undefined
    let cancelled = false
    const load = async () => {
      try {
        const res = await listWorkerDocumentReviews(workerId, { limit: 10 })
        const rows = res?.data || []
        if (!cancelled) {
          const certId = String(certification?._id || '')
          setHistory(
            rows.filter((row) => !certId || String(row.certificationId || '') === certId),
          )
        }
      } catch {
        if (!cancelled) setHistory([])
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [open, workerId, certification?._id])

  const ocrSummary = useMemo(
    () => (ocrPayload ? summarizeOcrReview(ocrPayload) : null),
    [ocrPayload],
  )

  const reviewRows = useMemo(() => {
    const snapshot = activeReview?.fieldSnapshot || []
    return snapshot.map((field) => ({
      key: field.key,
      label: fieldLabel(field.key),
      profileValue: profileFields[field.key],
      ocrValue: field.value,
      confidence: field.confidence,
      source: field.source,
    }))
  }, [activeReview, profileFields])

  if (!certification) return null

  const type = certification.certificationType || {}
  const computed = getComputedStatus(certification)
  const degree = formatDegree(certification.degree)
  const documents = Array.isArray(certification.documents) ? certification.documents : []
  const busy = updating || processing || submittingReview

  const detailRows = [
    certification.number ? ['Number', certification.number] : null,
    certification.issuer ? ['Issuer', certification.issuer] : null,
    certification.issuedDate
      ? ['Issued', formatCertDate(certification.issuedDate) || '—']
      : null,
    certification.expiryDate
      ? ['Expires', formatCertDate(certification.expiryDate) || '—']
      : null,
    degree ? ['Degree', degree] : null,
    certification.rejectionReason
      ? ['Rejection reason', certification.rejectionReason]
      : null,
  ].filter(Boolean)

  const handleClose = () => {
    if (busy) return
    onClose?.()
  }

  const handleProcess = async (enhanceWithAi) => {
    if (!workerId || !selectedDocUrl) {
      toast.error('Select a document with a preview URL first.')
      return
    }
    setProcessing(true)
    try {
      // Admin always uses LLM (`use_llm: true`). Enhance also forces a fresh run.
      // Host proxy adds target worker_id + name; Python OCR does the extract.
      const res = await processWorkerDocument(
        workerId,
        {
          file_url: selectedDocUrl,
          certification_id: certification._id,
          certification_bucket: certification._bucket || 'certifications',
          certification_type_name: type.name || certification.certificationTitle,
          expected_document_type: undefined,
          target_fields: type.requiredFields || undefined,
          worker_display_name: workerDisplayName || undefined,
        },
        { useLlm: true, force: enhanceWithAi, enhanceWithAi },
      )
      const payload = res?.data || res
      setActiveReview(payload.review)
      setOcrPayload(payload.ocr)
      setProfileFields((prev) => ({ ...prev, ...(payload.profileFields || {}) }))
      const nextDecisions = {}
      ;(payload.review?.fieldSnapshot || []).forEach((field) => {
        nextDecisions[field.key] = {
          decision: 'accept',
          finalValue: field.value ?? '',
          ocrValue: field.value ?? null,
          priorProfileValue: payload.profileFields?.[field.key] ?? profileFields[field.key] ?? null,
        }
      })
      setDecisions(nextDecisions)
      toast.success(enhanceWithAi ? 'Enhanced extract ready for review.' : 'Extract ready for review.')
      const hist = await listWorkerDocumentReviews(workerId, { limit: 10 })
      const certId = String(certification._id || '')
      setHistory(
        (hist?.data || []).filter((row) => !certId || String(row.certificationId || '') === certId),
      )
    } catch (error) {
      toast.error(formatApiError(error) || 'Could not process document.')
    } finally {
      setProcessing(false)
    }
  }

  const handleSubmitReview = async () => {
    if (!activeReview?.id) {
      toast.error('Run Extract before submitting a review.')
      return
    }
    if (complianceStatus === 'Rejected' && !rejectionReason.trim()) {
      toast.error('Enter a rejection reason.')
      return
    }
    setSubmittingReview(true)
    try {
      const fieldDecisions = Object.entries(decisions).map(([key, row]) => ({
        key,
        decision: row.decision,
        ocrValue: row.ocrValue ?? null,
        priorProfileValue: row.priorProfileValue ?? null,
        finalValue: row.finalValue ?? null,
      }))
      const res = await submitDocumentReview(activeReview.id, {
        fieldDecisions,
        applyToProfile,
        complianceStatus,
        rejectionReason: complianceStatus === 'Rejected' ? rejectionReason.trim() : undefined,
        notes: notes.trim() || undefined,
      })
      toast.success('OCR review submitted.')
      onReviewApplied?.(res?.data)
      onClose?.()
    } catch (error) {
      toast.error(formatApiError(error) || 'Could not submit review.')
    } finally {
      setSubmittingReview(false)
    }
  }

  return (
    <FormDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next) handleClose()
      }}
      onClose={handleClose}
      closeDisabled={busy}
      title={type.name || certification.certificationTitle || 'Certification'}
      description={type.description || 'Review credential details, run Document Intelligence, and verify.'}
      banner={
        <div className="flex flex-wrap items-center gap-2 border-b border-border-default px-4 py-3 sm:px-6">
          <span className="text-body-sm text-fg-secondary">Status</span>
          <Badge variant={certStatusVariant(computed)} fill="subtle" size="lg">
            {certStatusLabel(computed)}
          </Badge>
          {String(certification.verificationStatus || '').toLowerCase() !==
            String(computed).toLowerCase() && certification.verificationStatus ? (
            <StatusValue value={certification.verificationStatus} />
          ) : null}
          {activeReview?.extractionStatus ? (
            <Badge size="lg" fill="subtle" variant="brand">
              OCR {activeReview.extractionStatus}
            </Badge>
          ) : null}
          {activeReview?.humanReviewStatus ? (
            <Badge size="lg" fill="subtle" variant="gray">
              Review {activeReview.humanReviewStatus}
            </Badge>
          ) : null}
        </div>
      }
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          {certification.certificationType?._id ? (
            <Button
              type="button"
              variant="secondary"
              destructive
              size="md"
              className="cursor-pointer"
              disabled={busy}
              loading={updating}
              onClick={onDelete}
            >
              Delete certification
            </Button>
          ) : (
            <span />
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            {activeReview?.id ? (
              <Button
                type="button"
                variant="primary"
                size="md"
                className="cursor-pointer"
                disabled={busy}
                loading={submittingReview}
                onClick={handleSubmitReview}
              >
                Submit OCR review
              </Button>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              size="md"
              className="cursor-pointer"
              disabled={busy}
              onClick={handleClose}
            >
              Close
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        <section>
          <h3 className="text-body-sm font-medium text-fg-primary">Details</h3>
          {detailRows.length ? (
            <div className="mt-3">
              <RecordRows rows={detailRows} compact />
            </div>
          ) : (
            <p className="mt-2 text-body-sm text-fg-secondary">No field details on file.</p>
          )}
        </section>

        <section>
          <h3 className="text-body-sm font-medium text-fg-primary">Documents</h3>
          {documents.length ? (
            <ul className="mt-3 flex flex-col gap-2">
              {documents.map((doc, index) => {
                const title = doc.fileName || doc.documentName || `Document ${index + 1}`
                const canPreview = Boolean(doc?.url)
                const selected = selectedDocUrl && doc.url === selectedDocUrl
                return (
                  <li
                    key={doc.publicId || doc.url || index}
                    className={`flex items-center gap-3 rounded-sm border px-3 py-2.5 ${
                      selected
                        ? 'border-border-brand bg-bg-brand-subtle'
                        : 'border-border-default bg-bg-secondary'
                    }`}
                  >
                    <DocumentThumb
                      doc={doc}
                      size="lg"
                      label={title}
                      onPreview={() => onPreviewDocument?.(doc)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body-sm font-medium text-fg-primary">{title}</p>
                      <button
                        type="button"
                        className="mt-0.5 cursor-pointer text-body-sm text-fg-brand hover:underline"
                        onClick={() => setSelectedDocUrl(doc.url || '')}
                      >
                        {selected ? 'Selected for extract' : 'Use for extract'}
                      </button>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      className="shrink-0 cursor-pointer"
                      disabled={!canPreview}
                      leadingIcon={<Eye className="size-4 shrink-0" aria-hidden="true" />}
                      onClick={() => onPreviewDocument?.(doc)}
                      aria-label={`Preview ${title}`}
                    >
                      Preview
                    </Button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="mt-2 text-body-sm text-fg-secondary">No documents uploaded.</p>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-body-sm font-medium text-fg-primary">Document Intelligence</h3>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="cursor-pointer"
                disabled={busy || !selectedDocUrl || !workerId}
                loading={processing}
                leadingIcon={<ScanLine className="size-4" aria-hidden="true" />}
                onClick={() => handleProcess(false)}
              >
                Extract
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="cursor-pointer"
                disabled={busy || !selectedDocUrl || !workerId}
                loading={processing}
                leadingIcon={<Sparkles className="size-4" aria-hidden="true" />}
                onClick={() => handleProcess(true)}
              >
                Enhance with AI
              </Button>
            </div>
          </div>
          <p className="text-body-sm text-fg-secondary">
            Runs against the selected Cloudinary document using this worker’s registered name
            {workerDisplayName ? ` (${workerDisplayName})` : ''} for name matching.
          </p>
          {processing ? (
            <p className="inline-flex items-center gap-2 text-body-sm text-fg-secondary">
              <Loader2 className="size-4 animate-spin text-fg-brand" aria-hidden="true" />
              Processing document…
            </p>
          ) : null}
          {ocrSummary ? <OcrReviewBanner summary={ocrSummary} /> : null}
          <AdminOcrFieldReviewTable
            rows={reviewRows}
            decisions={decisions}
            disabled={busy}
            onDecisionChange={(key, next) => {
              setDecisions((current) => ({ ...current, [key]: next }))
            }}
          />
          {activeReview ? (
            <div className="flex flex-col gap-3 rounded-sm border border-border-default bg-bg-secondary p-3">
              <label className="flex items-start gap-2 text-body-sm text-fg-secondary">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 cursor-pointer accent-fg-brand"
                  checked={applyToProfile}
                  disabled={busy}
                  onChange={(event) => setApplyToProfile(event.target.checked)}
                />
                Apply accepted / corrected values to the worker profile
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-body-sm font-medium text-fg-secondary">Compliance after review</span>
                <select
                  className={filterSelectClass}
                  value={complianceStatus}
                  disabled={busy}
                  onChange={(event) => setComplianceStatus(event.target.value)}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              {complianceStatus === 'Rejected' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="text-body-sm font-medium text-fg-secondary">Rejection reason</span>
                  <Input
                    size="md"
                    value={rejectionReason}
                    disabled={busy}
                    onChange={(event) => setRejectionReason(event.target.value)}
                  />
                </label>
              ) : null}
              <label className="flex flex-col gap-1.5">
                <span className="text-body-sm font-medium text-fg-secondary">Review notes</span>
                <Input
                  size="md"
                  value={notes}
                  disabled={busy}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Optional — required when verifying despite OCR fail"
                />
              </label>
            </div>
          ) : null}
        </section>

        <section>
          <h3 className="text-body-sm font-medium text-fg-primary">Review history</h3>
          {history.length === 0 ? (
            <p className="mt-2 text-body-sm text-fg-secondary">No OCR reviews for this credential yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border-default border-t border-border-default">
              {history.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-body-sm font-medium text-fg-primary">
                      {row.extractionStatus || '—'} · {row.humanReviewStatus || '—'}
                    </p>
                    <p className="text-body-sm text-fg-secondary">
                      {row.processedAt
                        ? new Date(row.processedAt).toLocaleString('en-AU')
                        : '—'}
                      {row.complianceStatusApplied
                        ? ` · Compliance ${row.complianceStatusApplied}`
                        : ''}
                    </p>
                  </div>
                  {row.enhanceWithAi ? (
                    <Badge size="lg" fill="subtle" variant="brand">AI</Badge>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        {certification.certificationType?._id ? (
          <section>
            <ProfileFieldSelect
              name="admin-cert-status"
              label="Quick verification status"
              value={certification.verificationStatus || 'Pending'}
              disabled={busy}
              options={STATUS_OPTIONS}
              description="Legacy control without OCR. Prefer Submit OCR review when you extracted fields."
              onChange={(value) => onStatusChange?.(value)}
            />
          </section>
        ) : null}
      </div>
    </FormDrawer>
  )
}

AdminCertificationReviewDrawer.propTypes = {
  open: PropTypes.bool.isRequired,
  certification: PropTypes.object,
  workerId: PropTypes.string,
  workerDisplayName: PropTypes.string,
  updating: PropTypes.bool,
  onClose: PropTypes.func.isRequired,
  onStatusChange: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  onPreviewDocument: PropTypes.func,
  onReviewApplied: PropTypes.func,
}

export default AdminCertificationReviewDrawer
