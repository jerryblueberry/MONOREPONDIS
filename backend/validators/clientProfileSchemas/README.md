# Client Profile Validation Schemas

## 📁 Structure

Modular, production-ready validation schema structure for client profiles. Organized by domain for better maintainability and granular updates.

```
clientProfileSchemas/
├── constants.js              # All enums and constants
├── sharedSchemas.js          # Reusable schemas (address, phone, etc.)
├── basicInformationSchema.js # Step 1: Basic Information
├── preferencesSchema.js      # Step 2: Preferences
├── documentsSchema.js        # Document management
├── enterpriseFieldsSchema.js # Enterprise fields (care plan, AI, etc.)
├── adminFieldsSchema.js      # Admin-only fields (flags, notes)
└── index.js                  # Main export with helpers
```

## 🎯 Benefits

1. **Granular Updates**: Update only specific fields (e.g., just preferences, just documents)
2. **Better API Design**: Enables RESTful endpoints like:
   - `PATCH /client/profile/preferences`
   - `PATCH /client/profile/documents`
   - `PATCH /client/profile/care-plan`
3. **Less Data Transfer**: Only send fields being updated
4. **Better Organization**: Schemas grouped by domain/feature
5. **Reusability**: Shared schemas used across multiple domains
6. **Type Safety**: Full Zod validation with helpful error messages

## 📖 Usage

### Backward Compatibility

Existing code continues to work:

```javascript
const { parseByStep } = require('../validators/clientProfileSchemas');
const validated = parseByStep(1, data);
```

### New Modular Approach

```javascript
const schemas = require('../validators/clientProfileSchemas');

// Onboarding Step 1
const step1Data = schemas.basicInformation.basicInformationSchema.parse(data);

// Onboarding Step 2
const step2Data = schemas.preferences.preferencesSchema.parse(data);

// Update only preferences
const prefsUpdate = schemas.preferences.preferencesUpdateSchema.parse(data);

// Update only worker preferences
const workerPrefs = schemas.preferences.workerPreferencesUpdateSchema.parse(data);

// Add documents
const docs = schemas.documents.documentUploadSchema.parse(data);

// Update care plan
const carePlan = schemas.enterpriseFields.carePlanSummaryUpdateSchema.parse(data);
```

### Automatic Schema Selection

```javascript
const schemas = require('../validators/clientProfileSchemas');

// Automatically selects appropriate schema based on fields
const validated = schemas.validatePartialUpdate({
  preferences: { supportCategories: ['core_supports'] }
});
```

## 🔧 Schema Categories

### 1. Basic Information (`basicInformationSchema.js`)
- Account type, organization details
- Address, emergency contact
- **Schemas**: `basicInformationSchema`, `basicInformationUpdateSchema`

### 2. Preferences (`preferencesSchema.js`)
- Support categories, service regions
- Worker preferences, availability
- Cultural preferences, service delivery
- **Schemas**: 
  - `preferencesSchema` (full)
  - `preferencesUpdateSchema` (partial)
  - `workerPreferencesUpdateSchema`
  - `availabilityUpdateSchema`
  - `culturalPreferencesUpdateSchema`
  - `serviceDeliveryUpdateSchema`

### 3. Documents (`documentsSchema.js`)
- Document upload/update
- Verification (admin)
- Cloudinary integration
- **Schemas**: 
  - `documentUploadSchema`
  - `documentUpdateSchema`
  - `documentVerificationSchema`

### 4. Enterprise Fields (`enterpriseFieldsSchema.js`)
- Contact preferences
- Billing preferences
- Consents
- Locale settings
- Notification preferences (email / SMS / in-app / quiet hours)
- Care plan summary
- AI metadata
- **Schemas**: Individual update schemas for each field (`notificationPreferencesUpdateSchema`, etc.)
- **Settings routes**: `GET|PATCH /client/settings/{general,consents,locale,notifications}` — bodies may be nested (`{ localeSettings }`) or flat field patches

### 5. Admin Fields (`adminFieldsSchema.js`)
- System flags
- Admin notes
- Organization members
- Change history (read-only)
- **Schemas**: Admin-specific schemas

## 🚀 API Endpoint Examples

With this structure, you can create granular endpoints:

```javascript
// Update only preferences
router.patch('/client/profile/preferences', 
  validateClientProfile(schemas.preferences.preferencesUpdateSchema),
  updatePreferences
);

// Update only worker preferences
router.patch('/client/profile/preferences/worker', 
  validateClientProfile(schemas.preferences.workerPreferencesUpdateSchema),
  updateWorkerPreferences
);

// Add documents
router.post('/client/profile/documents',
  validateClientProfile(schemas.documents.documentUploadSchema),
  uploadDocuments
);

// Update care plan
router.patch('/client/profile/care-plan',
  validateClientProfile(schemas.enterpriseFields.carePlanSummaryUpdateSchema),
  updateCarePlan
);
```

## 📝 Constants

All constants are exported from `constants.js`:

```javascript
const {
  ACCOUNT_TYPES,
  SUPPORT_CATEGORIES,
  PREFERRED_WORKER_GENDER,
  DOCUMENT_TYPES,
  // ... etc
} = require('../validators/clientProfileSchemas');
```

## ✅ Validation Features

- **Australian Phone Validation**: Supports mobile and landline formats
- **Date Preprocessing**: Handles empty strings, null, invalid dates gracefully
- **Nested Validation**: Validates nested objects with proper error paths
- **Custom Refinements**: Business logic validation (e.g., plan end date after start date)
- **Optional Fields**: Clear distinction between required and optional fields

## 🔄 Migration Guide

### Old Code
```javascript
const { parseByStep } = require('../validators/clientProfileSchemas');
const validated = parseByStep(1, data);
```

### New Code (Recommended)
```javascript
const schemas = require('../validators/clientProfileSchemas');
const validated = schemas.basicInformation.basicInformationSchema.parse(data);
```

Both approaches work, but the new approach provides more flexibility for granular updates.

