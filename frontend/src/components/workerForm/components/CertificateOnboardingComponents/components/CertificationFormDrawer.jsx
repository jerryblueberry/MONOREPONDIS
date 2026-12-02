import React from 'react';
import {
  Drawer,
  Form,
  Button,
  Alert,
  Select,
  Input,
  Upload,
  Space,
  Tooltip
} from 'antd';
import {
  PlusOutlined,
  DeleteOutlined,
  EyeOutlined,
  FilePdfOutlined,
  FileOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import { toast } from 'react-hot-toast';
import RenderEducationFields from '../../../../WorkerCertificateOnboarding/RenderEducationFields';
import RenderInsuranceField from '../../../../WorkerCertificateOnboarding/RenderInsuranceField';
import { DateField } from '../../../../ui/fields/DateField';
import { NATIONALITIES } from '../../../../../utils/constants';
import { AUSTRALIAN_STATES } from '../constants';
import {
  formatFieldLabel,
  getFieldTooltip,
  isWorkingWithChildrenCheck,
} from '../utils/certificationHelpers';
import OcrLlmModeToggle from '../../../../documentOcr/OcrLlmModeToggle';
import OcrReviewBanner from '../../../../documentOcr/OcrReviewBanner';

const { Option } = Select;

/** Bridges Ant Form dayjs values to the shared Tailwind DateField. */
function FormDateField({ value, onChange, ...props }) {
  return (
    <DateField
      {...props}
      value={value ? (typeof value?.toDate === 'function' ? value.toDate() : value) : null}
      onChange={(next) => onChange?.(next ? dayjs(next) : null)}
    />
  );
}

// File upload constants
const allowedFileTypes = ['application/pdf', 'image/jpeg', 'image/png'];
const maxFileSize = 5 * 1024 * 1024; // 5MB
const maxFiles = 2;

/**
 * Extract publicId from Cloudinary URL
 * @param {string} url - Cloudinary URL
 * @returns {string|null} Public ID or null
 */
const extractPublicIdFromUrl = (url) => {
  if (!url || typeof url !== 'string') return null;
  
  try {
    // Cloudinary URL format: https://res.cloudinary.com/{cloud_name}/image/upload/{version}/{public_id}.{format}
    const match = url.match(/\/upload\/(?:v\d+\/)?(.+?)(?:\.[^.]+)?$/);
    if (match && match[1]) {
      return decodeURIComponent(match[1]);
    }
    
    // Fallback: if URL contains publicId directly
    const publicIdMatch = url.match(/public[Ii]d[=:]([^&]+)/);
    if (publicIdMatch && publicIdMatch[1]) {
      return decodeURIComponent(publicIdMatch[1]);
    }
    
    return null;
  } catch (error) {
    console.error('Error extracting publicId from URL:', error);
    return null;
  }
};

const isPdfDocument = (file) => {
  const mime = file?.type || file?.mimeType || file?.fileType || '';
  const name = file?.name || file?.fileName || '';
  const url = file?.url || '';
  return (
    mime === 'application/pdf'
    || /\.pdf($|\?)/i.test(name)
    || /\.pdf($|\?)/i.test(url)
  );
};

const isImageDocument = (file) => {
  if (!file || isPdfDocument(file)) return false;
  const mime = file.type || file.mimeType || file.fileType || '';
  if (typeof mime === 'string' && mime.startsWith('image/')) return true;
  const name = file.name || file.fileName || file.url || '';
  return /\.(jpe?g|png|webp|gif)($|\?)/i.test(name);
};

/** Cloudinary image / first-page PDF preview for upload cards. */
const buildDocumentThumbUrl = (doc) => {
  if (!doc) return undefined;
  if (doc.thumbUrl) return doc.thumbUrl;
  const url = doc.url;
  if (!url || typeof url !== 'string') return undefined;
  if (isImageDocument(doc)) return url;
  if (isPdfDocument(doc) && url.includes('/upload/')) {
    return url.replace('/upload/', '/upload/f_jpg,pg_1,c_fill,w_240,h_240,q_auto/');
  }
  return undefined;
};

/** Ensure Ant Upload + itemRender always have preview-ready fields. */
const normalizeUploadFile = (doc, index = 0) => {
  if (!doc) return null;
  const uid = doc.uid || doc.publicId || doc.url || `doc-${index}`;
  const name = doc.name || doc.fileName || `Document ${index + 1}`;
  const type = doc.type || doc.fileType || doc.mimeType || '';
  const url = doc.url || null;
  const normalized = {
    ...doc,
    uid,
    name,
    type,
    url,
    fileName: doc.fileName || name,
    fileType: doc.fileType || type,
    status: doc.status || 'done',
  };
  return {
    ...normalized,
    thumbUrl: buildDocumentThumbUrl(normalized),
  };
};

/**
 * Certification Form Drawer Component
 * Drawer for adding/editing certification details
 */
const CertificationFormDrawer = ({
  visible,
  cert,
  certType,
  isWWCC,
  wwccDraft,
  setWwccDraft, // Add callback to update wwccDraft
  certForm,
  isFormValid,
  setIsFormValid,
  uploadFileList,
  uploadDisabled,
  isOcrExtracting = false,
  ocrHint = '',
  ocrReview = null,
  ocrUseLlm = false,
  onOcrUseLlmChange,
  onClose,
  onFinish,
  onDocumentUpload,
  onRemoveDocument,
  onDocumentPreview,
  currentCertIndex,
  DocumentTrackingService, // Add DocumentTrackingService as prop
  // Degree state
  showCustomDegree,
  setShowCustomDegree,
  customDegreeValue,
  setCustomDegreeValue,
  customDegreeInputRef,
  degreeSelectRef,
  // Insurance state
  showCustomInsurance,
  setShowCustomInsurance,
  customInsuranceValue,
  setCustomInsuranceValue,
  customInsuranceInputRef,
  insuranceSelectRef
}) => {
  if (!visible || !certType) return null;

  const normalizedFileList = (uploadFileList || [])
    .map((doc, index) => normalizeUploadFile(doc, index))
    .filter(Boolean);

  const handleFieldsChange = (_, allFields) => {
    const hasErrors = allFields.some(field => field.errors.length > 0);
    setIsFormValid(!hasErrors);
  };

  return (
    <Drawer
      title={
        <Space>
          <span>{cert?.certTypeName || certType?.name || 'Certification'} </span>
          {!isWorkingWithChildrenCheck(cert) && <span style={{ color: 'red' }}>*</span>}
        </Space>
      }
      width={600}
      open={visible}
      onClose={onClose}
      footer={
        <div style={{ textAlign: 'right' }}>
          <Button onClick={onClose} style={{ marginRight: 8 }}>
            Cancel
          </Button>
          <Button
            type="primary"
            onClick={() => certForm.submit()}
            disabled={!isFormValid}
          >
            Save
          </Button>
        </div>
      }
      bodyStyle={{ paddingBottom: 80 }}
    >
      {certType.instructions && (
        <Alert
          message="Instructions"
          description={certType.instructions}
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
        />
      )}

      <Alert
        message="Automatic document reading"
        description="Upload a clear PDF or photo of this certificate and our system can suggest values for the required fields. You can always edit or enter them manually."
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
      />

      {typeof onOcrUseLlmChange === 'function' ? (
        <div style={{ marginBottom: 16 }}>
          <OcrLlmModeToggle
            enabled={ocrUseLlm}
            onChange={onOcrUseLlmChange}
            disabled={uploadDisabled || isOcrExtracting}
          />
        </div>
      ) : null}

      {(isOcrExtracting || ocrHint || ocrReview) ? (
        <div style={{ marginBottom: 16 }}>
          <OcrReviewBanner
            extracting={isOcrExtracting}
            review={ocrReview}
            hint={ocrHint}
          />
        </div>
      ) : null}

      <Form
        form={certForm}
        layout="vertical"
        onFinish={onFinish}
        initialValues={(() => {
          const safeCert = (!cert?.documents || cert.documents.length === 0) && certType?.documentRequired
            ? {
                ...cert,
                number: undefined,
                issuer: undefined,
                issuedDate: undefined,
                expiryDate: undefined,
                dateOfCompletion: undefined,
                degree: undefined,
                insuranceType: undefined,
                state: undefined,
                country: undefined,
              }
            : cert;
          return {
            ...safeCert,
            issuedDate: safeCert?.issuedDate ? dayjs(safeCert.issuedDate) : null,
            expiryDate: safeCert?.expiryDate ? dayjs(safeCert.expiryDate) : null,
            degree: Array.isArray(safeCert?.degree)
              ? safeCert.degree
              : (safeCert?.degree ? [safeCert.degree] : []),
          };
        })()}
        onFieldsChange={handleFieldsChange}
      >
        <RenderEducationFields
          certType={certType}
          certIndex={currentCertIndex}
          showCustomDegree={showCustomDegree}
          setShowCustomDegree={setShowCustomDegree}
          customDegreeValue={customDegreeValue}
          setCustomDegreeValue={setCustomDegreeValue}
          certForm={certForm}
          customDegreeInputRef={customDegreeInputRef}
          degreeSelectRef={degreeSelectRef}
        />

        {/* Insurance Type Field */}
        {certType.requiredFields.includes('insuranceType') && (
          <RenderInsuranceField
            showCustomInsurance={showCustomInsurance}
            setShowCustomInsurance={setShowCustomInsurance}
            customInsuranceValue={customInsuranceValue}
            setCustomInsuranceValue={setCustomInsuranceValue}
            certForm={certForm}
            customInsuranceInputRef={customInsuranceInputRef}
            insuranceSelectRef={insuranceSelectRef}
          />
        )}

        {/* Other required fields */}
        {certType.requiredFields.map(field => {
          if (field === 'degree' || field === 'insuranceType') return null;
          
          const isDateField = field.toLowerCase().includes('date');
          const fieldLabel = formatFieldLabel(field);
          const fieldTooltip = getFieldTooltip(field);

          return (
            <Form.Item
              key={field}
              name={field}
              label={fieldLabel}
              rules={[{ required: true, message: `Please enter ${fieldLabel}` }]}
              tooltip={fieldTooltip}
              style={{ marginBottom: 16 }}
            >
              {isDateField ? (
                <FormDateField
                  disableFuture={field === 'issuedDate'}
                  disablePast={field === 'expiryDate'}
                />
              ) : field === 'country' ? (
                <Select
                  placeholder="Select country"
                  showSearch
                  optionFilterProp="children"
                  filterOption={(input, option) =>
                    option.children.toLowerCase().indexOf(input.toLowerCase()) >= 0
                  }
                >
                  {NATIONALITIES.map(option => (
                    <Option key={option.value} value={option.value}>
                      {option.label}
                    </Option>
                  ))}
                </Select>
              ) : field === 'state' ? (
                <Select placeholder="Select state">
                  {AUSTRALIAN_STATES.map(state => (
                    <Option key={state.value} value={state.value}>
                      {state.label}
                    </Option>
                  ))}
                </Select>
              ) : field === 'subclass' ? (
                <Select
                  placeholder="Select or enter visa subclass"
                  showSearch
                  allowClear
                  value={cert?.[field] || undefined}
                  onChange={value => certForm.setFieldsValue({ subclass: value })}
                  style={{ width: '100%' }}
                  optionFilterProp="children"
                  dropdownRender={menu => (
                    <>
                      {menu}
                      <div style={{ display: 'flex', flexWrap: 'nowrap', padding: 8 }}>
                        <Input
                          style={{ flex: 'auto' }}
                          placeholder="Enter custom subclass"
                          onPressEnter={e => {
                            const val = e.target.value;
                            if (val) {
                              certForm.setFieldsValue({ subclass: val });
                            }
                          }}
                        />
                      </div>
                    </>
                  )}
                >
                  {certType.visaSettings?.subclassOptions?.map(option => (
                    <Option key={option} value={option}>
                      {option}
                    </Option>
                  ))}
                </Select>
              ) : (
                <Input
                  placeholder={`Enter ${fieldLabel}`}
                  maxLength={field === 'number' ? 50 : 100}
                  pattern={field === 'number' && certType.numberPattern ? certType.numberPattern : undefined}
                />
              )}
            </Form.Item>
          );
        })}

        {/* Document Upload */}
        {certType.documentRequired && (
          <Form.Item
            label={<span>Documents</span>}
            name="documents"
            required={certType.documentRequired}
            rules={[
              {
                validator: () => {
                  if (certType.documentRequired && (!normalizedFileList || normalizedFileList.length === 0)) {
                    return Promise.reject('Please upload at least one document');
                  }
                  return Promise.resolve();
                }
              }
            ]}
          >
            <Upload
              accept=".pdf,.jpg,.jpeg,.png"
              fileList={normalizedFileList}
              onRemove={async (file) => {
                try {
                  // Extract publicId from file object (could be uid, publicId, or url)
                  const publicId = file.publicId || file.uid || (file.url ? extractPublicIdFromUrl(file.url) : null);
                  
                  if (isWWCC && wwccDraft && setWwccDraft) {
                    // For WWCC draft, update wwccDraft state
                    const newUploadFileList = (wwccDraft?.documents || []).filter(d => d.uid !== file.uid);
                    setWwccDraft(prev => ({
                      ...prev,
                      documents: newUploadFileList
                    }));
                    certForm.setFieldsValue({ documents: newUploadFileList });
                    
                    // Remove from localStorage tracking if publicId exists
                    if (publicId && DocumentTrackingService) {
                      DocumentTrackingService.removeTrackedDocument(publicId);
                    }
                    
                    // Note: For WWCC drafts, we don't delete from Cloudinary until saved
                    // The parent component will handle cleanup if draft is discarded
                  } else {
                    // For regular certifications, use the centralized removal function
                    const docIndex = cert?.documents?.findIndex(d => 
                      d.uid === file.uid || d.publicId === publicId || d.url === file.url
                    );
                    if (docIndex >= 0) {
                      // Immediately update form UI for better UX (optimistic update)
                      const currentFormDocs = certForm.getFieldValue('documents') || uploadFileList || [];
                      const updatedDocs = currentFormDocs.filter(d => 
                        d.uid !== file.uid && d.publicId !== publicId && d.url !== file.url
                      );
                      certForm.setFieldsValue({ documents: updatedDocs });
                      
                      // Call the removal function (optimized - handles all cleanup and shows single toast)
                      // Don't show error here - parent component handles it
                      onRemoveDocument(currentCertIndex, docIndex)
                        .then(() => {
                          // Form already updated above, just validate
                          certForm.validateFields(['documents']).catch(() => {});
                        })
                        .catch((error) => {
                          // Only revert if it's not a user cancellation
                          if (error.message !== 'User cancelled') {
                            console.error('Error removing document:', error);
                            // Revert form on error (parent already showed error toast)
                            certForm.setFieldsValue({ documents: currentFormDocs });
                          }
                        });
                    } else {
                      // Fallback: if document not found in cert, still clean up tracking and form
                      if (publicId && DocumentTrackingService) {
                        DocumentTrackingService.removeTrackedDocument(publicId);
                      }
                      
                      // Remove from form even if not found in cert
                      const currentFormDocs = certForm.getFieldValue('documents') || uploadFileList || [];
                      const updatedDocs = currentFormDocs.filter(d => 
                        d.uid !== file.uid && d.publicId !== publicId && d.url !== file.url
                      );
                      certForm.setFieldsValue({ documents: updatedDocs });
                      
                      toast.error('Document not found in certification');
                    }
                  }
                } catch (error) {
                  console.error('Error removing document:', error);
                  toast.error('Failed to remove document');
                }
              }}
              beforeUpload={async (file, fileList) => {
                // Ant Design calls beforeUpload once per selected file with the same
                // fileList. Only the first call should run the batch upload.
                if (file.uid !== fileList[0]?.uid) {
                  return Upload.LIST_IGNORE;
                }

                // Allow replace-when-full: parent drops superseded docs so preview
                // does not keep GETting deleted Cloudinary URLs.
                if (fileList.length > maxFiles) {
                  toast.error(`You can only upload up to ${maxFiles} document(s)`);
                  return Upload.LIST_IGNORE;
                }

                for (const candidate of fileList) {
                  if (!allowedFileTypes.includes(candidate.type)) {
                    toast.error('Only PDF, JPG, PNG files are allowed');
                    return Upload.LIST_IGNORE;
                  }
                  if (candidate.size > maxFileSize) {
                    toast.error('Each file must be less than 5MB');
                    return Upload.LIST_IGNORE;
                  }
                }

                const loadingToast = toast.loading(
                  `Uploading ${fileList.length} document(s) and reading details…`
                );

                try {
                  const uploadResult = await onDocumentUpload(
                    fileList,
                    isWWCC ? 'wwcc' : currentCertIndex,
                    isWWCC
                  );
                  toast.dismiss(loadingToast);

                  if (uploadResult) {
                    // Parent returns { documents, fields } so thumbnail + OCR values
                    // land together. Legacy array return is still supported.
                    const documents = Array.isArray(uploadResult)
                      ? uploadResult
                      : (uploadResult.documents
                        || (isWWCC && wwccDraft
                          ? wwccDraft?.documents || []
                          : cert?.documents || []));
                    const fields = (!Array.isArray(uploadResult) && uploadResult.fields)
                      ? uploadResult.fields
                      : {};

                    const normalizedDocs = (documents || [])
                      .map((doc, index) => normalizeUploadFile(doc, index))
                      .filter(Boolean);

                    certForm.setFieldsValue({
                      ...fields,
                      documents: normalizedDocs,
                    });
                    certForm.validateFields([
                      ...Object.keys(fields || {}),
                      'documents',
                    ]).catch(() => {});
                  }
                  // Parent already toasts failures / validation errors.
                } catch (error) {
                  toast.dismiss(loadingToast);
                  console.error('Upload error:', error);
                  toast.error(error.message || 'Failed to upload document(s)');
                }

                return Upload.LIST_IGNORE;
              }}
              multiple
              listType="picture-card"
              className={[
                'cert-doc-upload',
                '[&_.ant-upload-list-item-container]:!h-24 [&_.ant-upload-list-item-container]:!w-24',
                '[&_.ant-upload-list-item]:!m-0 [&_.ant-upload-list-item]:!h-full [&_.ant-upload-list-item]:!w-full',
                '[&_.ant-upload-list-item]:!rounded-lg [&_.ant-upload-list-item]:!border-0 [&_.ant-upload-list-item]:!bg-transparent [&_.ant-upload-list-item]:!p-0',
                '[&_.ant-upload-list-item::before]:!hidden',
                '[&_.ant-upload-select]:!h-24 [&_.ant-upload-select]:!w-24',
                '[&_.ant-upload-select]:!rounded-lg [&_.ant-upload-select]:!border [&_.ant-upload-select]:!border-dashed',
                '[&_.ant-upload-select]:!border-border-default [&_.ant-upload-select]:!bg-bg-secondary',
                '[&_.ant-upload-select]:hover:!border-border-brand [&_.ant-upload-select]:hover:!bg-bg-brand-subtle',
              ].join(' ')}
              showUploadList={{
                showPreviewIcon: true,
                showRemoveIcon: true,
              }}
              itemRender={(originNode, file, fileList, actions) => {
                const rawName = file.name || file.fileName || '';
                const nameLooksLikeUrl = /^https?:\/\//i.test(rawName)
                  || rawName.includes('res.cloudinary.com')
                  || rawName.includes('/upload/');
                const listIndex = Array.isArray(fileList)
                  ? Math.max(0, fileList.findIndex((item) => item.uid === file.uid))
                  : 0;
                const name = (!rawName || nameLooksLikeUrl)
                  ? `Document ${listIndex + 1}`
                  : rawName;
                const pdf = isPdfDocument(file);
                const src = buildDocumentThumbUrl(file)
                  || file.thumbUrl
                  || (isImageDocument(file) ? file.url : null)
                  || (!pdf && file.url ? file.url : null);

                return (
                  <div className="group relative h-24 w-24 overflow-hidden rounded-lg border border-border-default bg-bg-secondary">
                    {src ? (
                      <img
                        src={src}
                        alt={name}
                        className="h-full w-full object-cover"
                        onError={(event) => {
                          // Fall back to file icon if Cloudinary PDF preview fails
                          event.currentTarget.style.display = 'none';
                          const fallback = event.currentTarget.nextElementSibling;
                          if (fallback) fallback.classList.remove('hidden');
                        }}
                      />
                    ) : null}
                    <div
                      className={`flex h-full w-full flex-col items-center justify-center gap-1 px-2 text-center ${src ? 'hidden' : ''}`}
                    >
                      {pdf ? (
                        <FilePdfOutlined className="text-[22px] text-fg-error" />
                      ) : (
                        <FileOutlined className="text-[22px] text-fg-secondary" />
                      )}
                      <span className="line-clamp-2 w-full text-body-sm leading-tight text-fg-secondary">
                        {name}
                      </span>
                    </div>
                    {isOcrExtracting ? (
                      <div className="absolute inset-0 flex items-center justify-center bg-bg-overlay opacity-80">
                        <span
                          className="size-5 animate-spin rounded-full border-2 border-border-default border-t-border-brand"
                          aria-label="Reading document"
                        />
                      </div>
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center gap-1.5 bg-bg-overlay opacity-0 transition-opacity group-hover:opacity-100">
                        <Tooltip title="Review document">
                          <button
                            type="button"
                            aria-label="Review document"
                            onClick={actions.preview}
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-bg-primary text-fg-primary shadow-sm"
                          >
                            <EyeOutlined className="text-[14px]" />
                          </button>
                        </Tooltip>
                        <Tooltip title="Remove">
                          <button
                            type="button"
                            aria-label="Remove document"
                            onClick={actions.remove}
                            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border-0 bg-bg-error-solid text-fg-on-error shadow-sm"
                          >
                            <DeleteOutlined className="text-[14px]" />
                          </button>
                        </Tooltip>
                      </div>
                    )}
                  </div>
                );
              }}
              onPreview={(file) => {
                const doc = normalizedFileList.find(
                  (d) => d.uid === file.uid || d.publicId === file.publicId || d.url === file.url
                );
                if (doc) onDocumentPreview(doc);
              }}
              disabled={uploadDisabled}
            >
              {normalizedFileList.length >= maxFiles ? null : (
                <div className="flex flex-col items-center justify-center text-fg-secondary">
                  <PlusOutlined className="text-[18px]" />
                  <div className="mt-1.5 text-body-sm">Upload</div>
                </div>
              )}
            </Upload>
            <p className="mt-2 text-body-sm text-fg-tertiary">
              Accepted formats: PDF, JPG, PNG (Max 5MB each, 1-2 documents required)
            </p>
            <p className="mt-1 text-body-sm text-fg-secondary">
              When you upload, your document thumbnail appears here and we fill matching certificate fields from the file at the same time. Review every suggestion before saving.
            </p>
          </Form.Item>
        )}
      </Form>
    </Drawer>
  );
};

export default CertificationFormDrawer;

