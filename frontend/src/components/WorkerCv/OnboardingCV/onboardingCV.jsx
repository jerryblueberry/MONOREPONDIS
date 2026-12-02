import React, { useEffect, useState } from "react";
import {
  Box,
  Typography,
  CircularProgress,
  Chip,
  useTheme,
  useMediaQuery,
  Fade,
  alpha,
} from '@mui/material';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import { Eye, FileText } from 'lucide-react';
import { toast } from 'react-hot-toast';
import api from '../../../api/axios';
import { useAuth } from '../../../hooks/useAuth';
import { Button as UiButton } from '../../ui/button/button';
import useOnboardingStore from '../../../stores/useOnboardingStore';
import DocumentPreview from '../../workerForm/Modals/DocumentPreview';
import { processCertificationDocument } from '../../../api/documentOcr';
import { mapCvOcrToProfilePatch } from '../../../lib/documentOcr/mapCvOcrToProfile';
import OcrLlmModeToggle from '../../documentOcr/OcrLlmModeToggle';

// Helper to extract Cloudinary public_id from a URL
const extractCloudinaryPublicId = (url) => {
  if (!url) return null;
  const cleanUrl = url.split('?')[0];
  const uploadIdx = cleanUrl.indexOf('/upload/');
  if (uploadIdx === -1) return null;
  const afterUpload = cleanUrl.substring(uploadIdx + 8 + 1);
  const lastDot = afterUpload.lastIndexOf('.');
  const publicId = lastDot !== -1 ? afterUpload.substring(0, lastDot) : afterUpload;
  return publicId;
};

const OnboardingCV = ({ cvError }) => {
  const updateCV = useOnboardingStore((state) => state.updateCV);
  const CV = useOnboardingStore((state) => state.profile?.CV);
  const { user } = useAuth();
  const [localCV, setLocalCV] = useState(CV || null);
  const [isUploading, setIsUploading] = useState(false);
  const [ocrUseLlm, setOcrUseLlm] = useState(false);
  const [showCVPreview, setShowCVPreview] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showError, setShowError] = useState(false);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  useEffect(() => {
    if (cvError) {
      setShowError(true);
    } else {
      setShowError(false);
    }
  }, [cvError]);

  const handleCVUpload = async (file) => {
    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      toast.error('Please upload a PDF, JPG, or PNG file.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('File size must be less than 5MB.');
      return;
    }

    try {
      setIsUploading(true);

      const existingCV = localCV || CV;
      const existingPublicId = existingCV && typeof existingCV === 'object'
        ? existingCV.publicId || existingCV.public_id
        : existingCV
          ? extractCloudinaryPublicId(typeof existingCV === 'string' ? existingCV : existingCV.url)
          : null;

      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', 'Certificate(Saas)');
      formData.append('folder', 'SAAS(Support Worker)');

      const userId = user?._id || user?.id;
      const nextPublicId = userId
        ? `SAAS(Support Worker)/${userId}/${Date.now()}`
        : `SAAS(Support Worker)/cv-${Date.now()}`;
      formData.append('public_id', nextPublicId);

      const cloudName = 'dgsphdhns';
      const uploadEndpoint = file.type === 'application/pdf'
        ? `https://api.cloudinary.com/v1_1/${cloudName}/raw/upload`
        : `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`;

      const response = await fetch(uploadEndpoint, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }

      const data = await response.json();
      if (data.secure_url && data.public_id) {
        const fileName = file.name || data.original_filename || 'CV.pdf';
        const fileType = file.type || (fileName.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
        const finalPublicId = data.public_id;

        const cvData = {
          url: data.secure_url,
          publicId: finalPublicId,
          fileName: fileName,
          fileType: fileType,
          fileSize: file.size,
          uploadedAt: new Date().toISOString(),
        };

        updateCV(cvData);
        setLocalCV(cvData);
        if (existingPublicId && existingPublicId !== data.public_id) {
          const previousUrl = existingCV && typeof existingCV === 'object'
            ? existingCV.url
            : typeof existingCV === 'string'
              ? existingCV
              : null;
          api.post('/onboarding/cv/discard', {
            publicId: existingPublicId,
            url: previousUrl,
          }).catch(() => {});
        }
        toast.success(existingPublicId ? 'CV updated successfully!' : 'CV uploaded successfully!');

        // Unblock the upload UI immediately — OCR can fill fields in the background.
        setIsUploading(false);
        setIsDragOver(false);

        void processCertificationDocument(
          {
            file_url: cvData.url,
            external_document_id: finalPublicId,
            mime_type: fileType,
            file_type_hint: fileType,
            certification_type_name: 'CV',
            expected_document_type: 'cv',
            hinted_document_type: 'cv',
          },
          { enhanceWithAi: ocrUseLlm },
        ).then((ocrResponse) => {
          if (!ocrResponse) return;
          const { updateProfile, updateWorkHistory } = useOnboardingStore.getState();
          const patch = mapCvOcrToProfilePatch(ocrResponse, useOnboardingStore.getState(), {
            replaceSummaryAndExperience: true,
          });
          if (patch.profile) updateProfile(patch.profile);
          if (patch.jobs) updateWorkHistory({ jobs: patch.jobs });
          if (patch.filled.length) {
            toast.success('Updated your summary, skills, languages, and experience from the CV. Review them before you continue.');
          }
        });
        return;
      }
      throw new Error('Upload failed: Invalid response from Cloudinary');
    } catch (error) {
      console.error('CV upload error:', error);
      toast.error(error.message || 'Failed to upload CV. Please try again.');
    } finally {
      setIsUploading(false);
      setIsDragOver(false);
    }
  };

  const handleDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setIsDragOver(false);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      handleCVUpload(files[0]);
    }
  };

  const getCVDocument = () => {
    const cvObj = localCV || CV;
    if (!cvObj) return null;
    const url = typeof cvObj === 'string' ? cvObj : cvObj.url;
    const fileName = typeof cvObj === 'object' && cvObj.fileName
      ? cvObj.fileName
      : url?.split('/').pop()?.split('?')[0] || 'CV Document';
    const fileType = typeof cvObj === 'object' && cvObj.fileType
      ? cvObj.fileType
      : url?.endsWith('.pdf')
        ? 'application/pdf'
        : url?.match(/\.(jpg|jpeg|png)$/i)
          ? `image/${url.split('.').pop().toLowerCase()}`
          : '';
    return { url, fileName, fileType };
  };

  useEffect(() => {
    if (CV) {
      setLocalCV(CV);
    }
  }, [CV]);

  const openReplacePicker = () => {
    const fileInput = document.getElementById('cv-upload');
    if (fileInput && !isUploading) fileInput.click();
  };

  const renderCVAdded = () => {
    const doc = getCVDocument();
    if (!doc) return null;
    const kind = doc.fileType?.includes('pdf') || doc.url?.endsWith('.pdf')
      ? 'PDF'
      : doc.fileType?.includes('png') || doc.url?.match(/\.png$/i)
        ? 'PNG'
        : 'JPEG';

    return (
      <div className="flex min-h-12 w-full min-w-0 flex-wrap items-center gap-3 rounded-sm border border-border-default bg-bg-elevated px-4 py-3">
        <FileText className="h-5 w-5 shrink-0 text-fg-secondary" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-body-md font-medium text-fg-primary">{doc.fileName}</p>
          <p className="mt-0.5 truncate text-body-sm text-fg-secondary">{kind} · Uploaded</p>
        </div>
        <UiButton
          type="button"
          variant="secondary"
          size="sm"
          className="cursor-pointer"
          leadingIcon={<Eye />}
          onClick={() => setShowCVPreview(true)}
        >
          Preview
        </UiButton>
        <UiButton
          type="button"
          variant="secondary"
          size="sm"
          className="cursor-pointer"
          loading={isUploading}
          disabled={isUploading}
          onClick={openReplacePicker}
        >
          Replace
        </UiButton>
      </div>
    );
  };

  const renderUploadZone = () => {
    const uploadZoneContent = (
      <Box
        component="label"
        htmlFor="cv-upload"
        onClick={(e) => {
          e.preventDefault();
          const fileInput = document.getElementById('cv-upload');
          if (fileInput && !isUploading) {
            fileInput.click();
          }
        }}
        sx={{
          width: '100%',
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          cursor: isUploading ? 'not-allowed' : 'pointer',
          gap: 1.25,
          position: 'relative',
        }}
      >
        <Box
          sx={{
            width: 32,
            height: 32,
            '@media (min-width: 600px)': { width: 36, height: 36 },
            '@media (min-width: 1024px)': { width: 40, height: 40 },
            borderRadius: 1.5,
            background: isDragOver
              ? `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.15)}, ${alpha(theme.palette.primary.dark, 0.08)})`
              : `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.08)}, ${alpha(theme.palette.primary.light, 0.04)})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: isDragOver
              ? `2px solid ${theme.palette.primary.main}`
              : `1.5px solid ${alpha(theme.palette.primary.main, 0.25)}`,
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            transform: isDragOver ? 'scale(1.05)' : 'scale(1)',
            flexShrink: 0,
            boxShadow: isDragOver
              ? `0 4px 12px ${alpha(theme.palette.primary.main, 0.2)}`
              : `0 1px 4px ${alpha(theme.palette.primary.main, 0.08)}`,
            '&:hover': {
              background: `linear-gradient(135deg, ${alpha(theme.palette.primary.main, 0.15)}, ${alpha(theme.palette.primary.dark, 0.10)})`,
              borderColor: alpha(theme.palette.primary.main, 0.5),
              transform: 'scale(1.03)',
            }
          }}
        >
          {isUploading ? (
            <CircularProgress
              size={isMobile ? 18 : 20}
              color="primary"
              thickness={4}
            />
          ) : (
            <CloudUploadIcon
              sx={{
                fontSize: { xs: 18, sm: 20 },
                color: theme.palette.primary.main,
              }}
            />
          )}
        </Box>

        <Box
          flex={1}
          minWidth={0}
          sx={{
            display: 'flex',
            flexDirection: 'column',
            gap: 0.25,
            alignItems: 'flex-start',
            width: 'auto'
          }}
        >
          <Typography
            variant="subtitle2"
            fontWeight={600}
            color="text.primary"
            sx={{
              fontSize: { xs: '0.8125rem', sm: '0.875rem' },
              lineHeight: 1.2,
            }}
          >
            {isUploading ? 'Uploading...' : isDragOver ? 'Drop here' : 'Upload Resume'}
          </Typography>
        </Box>
      </Box>
    );

    return (
      <Fade in timeout={300}>
        <Box
          onDragEnter={handleDragEnter}
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          sx={{
            px: 2,
            py: 3,
            minHeight: 120,
            boxSizing: 'border-box',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: isDragOver
              ? `2px solid ${theme.palette.primary.main}`
              : `1.5px dashed ${alpha(theme.palette.divider, 0.35)}`,
            bgcolor: isDragOver
              ? alpha(theme.palette.primary.main, 0.06)
              : 'transparent',
            cursor: isUploading ? 'not-allowed' : 'pointer',
            transition: 'all 0.2s ease',
            '&:hover': {
              borderColor: isDragOver
                ? theme.palette.primary.main
                : alpha(theme.palette.primary.main, 0.45),
              bgcolor: isDragOver
                ? alpha(theme.palette.primary.main, 0.08)
                : alpha(theme.palette.primary.main, 0.02),
            },
          }}
        >
          {uploadZoneContent}
        </Box>
      </Fade>
    );
  };

  return (
    <Box className="flex w-full max-w-full flex-col gap-4">
      <Box>
        <Box sx={{
          display: 'flex',
          alignItems: 'center',
          gap: { xs: 0.75, sm: 1 },
          mb: 0.5,
          flexWrap: 'wrap',
        }}>
          <h2
            id="cv-heading"
            className="text-body-md font-semibold text-fg-primary"
          >
            Your resume
          </h2>
          <Chip
            label="Required"
            size="small"
            sx={{
              height: { xs: 22, sm: 24 },
              fontSize: { xs: '0.6875rem', sm: '0.75rem' },
              fontWeight: 700,
              borderRadius: '8px',
              bgcolor: alpha(theme.palette.error.main, 0.1),
              color: theme.palette.error.main,
              border: `1px solid ${alpha(theme.palette.error.main, 0.25)}`,
              lineHeight: 1,
              '& .MuiChip-label': {
                px: { xs: 0.875, sm: 1 },
                py: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              },
            }}
          />
        </Box>
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{
            fontSize: { xs: '0.8125rem', sm: '0.875rem' },
            lineHeight: 1.5,
            fontWeight: 400,
          }}
        >
          Upload your latest resume or CV (PDF, JPG, PNG · Max 5 MB)
        </Typography>
        {showError && cvError ? (
          <p role="alert" className="mt-2 text-body-sm text-fg-error">
            Upload a resume to continue.
          </p>
        ) : null}
      </Box>

      <input
        type="file"
        id="cv-upload"
        accept=".pdf,.jpg,.jpeg,.png"
        onChange={(e) => {
          if (e.target.files && e.target.files[0]) {
            handleCVUpload(e.target.files[0]);
            e.target.value = '';
          }
        }}
        disabled={isUploading}
        style={{ display: 'none' }}
      />

      <OcrLlmModeToggle
        enabled={ocrUseLlm}
        onChange={setOcrUseLlm}
        disabled={isUploading}
        className="mb-3"
      />

      {localCV || CV ? renderCVAdded() : renderUploadZone()}

      {showCVPreview && getCVDocument() && (
        <DocumentPreview
          document={getCVDocument()}
          onClose={() => setShowCVPreview(false)}
          certificateData={null}
        />
      )}
    </Box>
  );
};

export default OnboardingCV;
