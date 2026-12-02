import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { FormDrawer } from '../ui/dialog';
import { Button } from '../ui/button/button';
import { Badge } from '../ui/badge';
import { TextField } from '../ui/fields';
import { DateField } from '../ui/fields/DateField';
import {
  SelectContentV2,
  SelectItem,
  SelectTriggerV2,
  SelectV2,
  SelectValue,
} from '../ui/select/select';
import DocumentPreview from '../workerForm/Modals/DocumentPreview';
import {
  fetchCertificationByType,
  updateCertificationByType,
  deleteCertificationDocument,
  replaceWorkerCertification,
} from '../../api/axios';
import { deleteCloudinaryImage } from '../../api/cloudinary';
import { processCertificationDocument } from '../../api/documentOcr';
import {
  mapOcrResponseToFormPatch,
  normalizeInsuranceTypeForForm,
} from '../../lib/documentOcr/mapOcrToCertFields';
import { expandOcrTargetFields } from '../../lib/documentOcr/expandOcrTargetFields';
import { summarizeOcrReview } from '../../lib/documentOcr/ocrReview';
import OcrLlmModeToggle from '../documentOcr/OcrLlmModeToggle';
import OcrReviewBanner from '../documentOcr/OcrReviewBanner';
import CertDocumentsField from './CertDocumentsField';
import {
  AU_STATES,
  formatFieldLabel,
  certStatusVariant,
} from '../workerDashboard/components/DashboardCertificates/certHelpers';

const DOCUMENT_TRACKING_KEY = 'certification_documents_tracking';

function removeDocumentFromLocalStorage(publicId) {
  if (!publicId || typeof window === 'undefined') return;
  try {
    const stored = localStorage.getItem(DOCUMENT_TRACKING_KEY);
    if (!stored) return;
    const tracked = JSON.parse(stored);
    if (tracked?.[publicId]) {
      delete tracked[publicId];
      localStorage.setItem(DOCUMENT_TRACKING_KEY, JSON.stringify(tracked));
    }
  } catch {
    // ignore
  }
}

const toDateValue = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const parseDegree = (raw, options = []) => {
  let value = Array.isArray(raw) ? (raw[0] || '') : (raw || '');
  if (!value) return { degree: '', degreeSelect: '', customDegree: '', showCustom: false };
  if (typeof value === 'string' && value.startsWith('Other|')) {
    return {
      degree: value,
      degreeSelect: 'Other',
      customDegree: value.slice(6),
      showCustom: false,
    };
  }
  if (options.includes(value)) {
    return { degree: value, degreeSelect: value, customDegree: '', showCustom: false };
  }
  return {
    degree: `Other|${value}`,
    degreeSelect: 'Other',
    customDegree: value,
    showCustom: false,
  };
};

export default function CertificationEditorDrawer({
  open,
  typeId,
  /** When set, save creates a replacement subdoc instead of overwriting. */
  replaceCertId = null,
  onClose,
  onSaved,
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({});
  const [initialForm, setInitialForm] = useState({});
  const [cert, setCert] = useState(null);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [deletingIds, setDeletingIds] = useState(() => new Set());
  const [showCustomDegree, setShowCustomDegree] = useState(false);
  const [customDegreeDraft, setCustomDegreeDraft] = useState('');
  const [showCustomInsurance, setShowCustomInsurance] = useState(false);
  const [customInsuranceDraft, setCustomInsuranceDraft] = useState('');
  const [isOcrExtracting, setIsOcrExtracting] = useState(false);
  const [ocrUseLlm, setOcrUseLlm] = useState(false);
  const [ocrHint, setOcrHint] = useState('');
  const [ocrReview, setOcrReview] = useState(null);

  const { data: certData, isLoading: certLoading, error: certQueryError } = useQuery({
    queryKey: ['certificationByType', typeId],
    queryFn: async () => {
      const res = await fetchCertificationByType(typeId);
      if (!res?.data?.success) throw new Error('Failed to fetch certification');
      return res.data.data;
    },
    enabled: Boolean(open && typeId),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!open) {
      setForm({});
      setInitialForm({});
      setCert(null);
      setErrors({});
      setBanner('');
      setSaving(false);
      setShowCustomDegree(false);
      setCustomDegreeDraft('');
      setShowCustomInsurance(false);
      setCustomInsuranceDraft('');
      setIsOcrExtracting(false);
      setOcrHint('');
      return;
    }
    if (!certData) return;

    const options = certData?.certificationType?.educationSetting?.degreeOptions || [];
    const degreeState = certData?.certificationType?.isEducation
      ? parseDegree(certData.degree, options)
      : { degree: '', degreeSelect: '', customDegree: '', showCustom: false };

    const next = {
      ...certData,
      issuedDate: toDateValue(certData.issuedDate),
      expiryDate: toDateValue(certData.expiryDate),
      dateOfCompletion: toDateValue(certData.dateOfCompletion),
      degree: degreeState.degree,
      degreeSelect: degreeState.degreeSelect,
      insuranceType: certData.insuranceType || '',
      documents: Array.isArray(certData.documents) ? certData.documents : [],
    };
    setCert(certData);
    setForm(next);
    setInitialForm(next);
    setCustomDegreeDraft(degreeState.customDegree);
    setShowCustomDegree(degreeState.showCustom);
  }, [open, certData]);

  useEffect(() => {
    if (certQueryError) setBanner(certQueryError.message || 'Failed to load certification');
  }, [certQueryError]);

  const requiredFields = useMemo(
    () => (Array.isArray(cert?.certificationType?.requiredFields)
      ? cert.certificationType.requiredFields
      : []),
    [cert],
  );
  const documentRequired = Boolean(cert?.certificationType?.documentRequired);
  const degreeOptions = cert?.certificationType?.educationSetting?.degreeOptions || [];
  const insuranceOptions = cert?.certificationType?.insuranceSetting?.insuranceOptions
    || ['Public Liability', 'Professional Indemnity', 'Other'];

  const missingFields = useMemo(() => {
    const missing = [];
    for (const field of requiredFields) {
      if (field === 'degree' || field === 'insuranceType') continue;
      if (!form?.[field]) missing.push(field);
    }
    if (cert?.certificationType?.isEducation) {
      const deg = form?.degree;
      const ok = Array.isArray(deg) ? deg.length > 0 : Boolean(deg && deg !== 'Other');
      if (!ok) missing.push('degree');
    }
    if (requiredFields.includes('insuranceType') && !form?.insuranceType) {
      missing.push('insuranceType');
    }
    if (documentRequired && (!Array.isArray(form?.documents) || form.documents.length === 0)) {
      missing.push('documents');
    }
    return missing;
  }, [cert, documentRequired, form, requiredFields]);

  const isDirty = useMemo(() => {
    try {
      return JSON.stringify({
        ...form,
        issuedDate: form.issuedDate?.toISOString?.() || form.issuedDate,
        expiryDate: form.expiryDate?.toISOString?.() || form.expiryDate,
        dateOfCompletion: form.dateOfCompletion?.toISOString?.() || form.dateOfCompletion,
      }) !== JSON.stringify({
        ...initialForm,
        issuedDate: initialForm.issuedDate?.toISOString?.() || initialForm.issuedDate,
        expiryDate: initialForm.expiryDate?.toISOString?.() || initialForm.expiryDate,
        dateOfCompletion: initialForm.dateOfCompletion?.toISOString?.() || initialForm.dateOfCompletion,
      });
    } catch {
      return true;
    }
  }, [form, initialForm]);

  const setField = useCallback((key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev));
  }, []);

  const applyOcrSuggestions = useCallback(async (uploadedDocs, previousDocs) => {
    const previousIds = new Set(
      (previousDocs || []).map((doc) => doc.publicId || doc.uid || doc.url).filter(Boolean),
    );
    const newest = (uploadedDocs || []).find((doc) => {
      const id = doc.publicId || doc.uid || doc.url;
      return id && !previousIds.has(id) && doc.url;
    }) || (uploadedDocs || []).find((doc) => doc.url);

    if (!newest?.url || !cert?.certificationType) return;

    const certType = cert.certificationType;
    const targetFields = expandOcrTargetFields(
      Array.isArray(certType.requiredFields) ? certType.requiredFields : [],
    );
    setIsOcrExtracting(true);
    setOcrHint('');
    setOcrReview(null);

    try {
      const ocrResponse = await processCertificationDocument(
        {
          file_url: newest.url,
          external_document_id: newest.publicId || newest.uid || null,
          file_type_hint: newest.fileType || null,
          mime_type: newest.fileType || null,
          certification_type_name: certType.name,
          target_fields: targetFields,
        },
        { enhanceWithAi: ocrUseLlm },
      );

      if (!ocrResponse) {
        const review = summarizeOcrReview(null, {
          fallbackHint: 'Automatic extraction was unavailable. You can enter the details manually.',
        })
        setOcrReview(review)
        setOcrHint(review.hint)
        return;
      }

      const currentValues = {
        ...form,
        documents: uploadedDocs,
      };
      const insuranceOptions = certType.insuranceSetting?.insuranceOptions
        || certType.insuranceTypeOptions
        || ['Public Liability', 'Professional Indemnity', 'Other'];
      const { patch, filledKeys, status, aiSuggestedKeys } = mapOcrResponseToFormPatch(ocrResponse, {
        dateAs: 'date',
        targetFields,
        currentValues,
        insuranceOptions: insuranceOptions.filter((option) => option !== 'Other'),
        degreeOptions: certType.educationSetting?.degreeOptions || [],
        // New image → replace prior suggestions with this process response
        overwrite: 'newest',
      });

      if (filledKeys.length === 0) {
        const review = summarizeOcrReview(ocrResponse, {
          fallbackHint: status === 'failed'
            ? 'We could not read this document automatically. Please enter the details manually.'
            : 'No fields were extracted from this document. Please check the file and enter any missing details.',
          aiSuggestedKeys: aiSuggestedKeys || [],
        })
        setOcrReview(review)
        setOcrHint(review.hint)
        return;
      }

      const nextPatch = { ...patch };
      if (typeof nextPatch.degree === 'string') {
        if (nextPatch.degree.startsWith('Other|')) {
          nextPatch.degreeSelect = 'Other';
          setCustomDegreeDraft(nextPatch.degree.slice(6));
          setShowCustomDegree(false);
        } else {
          nextPatch.degreeSelect = nextPatch.degree;
        }
      }
      if (nextPatch.insuranceType != null) {
        const normalizedInsurance = normalizeInsuranceTypeForForm(
          nextPatch.insuranceType,
          insuranceOptions.filter((option) => option !== 'Other'),
        );
        if (normalizedInsurance) {
          // Dashboard stores plain custom text (not Other|…) for non-preset values
          nextPatch.insuranceType = normalizedInsurance.startsWith('Other|')
            ? normalizedInsurance.slice(6)
            : normalizedInsurance;
          if (normalizedInsurance.startsWith('Other|')) {
            setCustomInsuranceDraft(normalizedInsurance.slice(6));
            setShowCustomInsurance(false);
          }
        }
      }

      setForm((prev) => ({
        ...prev,
        ...nextPatch,
        // Keep the uploaded files even if OCR somehow returns a documents key
        documents: prev.documents || [],
      }));
      const review = summarizeOcrReview(ocrResponse, {
        fallbackHint: aiSuggestedKeys?.length
          ? 'Some fields are AI-suggested — please confirm. You can still edit anything manually.'
          : 'Fields updated from your document. Please review them — you can still edit anything manually.',
        aiSuggestedKeys: aiSuggestedKeys || [],
      })
      setOcrReview(review)
      setOcrHint(review.hint)
      setErrors((prevErrors) => {
        const cleared = { ...prevErrors };
        Object.keys(nextPatch).forEach((key) => {
          if (cleared[key]) cleared[key] = '';
        });
        return cleared;
      });
    } catch (error) {
      console.warn('Dashboard OCR skipped:', error);
      const review = summarizeOcrReview(null, {
        fallbackHint: 'Automatic extraction failed. You can enter the details manually.',
      })
      setOcrReview(review)
      setOcrHint(review.hint)
    } finally {
      setIsOcrExtracting(false);
    }
  }, [cert, form, ocrUseLlm]);

  const validate = useCallback(() => {
    const next = {};
    for (const field of requiredFields) {
      if (field === 'degree' || field === 'insuranceType') continue;
      if (!form?.[field]) next[field] = `${formatFieldLabel(field)} is required`;
    }
    if (cert?.certificationType?.isEducation) {
      if (!form?.degree || form.degree === 'Other') next.degree = 'Degree is required';
    }
    if (requiredFields.includes('insuranceType') && !form?.insuranceType) {
      next.insuranceType = 'Insurance type is required';
    }
    if (documentRequired && (!form.documents || form.documents.length === 0)) {
      next.documents = 'Upload at least one document';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }, [cert, documentRequired, form, requiredFields]);

  const handleClose = useCallback(() => {
    if (saving) return;
    if (isDirty && !window.confirm('You have unsaved changes. Close without saving?')) return;
    onClose?.();
  }, [isDirty, onClose, saving]);

  const removeDocument = useCallback(async (file) => {
    if (!file) return;
    if (deletingIds.has(file.publicId)) return;
    if (file.publicId) setDeletingIds((prev) => new Set(prev).add(file.publicId));

    const nextDocs = (form.documents || []).filter(
      (doc) => doc.uid !== file.uid && doc.publicId !== file.publicId,
    );
    setField('documents', nextDocs);
    if (file.publicId) removeDocumentFromLocalStorage(file.publicId);

    try {
      if (file.isNew) {
        try { await deleteCloudinaryImage(file.publicId); } catch { /* ignore */ }
      } else if (typeId) {
        const res = await deleteCertificationDocument(typeId, file.publicId);
        if (res?.data?.data) {
          setField('documents', res.data.data.documents || []);
        }
      } else if (file.publicId) {
        await deleteCloudinaryImage(file.publicId);
      }
      if (typeId) {
        await queryClient.invalidateQueries({ queryKey: ['certificationByType', typeId] });
      }
    } catch {
      setBanner('Removed locally but failed to delete in cloud storage.');
    } finally {
      if (file.publicId) {
        setDeletingIds((prev) => {
          const next = new Set(prev);
          next.delete(file.publicId);
          return next;
        });
      }
    }
  }, [deletingIds, form.documents, queryClient, setField, typeId]);

  const handleSave = useCallback(async () => {
    if (!validate()) return;
    setSaving(true);
    setBanner('');
    const prevCert = queryClient.getQueryData(['certificationByType', typeId]);
    const prevOnboarding = queryClient.getQueryData(['onboarding']);
    try {
      const docs = (form.documents || []).map((doc) => ({
        uid: doc.uid,
        url: doc.url,
        publicId: doc.publicId,
        fileName: doc.fileName,
        fileType: doc.fileType,
        uploadedAt: doc.uploadedAt,
        status: doc.status,
      }));
      const payload = {
        ...form,
        issuedDate: form.issuedDate ? new Date(form.issuedDate).toISOString() : undefined,
        expiryDate: form.expiryDate ? new Date(form.expiryDate).toISOString() : undefined,
        dateOfCompletion: form.dateOfCompletion
          ? new Date(form.dateOfCompletion).toISOString()
          : undefined,
        degree: form.degree ? [form.degree] : [],
        documents: docs,
      };

      if (replaceCertId) {
        await replaceWorkerCertification(replaceCertId, {
          certPath: 'certifications',
          certificationType: typeId,
          ...payload,
        });
      } else {
        queryClient.setQueryData(['certificationByType', typeId], (old) => ({ ...(old || {}), ...payload }));
        if (prevOnboarding?.success && prevOnboarding.data?.profile?.certifications) {
          queryClient.setQueryData(['onboarding'], (old) => {
            if (!old?.data?.profile?.certifications) return old;
            return {
              ...old,
              data: {
                ...old.data,
                profile: {
                  ...old.data.profile,
                  certifications: old.data.profile.certifications.map((item) => {
                    const id = item?.certificationType?._id || item?.certificationType;
                    return id === typeId
                      ? {
                          ...item,
                          ...payload,
                          verificationStatus: 'Pending',
                          rejectionReason: undefined,
                          verificationDate: undefined,
                          verifiedBy: undefined,
                        }
                      : item;
                  }),
                },
              },
            };
          });
        }
        await updateCertificationByType(typeId, payload);
      }
      await queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      if (typeId) await queryClient.invalidateQueries({ queryKey: ['certificationByType', typeId] });
      onSaved?.();
      onClose?.();
    } catch (error) {
      try { queryClient.setQueryData(['certificationByType', typeId], prevCert); } catch { /* ignore */ }
      try { if (prevOnboarding) queryClient.setQueryData(['onboarding'], prevOnboarding); } catch { /* ignore */ }
      setBanner(error?.response?.data?.message || error?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  }, [form, onClose, onSaved, queryClient, replaceCertId, typeId, validate]);

  const isLoading = certLoading && !cert;
  const title = replaceCertId
    ? `Replace ${cert?.certificationType?.name || 'certification'}`
    : (cert?.certificationType?.name || 'Edit certification');

  return (
    <>
      <FormDrawer
        open={open}
        onOpenChange={(next) => { if (!next) handleClose(); }}
        title={title}
        description={replaceCertId
          ? 'Upload a renewed document. Your previous certificate stays on file for audit.'
          : 'Update details and documents for this credential.'}
        onClose={handleClose}
        closeDisabled={saving}
        banner={(
          <>
            {missingFields.length > 0 ? (
              <p role="status" className="mx-4 mt-4 rounded-sm bg-bg-warning-subtle px-3 py-2 text-body-sm text-fg-warning sm:mx-6">
                Missing: {missingFields.map(formatFieldLabel).join(', ')}
              </p>
            ) : null}
            {banner ? (
              <p role="alert" className="mx-4 mt-4 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error sm:mx-6">
                {banner}
              </p>
            ) : null}
            {cert?.certificationType?.instructions ? (
              <p className="mx-4 mt-4 rounded-sm bg-bg-secondary px-3 py-2 text-body-sm text-fg-secondary sm:mx-6">
                {cert.certificationType.instructions}
              </p>
            ) : null}
          </>
        )}
        footer={(
          <>
            <div className="flex flex-wrap items-center gap-2">
              {cert?.verificationStatus ? (
                <Badge size="lg" variant={certStatusVariant(cert.verificationStatus)} fill="subtle" className="capitalize">
                  {cert.verificationStatus}
                </Badge>
              ) : null}
              <p className="text-body-sm text-fg-secondary">Required fields are marked.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="secondary" size="lg" onClick={handleClose} disabled={saving} className="w-full cursor-pointer">
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={saving}
                disabled={isLoading || saving}
                leadingIcon={<Check aria-hidden="true" />}
                onClick={handleSave}
                className="w-full cursor-pointer"
              >
                Save changes
              </Button>
            </div>
          </>
        )}
      >
        {isLoading ? (
          <p className="text-body-sm text-fg-secondary">Loading certification…</p>
        ) : (
          <div className="flex flex-col gap-5">
            {cert?.certificationType?.isEducation ? (
              <div className="flex flex-col gap-3">
                <p className="text-body-sm font-medium text-fg-primary">
                  Degree
                  <span className="text-fg-error" aria-hidden="true"> *</span>
                </p>
                <SelectV2
                  value={form.degreeSelect || undefined}
                  onValueChange={(value) => {
                    if (value === 'Other') {
                      setShowCustomDegree(true);
                      setField('degreeSelect', 'Other');
                      setField('degree', 'Other');
                      return;
                    }
                    setShowCustomDegree(false);
                    setCustomDegreeDraft('');
                    setField('degreeSelect', value);
                    setField('degree', value);
                  }}
                  disabled={saving}
                >
                  <SelectTriggerV2 size="lg" className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary">
                    <SelectValue placeholder="Select degree" />
                  </SelectTriggerV2>
                  <SelectContentV2>
                    {[...degreeOptions, 'Other'].map((option) => (
                      <SelectItem key={option} value={option}>{option}</SelectItem>
                    ))}
                  </SelectContentV2>
                </SelectV2>
                {showCustomDegree || (form.degreeSelect === 'Other' && !String(form.degree || '').startsWith('Other|')) ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <TextField
                      className="min-w-0 flex-1"
                      label="Custom degree"
                      value={customDegreeDraft}
                      onChange={(event) => setCustomDegreeDraft(event.target.value)}
                      disabled={saving}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      disabled={saving || !customDegreeDraft.trim()}
                      onClick={() => {
                        const trimmed = customDegreeDraft.trim();
                        setField('degree', `Other|${trimmed}`);
                        setField('degreeSelect', 'Other');
                        setShowCustomDegree(false);
                      }}
                      className="cursor-pointer"
                    >
                      Use this
                    </Button>
                  </div>
                ) : null}
                {typeof form.degree === 'string' && form.degree.startsWith('Other|') ? (
                  <p className="text-body-sm text-fg-secondary">
                    Custom: {form.degree.slice(6)}
                  </p>
                ) : null}
                {errors.degree ? <p className="text-body-sm text-fg-error">{errors.degree}</p> : null}
              </div>
            ) : null}

            {requiredFields.includes('insuranceType') ? (
              <div className="flex flex-col gap-3">
                <p className="text-body-sm font-medium text-fg-primary">
                  Insurance type
                  <span className="text-fg-error" aria-hidden="true"> *</span>
                </p>
                <SelectV2
                  value={
                    insuranceOptions.includes(form.insuranceType)
                      ? form.insuranceType
                      : (form.insuranceType ? 'Other' : undefined)
                  }
                  onValueChange={(value) => {
                    if (value === 'Other') {
                      setShowCustomInsurance(true);
                      return;
                    }
                    setShowCustomInsurance(false);
                    setCustomInsuranceDraft('');
                    setField('insuranceType', value);
                  }}
                  disabled={saving}
                >
                  <SelectTriggerV2 size="lg" className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary">
                    <SelectValue placeholder="Select insurance type" />
                  </SelectTriggerV2>
                  <SelectContentV2>
                    {[...new Set([...insuranceOptions, 'Other'])].map((option) => (
                      <SelectItem key={option} value={option}>{option}</SelectItem>
                    ))}
                  </SelectContentV2>
                </SelectV2>
                {showCustomInsurance || (form.insuranceType && !insuranceOptions.includes(form.insuranceType)) ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <TextField
                      className="min-w-0 flex-1"
                      label="Custom insurance"
                      value={customInsuranceDraft || (insuranceOptions.includes(form.insuranceType) ? '' : form.insuranceType)}
                      onChange={(event) => setCustomInsuranceDraft(event.target.value)}
                      disabled={saving}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="lg"
                      disabled={saving || !(customInsuranceDraft || form.insuranceType)?.trim?.()}
                      onClick={() => {
                        const trimmed = (customInsuranceDraft || form.insuranceType || '').trim();
                        setField('insuranceType', trimmed);
                        setShowCustomInsurance(false);
                      }}
                      className="cursor-pointer"
                    >
                      Use this
                    </Button>
                  </div>
                ) : null}
                {errors.insuranceType ? <p className="text-body-sm text-fg-error">{errors.insuranceType}</p> : null}
              </div>
            ) : null}

            {requiredFields.map((field) => {
              if (field === 'degree' || field === 'insuranceType') return null;
              const label = formatFieldLabel(field);
              if (field.toLowerCase().includes('date')) {
                return (
                  <div key={field} className="flex flex-col gap-1.5">
                    <p className="text-body-sm font-medium text-fg-primary">
                      {label}
                      <span className="text-fg-error" aria-hidden="true"> *</span>
                    </p>
                    <DateField
                      value={form[field] || null}
                      onChange={(next) => setField(field, next)}
                      disabled={saving}
                      error={Boolean(errors[field])}
                    />
                    {errors[field] ? (
                      <p className="text-body-sm text-fg-error" role="alert">{errors[field]}</p>
                    ) : null}
                  </div>
                );
              }
              if (field === 'state') {
                return (
                  <div key={field} className="flex flex-col gap-1.5">
                    <p className="text-body-sm font-medium text-fg-primary">
                      {label}
                      <span className="text-fg-error" aria-hidden="true"> *</span>
                    </p>
                    <SelectV2
                      value={form.state || undefined}
                      onValueChange={(value) => setField('state', value)}
                      disabled={saving}
                    >
                      <SelectTriggerV2 size="lg" className="w-full cursor-pointer bg-bg-secondary hover:bg-bg-primary">
                        <SelectValue placeholder="Select state" />
                      </SelectTriggerV2>
                      <SelectContentV2>
                        {AU_STATES.map((state) => (
                          <SelectItem key={state.value} value={state.value}>{state.label}</SelectItem>
                        ))}
                      </SelectContentV2>
                    </SelectV2>
                    {errors.state ? <p className="text-body-sm text-fg-error">{errors.state}</p> : null}
                  </div>
                );
              }
              return (
                <TextField
                  key={field}
                  label={label}
                  required
                  value={form[field] || ''}
                  onChange={(event) => setField(field, event.target.value)}
                  disabled={saving}
                  error={errors[field]}
                  maxLength={field === 'number' ? 50 : 100}
                />
              );
            })}

            {documentRequired ? (
              <div className="flex flex-col gap-2">
                {isOcrExtracting || ocrHint || ocrReview ? (
                  <OcrReviewBanner
                    extracting={isOcrExtracting}
                    review={ocrReview}
                    hint={ocrHint}
                  />
                ) : (
                  <p className="text-body-sm text-fg-secondary">
                    Upload a clear copy and we can suggest values for empty fields. Manual entry always works.
                  </p>
                )}
                <OcrLlmModeToggle
                  enabled={ocrUseLlm}
                  onChange={setOcrUseLlm}
                  disabled={saving || deletingIds.size > 0 || isOcrExtracting}
                />
                <CertDocumentsField
                  documents={form.documents || []}
                  required
                  disabled={saving || deletingIds.size > 0 || isOcrExtracting}
                  error={errors.documents}
                  onChange={(next) => {
                    const previous = form.documents || [];
                    setField('documents', next);
                    if ((next?.length || 0) > previous.length) {
                      applyOcrSuggestions(next, previous);
                    }
                  }}
                  onPreview={setPreviewDoc}
                  onRemove={removeDocument}
                />
              </div>
            ) : null}
          </div>
        )}
      </FormDrawer>

      <DocumentPreview
        document={previewDoc}
        visible={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        onDelete={async () => {
          if (!previewDoc) return;
          await removeDocument(previewDoc);
          setPreviewDoc(null);
        }}
      />
    </>
  );
}

CertificationEditorDrawer.propTypes = {
  open: PropTypes.bool,
  typeId: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
  onClose: PropTypes.func,
  replaceCertId: PropTypes.string,
  onSaved: PropTypes.func,
};
