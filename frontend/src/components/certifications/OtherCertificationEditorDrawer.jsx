import { useCallback, useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { FormDrawer } from '../ui/dialog';
import { Button } from '../ui/button/button';
import { TextField } from '../ui/fields';
import DocumentPreview from '../workerForm/Modals/DocumentPreview';
import {
  createOtherCertification,
  fetchOtherCertificationById,
  updateOtherCertificationById,
  replaceWorkerCertification,
} from '../../api/axios';
import { deleteCloudinaryImage } from '../../api/cloudinary';
import CertDocumentsField from './CertDocumentsField';
import { applyOtherCertificationToOnboardingCache } from './otherCertCache';

const MAX_FILES = 4;

export default function OtherCertificationEditorDrawer({
  open,
  id,
  mode = 'edit',
  onClose,
  onSaved,
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [initialTitle, setInitialTitle] = useState('');
  const [documents, setDocuments] = useState([]);
  const [initialDocuments, setInitialDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [banner, setBanner] = useState('');
  const [previewDoc, setPreviewDoc] = useState(null);

  const load = useCallback(async () => {
    if (!open) return;
    setBanner('');
    setErrors({});
    if (mode === 'create') {
      setTitle('');
      setInitialTitle('');
      setDocuments([]);
      setInitialDocuments([]);
      return;
    }
    // edit + replace both load the existing other-cert as the draft baseline
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetchOtherCertificationById(id);
      if (!res?.data?.success) throw new Error('Failed to load');
      const data = res.data.data;
      const docs = Array.isArray(data.documents) ? data.documents : [];
      setTitle(data.certificationTitle || '');
      setInitialTitle(data.certificationTitle || '');
      setDocuments(docs);
      setInitialDocuments(docs);
    } catch (error) {
      setBanner(error?.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [open, id, mode]);

  useEffect(() => {
    load();
  }, [load]);

  const isDirty = useMemo(() => {
    if (title.trim() !== initialTitle.trim()) return true;
    if (documents.length !== initialDocuments.length) return true;
    const currentIds = documents.map((doc) => doc.publicId || doc.uid).join('|');
    const initialIds = initialDocuments.map((doc) => doc.publicId || doc.uid).join('|');
    return currentIds !== initialIds;
  }, [documents, initialDocuments, initialTitle, title]);

  const handleClose = useCallback(() => {
    if (saving) return;
    if (isDirty && !window.confirm('You have unsaved changes. Close without saving?')) return;
    onClose?.();
  }, [isDirty, onClose, saving]);

  const removeDoc = useCallback(async (file) => {
    setDocuments((prev) => prev.filter(
      (doc) => (doc.uid || doc.publicId) !== (file.uid || file.publicId),
    ));
    if (!file?.publicId) return;
    try {
      await deleteCloudinaryImage(file.publicId);
    } catch {
      setBanner('Removed locally but failed to delete in cloud storage.');
    }
  }, []);

  const validate = useCallback(() => {
    const next = {};
    if (!title.trim()) next.title = 'Enter a title';
    if (!documents.length) next.documents = 'Upload at least one document';
    setErrors(next);
    return Object.keys(next).length === 0;
  }, [documents.length, title]);

  const save = useCallback(async () => {
    if (!validate()) return;
    setSaving(true);
    setBanner('');
    try {
      const payload = {
        certificationTitle: title.trim(),
        documents: documents.map((doc) => ({
          uid: doc.uid,
          url: doc.url,
          publicId: doc.publicId,
          fileName: doc.fileName,
          fileType: doc.fileType,
          uploadedAt: doc.uploadedAt,
          status: doc.status,
        })),
      };
      let saved;
      if (mode === 'replace' && id) {
        const res = await replaceWorkerCertification(id, {
          certPath: 'otherCertifications',
          ...payload,
        });
        saved = res?.data?.data?.replacement || res?.data?.data;
        await queryClient.invalidateQueries({ queryKey: ['onboarding'] });
      } else if (mode === 'create') {
        const res = await createOtherCertification(payload);
        saved = res?.data?.data;
        applyOtherCertificationToOnboardingCache(queryClient, saved, 'create');
      } else {
        const res = await updateOtherCertificationById(id, payload);
        saved = res?.data?.data;
        applyOtherCertificationToOnboardingCache(queryClient, saved, 'upsert');
      }
      onSaved?.(saved);
      onClose?.();
    } catch (error) {
      setBanner(error?.response?.data?.message || error?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  }, [documents, id, mode, onClose, onSaved, queryClient, title, validate]);

  return (
    <>
      <FormDrawer
        open={open}
        onOpenChange={(next) => { if (!next) handleClose(); }}
        title={mode === 'create' ? 'Add other certification' : 'Edit other certification'}
        description="Additional credentials that sit outside the required set."
        onClose={handleClose}
        closeDisabled={saving}
        banner={banner ? (
          <p role="alert" className="mx-4 mt-4 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error sm:mx-6">
            {banner}
          </p>
        ) : null}
        footer={(
          <>
            <p className="text-body-sm text-fg-secondary">Title and at least one document are required.</p>
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="secondary" size="lg" onClick={handleClose} disabled={saving} className="w-full cursor-pointer">
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={saving}
                disabled={loading || saving}
                leadingIcon={<Check aria-hidden="true" />}
                onClick={save}
                className="w-full cursor-pointer"
              >
                Save changes
              </Button>
            </div>
          </>
        )}
      >
        {loading ? (
          <p className="text-body-sm text-fg-secondary">Loading certification…</p>
        ) : (
          <div className="flex flex-col gap-5">
            <TextField
              label="Title"
              required
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
              }}
              disabled={saving}
              error={errors.title}
              maxLength={80}
              placeholder="e.g. Manual Handling Training"
            />
            <CertDocumentsField
              documents={documents}
              maxFiles={MAX_FILES}
              folder="SAAS(Other Certificates)"
              required
              disabled={saving}
              error={errors.documents}
              onChange={(next) => {
                setDocuments(next);
                if (errors.documents) setErrors((prev) => ({ ...prev, documents: '' }));
              }}
              onPreview={setPreviewDoc}
              onRemove={removeDoc}
            />
          </div>
        )}
      </FormDrawer>

      <DocumentPreview
        document={previewDoc}
        visible={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        onDelete={async () => {
          if (!previewDoc) return;
          await removeDoc(previewDoc);
          setPreviewDoc(null);
        }}
      />
    </>
  );
}

OtherCertificationEditorDrawer.propTypes = {
  open: PropTypes.bool,
  id: PropTypes.string,
  mode: PropTypes.oneOf(['edit', 'create', 'replace']),
  onClose: PropTypes.func,
  onSaved: PropTypes.func,
};
