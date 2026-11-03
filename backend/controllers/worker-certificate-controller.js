const asyncHandler = require('express-async-handler');
const CertificationType = require('../models/certification-type-model');
const WorkerProfile = require('../models/worker-profile-model')
const mongoose = require('mongoose');

const REQUIRED_FIELDS_ENUM = [
  'number', 'issuedDate', 'expiryDate', 'issuer', 'state', 'subclass', 'visaConditions', 'workRights', 'country', 'degree',
  'licenseNo', 'workerScreeningId', 'dateOfCompletion', 'policeRefNo',"insuranceType"
];

function cleanRequiredFields(fields, { isEducation, isVisa, isCitizenshipProof, hasExpiryDate }) {
  let cleaned = (fields || []).filter(f => REQUIRED_FIELDS_ENUM.includes(f));
  if (isEducation) cleaned = Array.from(new Set([...cleaned, 'degree']));
  else cleaned = cleaned.filter(f => f !== 'degree');
  if (isVisa) cleaned = Array.from(new Set([...cleaned, 'subclass']));
  else cleaned = cleaned.filter(f => !['subclass', 'workRights', 'visaConditions'].includes(f));
  if (isCitizenshipProof) {
    cleaned = Array.from(new Set([...cleaned, 'number', 'issuedDate']));
    if (hasExpiryDate) cleaned = Array.from(new Set([...cleaned, 'expiryDate']));
  }
  return cleaned;
}

//  For Seeding the certificate type
// @later only Admin can perform this task



// Create certification type (admin)
exports.createCertificationType = asyncHandler(async (req, res) => {
  const {
    name,
    requiredFields = [],
    numberPattern,
    hasExpiryDate = true,
    defaultExpiryPeriod,
    documentRequired = true,
    category,
    isVisa = false,
    isEducation = false,
    educationSetting = {},
    visaSettings = {},
    isCitizenshipProof = false,
    acceptableFor = 'AllResidents',
    description,
    instructions,
  } = req.body;

  // Validate category
  if (!category || !['Identity', 'Professional', 'Background Check', 'Training', 'Insurance', 'Visa', 'Citizenship','Education', 'Other'].includes(category)) {
    return res.status(400).json({ 
      success: false, 
      message: 'Valid category is required' 
    });
  }

  // Insurance-specific validation
  let insuranceRequiredFields = requiredFields;
  if (category === 'Insurance') {
    if (!insuranceRequiredFields.includes('insuranceType')) {
      insuranceRequiredFields = [...insuranceRequiredFields, 'insuranceType'];
    }
  }

  // Clean up requiredFields for category
  let cleanedRequiredFields = cleanRequiredFields(insuranceRequiredFields, { isEducation, isVisa, isCitizenshipProof, hasExpiryDate });

  // Handle Education
  let educationSettingObj = undefined;
  if (category === 'Education' && isEducation) {
    // Make degreeOptions optional - users can add custom degrees
    educationSettingObj = { 
      degreeOptions: educationSetting?.degreeOptions || [] 
    };
  }

  // Handle Visa
  let visaSettingsObj = undefined;
  if (category === 'Visa' && isVisa) {
    visaSettingsObj = {
      subclassOptions: visaSettings.subclassOptions || [],
      requiresWorkRights: visaSettings.requiresWorkRights !== false,
      requiresConditions: visaSettings.requiresConditions !== false,
      allowedCountries: visaSettings.allowedCountries || []
    };
  }

  try {
    const certType = await CertificationType.create({
      name,
      requiredFields: cleanedRequiredFields,
      numberPattern,
      hasExpiryDate,
      defaultExpiryPeriod,
      documentRequired,
      category,
      isEducation: category === 'Education' && isEducation,
      educationSetting: educationSettingObj,
      isVisa: category === 'Visa' && isVisa,
      visaSettings: visaSettingsObj,
      isCitizenshipProof,
      acceptableFor,
      description,
      instructions
    });

    return res.status(201).json({ success: true, data: certType });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ 
        success: false, 
        message: 'Certification type with this name already exists' 
      });
    }
    return res.status(500).json({ 
      success: false, 
      message: error.message 
    });
  }
});

// Get all certification types with filters
exports.getCertificationType = asyncHandler(async (req, res) => {
  const filter = {};

  // filter by category if provided
  if (req.query.category) {
    filter.category = req.query.category;
  }

  // only add isVisa if the client explicitly included it
  if (req.query.isVisa !== undefined) {
    filter.isVisa = req.query.isVisa === 'true';
  }

  // same for isCitizenshipProof
  if (req.query.isCitizenshipProof !== undefined) {
    filter.isCitizenshipProof = req.query.isCitizenshipProof === 'true';
  }

  // Add filter for education certifications
  if (req.query.isEducation !== undefined) {
    filter.isEducation = req.query.isEducation === 'true';
  }

  try {
    const types = await CertificationType.find(filter).sort({ name: 1 });
    // console.log('Found certification types:', types); // Add logging
    return res.json({ success: true, data: types });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message
    });
  }
});


//  get the certificate types
// exports.getCertificationType = asyncHandler(async (req, res) => {
//   try {
//     const certificationTypes = await CertificationType.find().sort({category:1,name:1});
//     return res.status(200).json({ success: true, data: certificationTypes });
//   } catch (error) {
//     res.status(500).json({ success: false, message: error.message });
//   }
// });

//  Get the certificate type by its id
exports.getCertificationTypeById = asyncHandler(async(req,res) => {


  try {
    const certificationTypeId = req.params.id;
    if(!certificationTypeId){
      return res.status(400).json({
        success:false,
        message:"Certification Id not found"
      })
    }
    const certType = await CertificationType.findById(certificationTypeId);
    if(!certType){
      return res.status(404).json({
        success: false,
        message: 'Certification type not found'
      });
    }
    res.status(200).json({success:true,data:certType});
  } catch (error) {
    res.status(500).json({success:true,message:error.message})
  }
})

// Update CertificationType 

exports.updateCertificationType = asyncHandler(async (req, res) => {
  const allowedFields = [
    'name',
    'requiredFields',
    'numberPattern',
    'hasExpiryDate',
    'defaultExpiryPeriod',
    'documentRequired',
    'category',
    'description',
    'instructions',
    'isEducation',
    'educationSetting',
    'isVisa',
    'visaSettings',
    'isCitizenshipProof',
    'acceptableFor',
  ];
  
  // Create update object with only allowed fields that exist in req.body
  const updateFields = {};
  
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      updateFields[field] = req.body[field];
    }
  });

  // Insurance-specific validation
  let insuranceRequiredFields = updateFields.requiredFields || [];
  if (updateFields.category === 'Insurance') {
    if (!insuranceRequiredFields.includes('insuranceType')) {
      insuranceRequiredFields = [...insuranceRequiredFields, 'insuranceType'];
    }
  }

  // Clean up requiredFields for category
  let cleanedRequiredFields = cleanRequiredFields(insuranceRequiredFields, {
    isEducation: updateFields.isEducation,
    isVisa: updateFields.isVisa,
    isCitizenshipProof: updateFields.isCitizenshipProof,
    hasExpiryDate: updateFields.hasExpiryDate
  });

  // Handle Education
  if (updateFields.category === 'Education' && updateFields.isEducation) {
    let educationSetting = req.body.educationSetting || {};
    // Make degreeOptions optional - users can add custom degrees
    updateFields.educationSetting = { 
      degreeOptions: educationSetting.degreeOptions || [] 
    };
  } else {
    updateFields.educationSetting = undefined;
  }

  // Handle Visa
  if (updateFields.category === 'Visa' && updateFields.isVisa) {
    updateFields.visaSettings = {
      subclassOptions: req.body.visaSettings?.subclassOptions || [],
      requiresWorkRights: req.body.visaSettings?.requiresWorkRights !== false,
      requiresConditions: req.body.visaSettings?.requiresConditions !== false,
      allowedCountries: req.body.visaSettings?.allowedCountries || []
    };
  } else {
    updateFields.visaSettings = undefined;
  }

  updateFields.requiredFields = cleanedRequiredFields;

  if (Object.keys(updateFields).length === 0) {
    return res.status(400).json({
      success: false,
      message: 'No valid fields provided for update'
    });
  }

  const certType = await CertificationType.findByIdAndUpdate(
    req.params.id,
    updateFields,
    { new: true, runValidators: true }
  );

  if (!certType) {
    return res.status(404).json({
      success: false,
      message: 'Certification type not found'
    });
  }

  return res.json({
    success: true,
    data: certType
  });
});


// Delete certificationType 
exports.deleteCertificationType = asyncHandler(async (req, res) => {
  try {
    const { id } = req.params;

    const certType = await CertificationType.findById(id);
    if (!certType) {
      return res.status(404).json({
        success: false,
        message: 'Certification type not found'
      });
    }

    // Check if this certification type is being used by any worker profiles
    const usedInProfiles = await WorkerProfile.countDocuments({
      'certifications.certificationType': new mongoose.Types.ObjectId(id)
    });

    if (usedInProfiles > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete: This certification type is used by ${usedInProfiles} worker profiles`
      });
    }

    await certType.deleteOne(); // updated line

    res.json({
      success: true,
      message: 'Certification type deleted successfully'
    });

  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
