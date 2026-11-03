import { useCallback, useRef, useState } from 'react';
import PropTypes from 'prop-types';
import { Trash2, Upload } from 'lucide-react';
import { Button } from '../../../ui/button/button';
import { deleteCloudinaryImage } from '../../../../api/cloudinary';

const CLOUD_NAME = 'dgsphdhns';
const UPLOAD_PRESET = 'Certificate(Saas)';
const UPLOAD_FOLDER = 'SAAS(Support Worker)';
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export const extractCloudinaryPublicId = (url) => {
  if (!url || typeof url !== 'string') return null;
  try {
    const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[^.]+)?$/);
    if (match?.[1]) return decodeURIComponent(match[1]);
    return null;
  } catch {
    return null;
  }
};

const compressImage = (file, { maxWidth = 1800, quality = 0.82 } = {}) => new Promise((resolve) => {
  try {
    if (!file.type.startsWith('image/')) {
      resolve(file);
      return;
    }
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, maxWidth / img.width);
      const width = Math.round(img.width * scale);
      const height = Math.round(img.height * scale);
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(objectUrl);
        if (!blob) {
          resolve(file);
          return;
        }
        resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
      }, 'image/jpeg', quality);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  } catch {
    resolve(file);
  }
});

export const deleteCloudAsset = (publicId) => {
  if (!publicId) return Promise.resolve();
  return deleteCloudinaryImage(publicId).catch((error) => {
    const message = error?.response?.data?.message || error?.message || '';
    if (/not found|already deleted/i.test(message)) return;
    console.warn('Could not delete previous profile photo from Cloudinary:', publicId, error);
  });
};

const ProfilePhotoField = ({
  url = '',
  publicId = '',
  initials = 'W',
  disabled = false,
  onChange,
  onStatus,
}) => {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState('');

  const shown = preview || url;
  const busy = disabled || uploading;

  const emitStatus = useCallback((message, severity = 'info') => {
    onStatus?.({ open: true, message, severity });
  }, [onStatus]);

  const uploadToCloudinary = useCallback(async (file) => {
    const processed = await compressImage(file);
    const formData = new FormData();
    formData.append('file', processed);
    formData.append('upload_preset', UPLOAD_PRESET);
    formData.append('folder', UPLOAD_FOLDER);

    setProgress(25);
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`,
      { method: 'POST', body: formData },
    );
    setProgress(75);
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(detail || 'Upload failed');
    }
    const data = await response.json();
    if (!data?.secure_url || !data?.public_id) {
      throw new Error('Upload failed — no image URL returned');
    }
    setProgress(100);
    return {
      url: data.secure_url,
      publicId: data.public_id,
    };
  }, []);

  const handleFileChange = useCallback(async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      emitStatus('Use a JPG, PNG, or WebP image.', 'error');
      return;
    }
    if (file.size > MAX_BYTES) {
      emitStatus('Image size must be less than 5MB.', 'error');
      return;
    }

    const localPreview = URL.createObjectURL(file);
    setPreview(localPreview);
    setUploading(true);
    setProgress(10);

    try {
      const uploaded = await uploadToCloudinary(file);
      onChange?.({
        url: uploaded.url,
        publicId: uploaded.publicId,
        hasChanged: true,
      });
      setPreview(uploaded.url);
      emitStatus('Photo uploaded. Save changes to keep it on your profile.', 'success');
    } catch (error) {
      console.error('Profile photo upload failed:', error);
      setPreview('');
      emitStatus('Could not upload that image. Try another file.', 'error');
    } finally {
      setUploading(false);
      setTimeout(() => setProgress(0), 400);
      URL.revokeObjectURL(localPreview);
    }
  }, [emitStatus, onChange, publicId, uploadToCloudinary, url]);

  const handleRemove = useCallback(() => {
    if (!shown || busy) return;
    if (!window.confirm('Remove your profile photo?')) return;

    onChange?.({ url: '', publicId: '', hasChanged: true });
    setPreview('');
    emitStatus('Photo removed. Save changes to update your profile.', 'info');
  }, [busy, emitStatus, onChange, shown]);

  return (
    <div className="flex flex-col gap-4 rounded-sm border border-border-default bg-bg-secondary p-4 sm:flex-row sm:items-center">
      <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-bg-primary text-body-lg font-medium text-fg-primary">
        {shown ? (
          <img src={shown} alt="" className="h-full w-full object-cover" />
        ) : (
          initials
        )}
        {uploading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-bg-primary/70">
            <div
              className="size-8 animate-spin rounded-full border-2 border-border-default border-t-border-brand"
              aria-hidden="true"
            />
          </div>
        ) : null}
      </div>

      <div className="min-w-0 flex-1">
        <p className="text-body-sm text-fg-secondary">JPG, PNG, or WebP. Max 5MB.</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/jpg,image/png,image/webp"
            aria-label="Profile photo"
            className="sr-only"
            onChange={handleFileChange}
            disabled={busy}
          />
          <Button
            type="button"
            variant="secondary"
            size="lg"
            leadingIcon={<Upload aria-hidden="true" />}
            disabled={busy}
            loading={uploading}
            onClick={() => fileRef.current?.click()}
            className="cursor-pointer"
          >
            {shown ? 'Replace photo' : 'Choose image'}
          </Button>
          {shown ? (
            <Button
              type="button"
              variant="tertiary"
              destructive
              size="lg"
              leadingIcon={<Trash2 aria-hidden="true" />}
              disabled={busy}
              onClick={handleRemove}
              className="cursor-pointer"
            >
              Remove
            </Button>
          ) : null}
        </div>
        {uploading ? (
          <div className="mt-3">
            <div
              className="h-1.5 overflow-hidden rounded-full bg-bg-primary"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              aria-label="Upload progress"
            >
              <div
                className="h-full rounded-full bg-bg-brand-solid transition-[width] duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-1.5 text-body-sm tabular-nums text-fg-secondary">
              Uploading… {progress}%
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
};

ProfilePhotoField.propTypes = {
  url: PropTypes.string,
  publicId: PropTypes.string,
  initials: PropTypes.string,
  disabled: PropTypes.bool,
  onChange: PropTypes.func.isRequired,
  onStatus: PropTypes.func,
};

export default ProfilePhotoField;
