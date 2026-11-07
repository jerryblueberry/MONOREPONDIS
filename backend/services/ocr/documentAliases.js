/**
 * Host CertificationType.name → OCR document_type slug.
 * Keep in sync with the OCR service registry (document_aliases.yaml).
 */
const HOST_NAME_TO_SLUG = {
  'CPR/First Aid Certificate': 'first_aid_certificate',
  'First Aid Certificate': 'first_aid_certificate',
  'Provide First Aid': 'first_aid_certificate',
  'CPR Certificate': 'first_aid_certificate',
  'Working With Children Check': 'wwcc',
  WWCC: 'wwcc',
  'Blue Card': 'wwcc',
  'NDIS Worker Screening': 'ndis_worker_screening',
  'NDIS Worker Screening Check': 'ndis_worker_screening',
  'Worker Screening': 'ndis_worker_screening',
  'NDIS Orientation': 'ndis_orientation_certificate',
  'NDIS Worker Orientation': 'ndis_orientation_certificate',
  'Digital National Police Certification': 'police_check',
  'National Police Check': 'police_check',
  'Police Check': 'police_check',
  'AFP Police Check': 'police_check',
  'Driving License': 'drivers_licence',
  'Driving Licence': 'drivers_licence',
  'Driver Licence': 'drivers_licence',
  'Drivers Licence': 'drivers_licence',
  'Driver License': 'drivers_licence',
  'Education Certificate': 'qualification_certificate',
  'Qualification Certificate': 'qualification_certificate',
  'Degree Certificate': 'qualification_certificate',
  'Vehicle Insurance': 'insurance_policy',
  'Motor Insurance': 'insurance_policy',
  'Car Insurance': 'insurance_policy',
  'Public Liability': 'liability_insurance',
  'Professional Indemnity': 'liability_insurance',
  'Certificate of Currency': 'liability_insurance',
  'Vehicle Registration': 'vehicle_registration',
  'Registration Certificate': 'vehicle_registration',
  'Australian Citizenship/Passport/Birth Certificate': 'passport',
  Passport: 'passport',
  'Australian Passport': 'passport',
  'Student Visa (Subclass 500)': 'visa_grant',
  'Temporary Graduate Visa (485)': 'visa_grant',
  'Temporary Skill Shortage (482)': 'visa_grant',
  'Bridging Visa': 'visa_grant',
  'Special Category Visa': 'visa_grant',
  'Visa Grant': 'visa_grant',
  VEVO: 'vevo',
  'Visa Entitlement Verification Online': 'vevo',
  CV: 'cv',
  Resume: 'cv',
  'Curriculum Vitae': 'cv',
  'Other certificate': 'training_certificate',
  'Other Certificate': 'training_certificate',
  'Training Certificate': 'training_certificate',
  'Manual Handling': 'training_certificate',
  'Medication Administration': 'training_certificate',
  'Infection Control': 'training_certificate',
  'Mental Health First Aid': 'training_certificate',
  Vaccination: 'vaccination',
  'Immunisation History': 'vaccination',
  'COVID-19 Certificate': 'vaccination',
};

/**
 * @param {string|null|undefined} certificationTypeName
 * @returns {string|null}
 */
function resolveExpectedDocumentType(certificationTypeName) {
  if (!certificationTypeName || typeof certificationTypeName !== 'string') return null;
  const exact = HOST_NAME_TO_SLUG[certificationTypeName.trim()];
  if (exact) return exact;

  const lowered = certificationTypeName.trim().toLowerCase();
  for (const [name, slug] of Object.entries(HOST_NAME_TO_SLUG)) {
    if (name.toLowerCase() === lowered) return slug;
  }
  return null;
}

module.exports = {
  HOST_NAME_TO_SLUG,
  resolveExpectedDocumentType,
};
