export const formatCertDate = (dateString) => {
  if (!dateString) return null;
  try {
    return new Date(dateString).toLocaleDateString('en-AU', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return null;
  }
};

export const formatFieldLabel = (field) => (
  String(field || '')
    .charAt(0)
    .toUpperCase() + String(field || '').slice(1).replace(/([A-Z])/g, ' $1')
);

export const isExpiredCert = (item, today = new Date()) => {
  const status = String(item?.verificationStatus || '').toLowerCase();
  if (status === 'expired') return true;
  if (!item?.expiryDate) return false;
  try {
    return new Date(item.expiryDate) < today;
  } catch {
    return false;
  }
};

export const isExpiringSoonDate = (expiryDate, today = new Date()) => {
  if (!expiryDate) return false;
  try {
    const expiry = new Date(expiryDate);
    const diffDays = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
    return diffDays <= 90 && diffDays > 0;
  } catch {
    return false;
  }
};

export const getComputedStatus = (cert, today = new Date()) => {
  if (!cert) return 'pending';
  const expiryAxis = String(cert?.expiryStatus || '').toUpperCase();
  if (expiryAxis === 'EXPIRED' || isExpiredCert(cert, today)) return 'expired';
  if (expiryAxis === 'EXPIRING_URGENT') return 'expiring urgent';
  if (expiryAxis === 'EXPIRING_SOON') return 'expiring soon';
  const status = String(cert?.verificationStatus || '').toLowerCase();
  if (status === 'expiring soon') return 'expiring soon';
  if (status === 'expired') return 'expired';
  return status || 'pending';
};

export const daysRemainingLabel = (cert) => {
  if (cert?.daysRemaining == null && !cert?.expiryDate) return null;
  let days = cert?.daysRemaining;
  if (days == null && cert?.expiryDate) {
    try {
      days = Math.ceil((new Date(cert.expiryDate) - new Date()) / (1000 * 60 * 60 * 24));
    } catch {
      return null;
    }
  }
  if (days == null) return null;
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Expires today';
  return `${days}d left`;
};

export const certStatusVariant = (status) => {
  const key = String(status || '').toLowerCase();
  if (key === 'verified') return 'success';
  if (key === 'pending') return 'warning';
  if (key === 'expired' || key === 'rejected') return 'error';
  if (key === 'expiring soon' || key === 'expiring urgent') return 'warning';
  return 'gray';
};

export const certStatusLabel = (status) => {
  const key = String(status || '').toLowerCase();
  if (key === 'expiring soon') return 'Expiring soon';
  if (key === 'expiring urgent') return 'Urgent';
  if (!key) return 'Pending';
  return key.charAt(0).toUpperCase() + key.slice(1);
};

export const shouldShowEdit = (cert, today = new Date()) => {
  if (!cert) return false;
  const status = getComputedStatus(cert, today);
  if (['rejected', 'expired', 'pending', 'expiring soon'].includes(status)) return true;
  if (status === 'verified' && isExpiringSoonDate(cert.expiryDate, today)) return true;
  return false;
};

export const computeMissingFields = (cert) => {
  if (!cert) return [];
  const missing = [];
  const type = cert.certificationType || {};
  const requiredFields = Array.isArray(type.requiredFields) ? type.requiredFields : [];
  for (const field of requiredFields) {
    if (field === 'degree' || field === 'insuranceType') continue;
    if (!cert[field]) missing.push(field);
  }
  if (type.isEducation) {
    if (!Array.isArray(cert.degree) || cert.degree.length === 0) missing.push('degree');
  }
  if (requiredFields.includes('insuranceType') && !cert.insuranceType) {
    missing.push('insuranceType');
  }
  if (type.documentRequired && (!Array.isArray(cert.documents) || cert.documents.length === 0)) {
    missing.push('documents');
  }
  return missing;
};

export const AU_STATES = [
  { value: 'NSW', label: 'New South Wales' },
  { value: 'VIC', label: 'Victoria' },
  { value: 'QLD', label: 'Queensland' },
  { value: 'WA', label: 'Western Australia' },
  { value: 'SA', label: 'South Australia' },
  { value: 'TAS', label: 'Tasmania' },
  { value: 'ACT', label: 'Australian Capital Territory' },
  { value: 'NT', label: 'Northern Territory' },
];

export const compressImageFile = (file, { maxWidth = 1800, quality = 0.82 } = {}) => (
  new Promise((resolve) => {
    try {
      if (!file?.type?.startsWith('image/')) {
        resolve(file);
        return;
      }
      const img = new Image();
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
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
  })
);

export const uploadCertDocument = async (file, folder = 'SAAS(Support Worker)') => {
  const processed = file.type?.startsWith('image/')
    ? await compressImageFile(file)
    : file;
  const formData = new FormData();
  formData.append('file', processed);
  formData.append('upload_preset', 'Certificate(Saas)');
  formData.append('folder', folder);
  const response = await fetch('https://api.cloudinary.com/v1_1/dgsphdhns/image/upload', {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) throw new Error('Upload failed');
  const data = await response.json();
  if (!data?.secure_url || !data?.public_id) throw new Error('Upload failed — no URL returned');
  return {
    uid: data.public_id,
    url: data.secure_url,
    publicId: data.public_id,
    fileName: processed.name || file.name,
    fileType: processed.type || file.type,
    uploadedAt: new Date().toISOString(),
    status: 'done',
    isNew: true,
  };
};
