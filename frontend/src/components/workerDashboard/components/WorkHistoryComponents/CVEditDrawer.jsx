import { useCallback, useEffect, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, FileText, Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { FormDrawer } from '../../../ui/dialog';
import { Button } from '../../../ui/button/button';
import { Badge } from '../../../ui/badge';
import DocumentPreview from '../../../workerForm/Modals/DocumentPreview';
import { updateWorkHistorySection } from '../../../../api/axios';
import { deleteCloudinaryImage } from '../../../../api/cloudinary';
import { applyWorkHistorySectionToOnboardingCache } from './workHistoryCache';

const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const MAX_BYTES = 5 * 1024 * 1024;

const formatFileSize = (bytes) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getFileTypeFromUrl = (url) => {
  if (!url) return 'application/pdf';
  if (url.endsWith('.pdf')) return 'application/pdf';
  if (url.match(/\.(jpg|jpeg)$/i)) return 'image/jpeg';
  if (url.match(/\.png$/i)) return 'image/png';
  return 'application/pdf';
};

const getFileTypeLabel = (url) => {
  if (!url) return 'Document';
  if (url.endsWith('.pdf')) return 'PDF';
  if (url.match(/\.(jpg|jpeg|png)$/i)) return 'Image';
  return 'Document';
};

const CVEditDrawer = ({
  open,
  onClose,
  initialCV = null,
  onSaveSuccess = null,
}) => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState('');
  const [filePreview, setFilePreview] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [banner, setBanner] = useState('');
  const [currentCV, setCurrentCV] = useState(initialCV);
  const [previewDocument, setPreviewDocument] = useState(null);

  useEffect(() => {
    if (!open) return;
    setCurrentCV(initialCV);
    setFile(null);
    setFileName('');
    setFilePreview(null);
    setUploadProgress(0);
    setBanner('');
  }, [open, initialCV]);

  const extractCloudinaryPublicId = useCallback((url) => {
    if (!url || typeof url !== 'string') return null;
    try {
      const cleanUrl = url.split('?')[0].split('#')[0];
      const uploadPattern = /\/upload\/(?:v\d+\/)?/;
      const match = cleanUrl.match(uploadPattern);
      if (!match) return null;
      const uploadIdx = cleanUrl.indexOf(match[0]);
      const afterUpload = cleanUrl.substring(uploadIdx + match[0].length);
      if (!afterUpload) return null;
      const lastDot = afterUpload.lastIndexOf('.');
      const publicId = lastDot !== -1 ? afterUpload.substring(0, lastDot) : afterUpload;
      if (!publicId?.trim()) return null;
      return publicId.trim();
    } catch {
      return null;
    }
  }, []);

  const handleFileChange = useCallback((event) => {
    const selectedFile = event.target.files?.[0];
    if (!selectedFile) return;
    if (!ALLOWED_TYPES.includes(selectedFile.type)) {
      toast.error('Please upload a PDF, JPG, or PNG file.');
      return;
    }
    if (selectedFile.size > MAX_BYTES) {
      toast.error('File size must be less than 5MB.');
      return;
    }
    setFile(selectedFile);
    setFileName(selectedFile.name);
    setBanner('');
    setUploadProgress(0);
    if (selectedFile.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onloadend = () => setFilePreview(reader.result);
      reader.readAsDataURL(selectedFile);
    } else {
      setFilePreview(null);
    }
  }, []);

  const handleFileUpload = useCallback(async (fileToUpload) => {
    setIsUploading(true);
    setUploadProgress(10);
    try {
      const formData = new FormData();
      formData.append('file', fileToUpload);
      formData.append('upload_preset', 'Certificate(Saas)');
      formData.append('folder', 'SAAS(Support Worker)');
      setUploadProgress(30);
      const response = await fetch(
        'https://api.cloudinary.com/v1_1/dgsphdhns/upload',
        { method: 'POST', body: formData },
      );
      setUploadProgress(70);
      if (!response.ok) throw new Error('Upload failed');
      const data = await response.json();
      setUploadProgress(90);
      if (!data.secure_url) throw new Error('Upload failed - no URL returned');
      setUploadProgress(100);
      await new Promise((resolve) => setTimeout(resolve, 200));
      return data.secure_url;
    } catch (error) {
      setUploadProgress(0);
      throw new Error(error.message || 'Failed to upload file');
    } finally {
      setIsUploading(false);
      setTimeout(() => setUploadProgress(0), 400);
    }
  }, []);

  const deleteOldCVFromCloudinary = useCallback((publicId) => {
    if (!publicId) return;
    deleteCloudinaryImage(publicId)
      .then(() => {})
      .catch((error) => {
        const message = error?.response?.data?.message || error?.message || '';
        const isNotFound = message.includes('not found') || message.includes('already deleted');
        if (!isNotFound) {
          console.warn('Failed to delete old CV from Cloudinary:', publicId, error);
        }
      });
  }, []);

  const handleDelete = useCallback(async () => {
    if (!currentCV) return;
    if (!window.confirm('Delete this CV? This cannot be undone.')) return;
    setIsSubmitting(true);
    setBanner('');
    try {
      const publicId = extractCloudinaryPublicId(currentCV);
      const response = await updateWorkHistorySection('CV', null);
      if (response.data.success) {
        if (publicId) deleteOldCVFromCloudinary(publicId);
        applyWorkHistorySectionToOnboardingCache(queryClient, 'CV', {
          CV: null,
          profileCompletion: response.data.data?.profileCompletion,
        });
        toast.success('CV removed successfully');
        setCurrentCV(null);
        setFile(null);
        setFileName('');
        setFilePreview(null);
        onSaveSuccess?.();
        onClose?.();
      }
    } catch (error) {
      const message = error?.response?.data?.message || error?.message || 'Failed to remove CV';
      setBanner(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }, [currentCV, extractCloudinaryPublicId, deleteOldCVFromCloudinary, queryClient, onSaveSuccess, onClose]);

  const handleClose = useCallback(() => {
    if (isSubmitting || isUploading) return;
    setBanner('');
    onClose?.();
  }, [isSubmitting, isUploading, onClose]);

  const handleSubmit = useCallback(async () => {
    if (!file && !currentCV) {
      setBanner('Please select a file to upload');
      return;
    }
    setIsSubmitting(true);
    setBanner('');
    try {
      let cvUrl = currentCV;
      let oldPublicId = null;
      if (currentCV && file) oldPublicId = extractCloudinaryPublicId(currentCV);
      if (file) cvUrl = await handleFileUpload(file);
      const response = await updateWorkHistorySection('CV', cvUrl);
      if (response.data.success) {
        if (oldPublicId && cvUrl) deleteOldCVFromCloudinary(oldPublicId);
        const savedCv = response.data.data?.CV ?? cvUrl;
        const savedUrl = typeof savedCv === 'string' ? savedCv : (savedCv?.url || null);
        applyWorkHistorySectionToOnboardingCache(queryClient, 'CV', {
          CV: savedCv,
          profileCompletion: response.data.data?.profileCompletion,
        });
        toast.success(savedUrl ? 'CV updated successfully' : 'CV removed successfully');
        setCurrentCV(savedUrl);
        setFile(null);
        setFileName('');
        setFilePreview(null);
        onSaveSuccess?.();
        onClose?.();
      }
    } catch (error) {
      const message = error?.response?.data?.message || error?.message || 'Failed to update CV';
      setBanner(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  }, [
    file,
    currentCV,
    handleFileUpload,
    extractCloudinaryPublicId,
    deleteOldCVFromCloudinary,
    queryClient,
    onSaveSuccess,
    onClose,
  ]);

  const busy = isSubmitting || isUploading;
  const FileGlyph = file?.type?.startsWith('image/') || getFileTypeFromUrl(currentCV || '').startsWith('image/')
    ? ImageIcon
    : FileText;

  return (
    <>
      <FormDrawer
        open={open}
        onOpenChange={(next) => { if (!next) handleClose(); }}
        title="Resume / CV"
        description={isUploading ? 'Uploading document…' : 'Upload or replace your resume.'}
        onClose={handleClose}
        closeDisabled={busy}
        banner={(
          <>
            {isUploading ? (
              <div className="mx-4 mt-4 sm:mx-6">
                <div className="h-1 overflow-hidden rounded-full bg-bg-secondary">
                  <div
                    className="h-full bg-bg-brand-solid transition-[width] duration-200"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="mt-2 text-body-sm text-fg-secondary">{uploadProgress}% uploaded</p>
              </div>
            ) : null}
            {banner ? (
              <p role="alert" className="mx-4 mt-4 rounded-sm bg-bg-error-subtle px-3 py-2 text-body-sm text-fg-error sm:mx-6">
                {banner}
              </p>
            ) : null}
          </>
        )}
        footer={(
          <div className="grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={handleClose}
              disabled={busy}
              className="w-full cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={handleSubmit}
              disabled={busy || (!file && !currentCV)}
              className="w-full cursor-pointer"
            >
              {isUploading
                ? `Uploading ${uploadProgress}%`
                : isSubmitting
                  ? 'Saving…'
                  : (currentCV ? 'Update' : 'Upload')}
            </Button>
          </div>
        )}
      >
        <div className="flex flex-col gap-4">
          {currentCV ? (
            <div className="rounded-sm border border-border-default px-3 py-4 sm:px-4">
              <div className="flex items-start gap-3">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm bg-bg-brand-subtle text-fg-brand">
                  <FileGlyph className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-body-md font-medium text-fg-primary">Current document</p>
                  <div className="mt-1">
                    <Badge size="lg" variant="gray" fill="subtle">
                      {getFileTypeLabel(currentCV)}
                    </Badge>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="tertiary"
                  size="md"
                  leadingIcon={<Trash2 aria-hidden="true" />}
                  onClick={handleDelete}
                  disabled={busy}
                  className="cursor-pointer text-fg-error hover:bg-bg-error-subtle hover:text-fg-error"
                >
                  Remove
                </Button>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                leadingIcon={<Eye aria-hidden="true" />}
                onClick={() => setPreviewDocument({
                  url: currentCV,
                  fileName: 'Current CV',
                  fileType: getFileTypeFromUrl(currentCV),
                })}
                disabled={busy}
                className="mt-3 w-full cursor-pointer"
              >
                Preview document
              </Button>
            </div>
          ) : null}

          <div
            className={[
              'rounded-sm border border-dashed px-4 py-8 text-center',
              banner && !file ? 'border-border-error bg-bg-error-subtle' : 'border-border-default bg-bg-secondary',
            ].join(' ')}
          >
            {filePreview ? (
              <button
                type="button"
                className="mx-auto mb-3 block cursor-pointer"
                onClick={() => setPreviewDocument({
                  url: filePreview,
                  fileName,
                  fileType: file?.type,
                })}
              >
                <img
                  src={filePreview}
                  alt="Selected file preview"
                  className="mx-auto max-h-40 rounded-sm border border-border-default object-contain"
                />
              </button>
            ) : (
              <span className="mx-auto mb-3 inline-flex size-11 items-center justify-center rounded-sm bg-bg-elevated text-fg-secondary">
                {file ? <FileText className="h-5 w-5" aria-hidden="true" /> : <Upload className="h-5 w-5" aria-hidden="true" />}
              </span>
            )}

            <p className="text-body-md font-medium text-fg-primary">
              {file ? fileName : 'Choose a file to upload'}
            </p>
            {file ? (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <Badge size="lg" variant="success" fill="subtle">{formatFileSize(file.size)}</Badge>
                <Badge size="lg" variant="success" fill="subtle">Ready</Badge>
                {currentCV ? (
                  <Badge size="lg" variant="warning" fill="subtle">Will replace</Badge>
                ) : null}
              </div>
            ) : (
              <p className="mt-1 text-body-sm text-fg-secondary">PDF, JPG, or PNG · Max 5MB</p>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={handleFileChange}
              className="sr-only"
              id="cv-upload-input"
              disabled={busy}
            />
            <Button
              type="button"
              variant={file ? 'secondary' : 'primary'}
              size="lg"
              leadingIcon={<Upload aria-hidden="true" />}
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 cursor-pointer"
            >
              {file ? 'Change file' : (currentCV ? 'Replace document' : 'Choose file')}
            </Button>
          </div>
        </div>
      </FormDrawer>

      {previewDocument ? (
        <DocumentPreview
          document={previewDocument}
          onClose={() => setPreviewDocument(null)}
        />
      ) : null}
    </>
  );
};

CVEditDrawer.propTypes = {
  open: PropTypes.bool,
  onClose: PropTypes.func,
  initialCV: PropTypes.string,
  onSaveSuccess: PropTypes.func,
};

export default CVEditDrawer;
