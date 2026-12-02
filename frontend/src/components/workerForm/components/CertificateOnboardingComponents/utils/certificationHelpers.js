/**
 * Helper functions for certification components
 */

/** Field keys that describe the document — invalid without an uploaded file. */
export const CERT_METADATA_FIELD_KEYS = [
  'number',
  'issuer',
  'issuedDate',
  'expiryDate',
  'dateOfCompletion',
  'degree',
  'insuranceType',
  'state',
  'country',
  'licenseNo',
  'policeRefNo',
  'workerScreeningId',
  'subclass',
  'fullName',
  'full_name',
];

/**
 * When documents are required but none are uploaded, clear stale Number / dates / OCR
 * values so the drawer does not show details without a file.
 *
 * @param {object} cert
 * @param {object} [certType]
 * @returns {object}
 */
export const stripMetadataIfNoDocuments = (cert, certType) => {
  if (!cert || typeof cert !== 'object') return cert;
  if (!certType?.documentRequired) return cert;
  if (Array.isArray(cert.documents) && cert.documents.length > 0) return cert;

  const next = { ...cert };
  const keys = new Set([
    ...(Array.isArray(certType.requiredFields) ? certType.requiredFields : []),
    ...CERT_METADATA_FIELD_KEYS,
  ]);

  keys.forEach((key) => {
    if (!key || key === 'documents') return;
    next[key] = undefined;
  });

  return next;
};

/**
 * Normalize certification type (handles both object and string formats)
 * @param {Object} certType - Certification type object
 * @returns {Object} Normalized certification type
 */
export const normalizeCertificationType = (certType) => {
  return {
    _id: certType._id,
    name: certType.name || certType.certTypeName || 'Unknown',
    requiredFields: certType.requiredFields || [],
    hasExpiryDate: certType.hasExpiryDate,
    documentRequired: certType.documentRequired,
    category: certType.category,
    description: certType.description,
    instructions: certType.instructions,
    isEducation: certType.isEducation,
    educationSetting: certType.isEducation ? {
      degreeOptions: certType.educationSetting?.degreeOptions || []
    } : undefined,
    isVisa: certType.isVisa,
    visaSettings: certType.isVisa ? {
      subclassOptions: certType.visaSettings?.subclassOptions || [],
      requiresWorkRights: certType.visaSettings?.requiresWorkRights !== false,
      requiresConditions: certType.visaSettings?.requiresConditions !== false,
      allowedCountries: certType.visaSettings?.allowedCountries || []
    } : undefined,
    isCitizenshipProof: certType.isCitizenshipProof,
    acceptableFor: certType.acceptableFor
  };
};

/**
 * Get field tooltip text
 * @param {string} field - Field name
 * @returns {string|null} Tooltip text or null
 */
export const getFieldTooltip = (field) => {
  const tooltips = {
    number: 'The unique identifier on your certificate or document',
    policeRefNo: 'The unique identifier on your certificate or document',
    dateOfCompletion: 'The date when this certification was completed',
    workerScreeningId: "The unique identifier for your worker screening id",
    insuranceType: "Any Insurance Type you have",
    issuedDate: 'The date when this certification was issued',
    expiryDate: 'The date when this certification will expire',
    country: 'The country that issued this certification',
    state: 'The state or territory that issued this certification',
    subclass: 'The visa subclass number',
    visaConditions: 'Any specific conditions attached to this visa'
  };
  return tooltips[field] || null;
};

/**
 * Check if a certification is the Working With Children Check
 * @param {Object} cert - Certification object
 * @returns {boolean}
 */
export const isWorkingWithChildrenCheck = (cert) => {
  const name = cert?.name || cert?.certTypeName;
  return name && name.trim().toLowerCase() === 'working with children check';
};

/**
 * Check if a certification type is the Working With Children Check
 * @param {Object} certType - Certification type object
 * @returns {boolean}
 */
export const isWorkingWithChildrenCheckType = (certType) => {
  return certType && certType.name && certType.name.trim().toLowerCase() === 'working with children check';
};

/**
 * Check if degree field is missing
 * @param {string|Array} degree - Degree value
 * @returns {boolean}
 */
export const isDegreeMissing = (degree) => {
  if (Array.isArray(degree)) return degree.length === 0;
  return !degree || degree === '';
};

/**
 * Format field label for display
 * @param {string} field - Field name
 * @returns {string}
 */
export const formatFieldLabel = (field) => {
  return field.charAt(0).toUpperCase() + field.slice(1).replace(/([A-Z])/g, ' $1');
};

/**
 * Check if certification is fully complete
 * @param {Object} certType - Certification type
 * @param {Array} selectedCerts - Selected certifications
 * @returns {boolean}
 */
export const isCertFullyComplete = (certType, selectedCerts) => {
  const cert = selectedCerts.find(
    (c) => String(c.certificationType || '') === String(certType._id || ''),
  );
  if (!cert) return false;

  // Check all required fields
  const allFieldsFilled = certType.requiredFields.every((f) => {
    if (f === 'degree') {
      return !isDegreeMissing(cert[f]);
    }
    if (f === 'insuranceType') {
      if (Array.isArray(cert[f])) return cert[f].length > 0;
      return !!cert[f] && cert[f] !== 'Other';
    }
    return !!cert[f];
  });

  // Check document requirement
  const docsFilled = !certType.documentRequired || (cert.documents && cert.documents.length > 0);

  return allFieldsFilled && docsFilled;
};

const VISA_RESIDENCY_STATUSES = [
  'StudentVisa',
  'TemporaryGraduateVisa',
  'TSS',
  'BridgingVisa',
  'OtherTemporaryVisa',
];

/**
 * Certs that apply for every residency (education, AllResidents packs).
 * These should survive a residency-status change with their documents intact.
 */
export const isSharedAcrossResidency = (certType) => {
  if (!certType) return false;
  if (certType.isEducation) return true;
  if (certType.acceptableFor === 'AllResidents') return true;
  if (isWorkingWithChildrenCheckType(certType)) return true;
  return false;
};

/**
 * Identity / citizenship / visa docs that depend on the selected residency.
 */
export const isResidencySpecificCert = (certType) => {
  if (!certType) return false;
  if (isSharedAcrossResidency(certType)) return false;
  if (certType.isCitizenshipProof) return true;
  if (certType.isVisa) return true;
  if (certType.category === 'Identity' && certType.acceptableFor !== 'AllResidents') return true;
  return ['Citizens', 'NZCitizens', 'PermanentResidents', 'Foreigners'].includes(
    certType.acceptableFor,
  );
};

/**
 * Build the required certification type list for a residency status.
 * Kept in one place so step 0 (residency) and step 1/2 (certs) stay aligned.
 */
export const computeRequiredCertificationTypes = (residencyStatus, certificationTypes = []) => {
  if (!residencyStatus || !certificationTypes.length) return [];

  const required = [];
  const requiredCertIds = new Set();

  const addCert = (cert) => {
    if (!cert || requiredCertIds.has(cert._id)) return;
    required.push(cert);
    requiredCertIds.add(cert._id);
  };

  const addSpecificVisaType = (visaName) => {
    const visaCert = certificationTypes.find((cert) => cert.name === visaName && cert.isVisa);
    addCert(visaCert);
  };

  certificationTypes.forEach((cert) => {
    if (cert.isEducation) addCert(cert);
  });

  switch (residencyStatus) {
    case 'Citizen':
      certificationTypes.forEach((cert) => {
        if (cert.isCitizenshipProof && cert.acceptableFor === 'Citizens') addCert(cert);
      });
      break;
    case 'NZCitizen':
      certificationTypes.forEach((cert) => {
        if (cert.isCitizenshipProof && cert.acceptableFor === 'NZCitizens') addCert(cert);
      });
      addSpecificVisaType('Special Category Visa (Subclass 444)');
      break;
    case 'PermanentResident':
      certificationTypes.forEach((cert) => {
        if (cert.acceptableFor === 'PermanentResidents') addCert(cert);
      });
      break;
    case 'StudentVisa':
      addSpecificVisaType('Student Visa (Subclass 500)');
      break;
    case 'TemporaryGraduateVisa':
      addSpecificVisaType('Temporary Graduate Visa (Subclass 485)');
      break;
    case 'TSS':
      addSpecificVisaType('Temporary Skill Shortage Visa (Subclass 482)');
      break;
    case 'BridgingVisa':
      addSpecificVisaType('Bridging Visa');
      break;
    case 'OtherTemporaryVisa':
      certificationTypes.forEach((cert) => {
        if (
          cert.isVisa
          && ![
            'Student Visa (Subclass 500)',
            'Temporary Graduate Visa (Subclass 485)',
            'Temporary Skill Shortage Visa (Subclass 482)',
            'Bridging Visa',
          ].includes(cert.name)
        ) {
          addCert(cert);
        }
      });
      break;
    default:
      break;
  }

  certificationTypes.forEach((cert) => {
    if (cert.category !== 'Identity') return;
    const isAcceptable =
      cert.acceptableFor === 'AllResidents'
      || (residencyStatus === 'Citizen' && cert.acceptableFor === 'Citizens')
      || (residencyStatus === 'NZCitizen' && cert.acceptableFor === 'NZCitizens')
      || (residencyStatus === 'PermanentResident' && cert.acceptableFor === 'PermanentResidents')
      || (VISA_RESIDENCY_STATUSES.includes(residencyStatus) && cert.acceptableFor === 'Foreigners');
    if (isAcceptable) addCert(cert);
  });

  certificationTypes.forEach((cert) => {
    if (
      (cert.category === 'Professional'
        || cert.category === 'Training'
        || cert.category === 'Background Check'
        || cert.category === 'Insurance')
      && cert.acceptableFor === 'AllResidents'
    ) {
      addCert(cert);
    }
  });

  return required;
};

/**
 * Keep shared / still-required certs when residency changes; drop only
 * residency-specific docs that no longer apply.
 */
export const filterCertsForResidencyChange = ({
  selectedCerts = [],
  certificationTypes = [],
  nextRequiredCerts = [],
}) => {
  const nextRequiredIds = new Set(nextRequiredCerts.map((cert) => cert._id));

  return selectedCerts.filter((cert) => {
    const typeId = cert?.certificationType?._id || cert?.certificationType;
    const type = certificationTypes.find((item) => item._id === typeId);
    if (!type) return false;

    // Still required for the new residency → keep (with documents)
    if (nextRequiredIds.has(type._id)) return true;

    // Shared across all residencies → keep even if optional (e.g. WWCC)
    if (isSharedAcrossResidency(type)) return true;

    // Old citizenship / visa / identity proof for another residency → drop
    if (isResidencySpecificCert(type)) return false;

    // Unknown non-specific extras → keep
    return true;
  });
};

/**
 * Get missing fields for a certification
 * @param {Object} certType - Certification type
 * @param {Object} userCert - User's certification data
 * @param {boolean} documentRequired - Whether document is required
 * @returns {Array} Array of missing field names
 */
export const getMissingFields = (certType, userCert, documentRequired) => {
  const missingFields = [];
  
  if (!userCert) {
    return certType.requiredFields.concat(documentRequired ? ['documents'] : []);
  }
  
  certType.requiredFields.forEach(field => {
    if (field === 'degree') {
      if (isDegreeMissing(userCert.degree)) {
        missingFields.push(field);
      }
    } else if (!userCert[field]) {
      missingFields.push(field);
    }
  });
  
  if (documentRequired && (!userCert.documents || userCert.documents.length === 0)) {
    missingFields.push('documents');
  }
  
  return missingFields;
};

/**
 * Get user certification data considering form state
 * @param {Object} params - Parameters object
 * @param {boolean} params.certDetailsVisible - Whether cert details drawer is visible
 * @param {boolean} params.isEditing - Whether editing mode
 * @param {number} params.currentCertIndex - Current certification index
 * @param {Array} params.selectedCerts - Selected certifications
 * @param {string} params.pendingCertTypeId - Pending certification type ID
 * @param {Object} params.certForm - Form instance
 * @param {Array} params.certifications - Certifications from store
 * @param {string} params.certId - Certification ID to find
 * @returns {Object|null} User certification data
 */
export const getUserCertData = ({
  certDetailsVisible,
  isEditing,
  currentCertIndex,
  selectedCerts,
  pendingCertTypeId,
  certForm,
  certifications,
  certId
}) => {
  if (
    certDetailsVisible &&
    ((isEditing && selectedCerts[currentCertIndex]?.certificationType === certId) ||
      (!isEditing && pendingCertTypeId === certId))
  ) {
    // Get live form values
    return certForm.getFieldsValue();
  } else {
    // Use saved state
    return certifications.find(sel => sel.certificationType === certId);
  }
};

