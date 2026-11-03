const mindee = require('mindee');

class MindeeService {
  constructor() {
    // Initialize Mindee client
    this.mindeeClient = new mindee.Client({
      apiKey: process.env.MINDEE_API_KEY || ''
    });
  }

  async processDocument(documentUrl, documentType = 'invoice') {
    try {
      console.log(`Processing ${documentType} from URL: ${documentUrl}`);

      let product;
      
      // Select appropriate Mindee product based on document type
      switch (documentType.toLowerCase()) {
        case 'invoice':
          product = this.mindeeClient.product(mindee.product.InvoiceV4);
          break;
        case 'receipt':
          product = this.mindeeClient.product(mindee.product.ReceiptV5);
          break;
        case 'passport':
          product = this.mindeeClient.product(mindee.product.PassportV1);
          break;
        case 'resume':
          product = this.mindeeClient.product(mindee.product.ResumeV1);
          break;
        case 'custom':
          // For your trained custom model
          product = this.mindeeClient.product(
            mindee.product.CustomV1,
            'f8775b9d-0e62-4a70-89b1-a688201944c5' // Your custom model endpoint
          );
          break;
        default:
          throw new Error(`Unsupported document type: ${documentType}`);
      }

      // Create input source from URL
      const inputSource = this.mindeeClient.docFromUrl(documentUrl);

      // Parse the document
      const apiResponse = await product.parse(inputSource);

      // Extract and format the data
      const extractedData = this.formatExtractedData(apiResponse.document, documentType);

      return {
        documentType,
        confidence: this.calculateOverallConfidence(apiResponse.document),
        extractedFields: extractedData,
        rawResponse: process.env.NODE_ENV === 'development' ? apiResponse.document : undefined
      };

    } catch (error) {
      console.error('Mindee API Error:', error);
      
      if (error.response) {
        // API returned an error response
        const mindeeError = new Error(`Mindee API Error: ${error.response.data?.error || error.message}`);
        mindeeError.name = 'MindeeAPIError';
        mindeeError.details = error.response.data;
        throw mindeeError;
      } else if (error.request) {
        // Network error
        const networkError = new Error('Failed to connect to Mindee API');
        networkError.name = 'NetworkError';
        throw networkError;
      } else {
        // Other error
        throw error;
      }
    }
  }

  formatExtractedData(document, documentType) {
    try {
      switch (documentType.toLowerCase()) {
        case 'invoice':
          return this.formatInvoiceData(document);
        case 'receipt':
          return this.formatReceiptData(document);
        case 'passport':
          return this.formatPassportData(document);
        case 'resume':
          return this.formatResumeData(document);
        case 'custom':
          return this.formatCustomData(document);
        default:
          return this.formatGenericData(document);
      }
    } catch (error) {
      console.error('Error formatting extracted data:', error);
      return this.formatGenericData(document);
    }
  }

  formatInvoiceData(document) {
    const inference = document.inference;
    const prediction = inference.prediction;

    return {
      invoiceNumber: prediction.invoiceNumber?.value || null,
      supplierName: prediction.supplierName?.value || null,
      supplierAddress: prediction.supplierAddress?.value || null,
      customerName: prediction.customerName?.value || null,
      customerAddress: prediction.customerAddress?.value || null,
      invoiceDate: prediction.invoiceDate?.value || null,
      dueDate: prediction.dueDate?.value || null,
      totalAmount: prediction.totalIncl?.value || null,
      totalTax: prediction.totalTax?.value || null,
      currency: prediction.locale?.currency || null,
      lineItems: prediction.lineItems?.map(item => ({
        description: item.description?.value || null,
        quantity: item.quantity?.value || null,
        unitPrice: item.unitPrice?.value || null,
        totalAmount: item.totalAmount?.value || null,
        confidence: item.confidence || null
      })) || []
    };
  }

  formatReceiptData(document) {
    const prediction = document.inference.prediction;

    return {
      merchantName: prediction.supplierName?.value || null,
      receiptDate: prediction.date?.value || null,
      receiptTime: prediction.time?.value || null,
      totalAmount: prediction.totalAmount?.value || null,
      totalTax: prediction.totalTax?.value || null,
      currency: prediction.locale?.currency || null,
      category: prediction.category?.value || null,
      lineItems: prediction.lineItems?.map(item => ({
        description: item.description?.value || null,
        quantity: item.quantity?.value || null,
        unitPrice: item.unitPrice?.value || null,
        totalAmount: item.totalAmount?.value || null
      })) || []
    };
  }

  formatPassportData(document) {
    const prediction = document.inference.prediction;

    return {
      documentNumber: prediction.idNumber?.value || null,
      givenNames: prediction.givenNames?.map(name => name.value).join(' ') || null,
      surname: prediction.surname?.value || null,
      birthDate: prediction.birthDate?.value || null,
      birthPlace: prediction.birthPlace?.value || null,
      nationality: prediction.country?.value || null,
      gender: prediction.gender?.value || null,
      issuanceDate: prediction.issuanceDate?.value || null,
      expiryDate: prediction.expiryDate?.value || null,
      issuingCountry: prediction.country?.value || null
    };
  }

  formatResumeData(document) {
    const prediction = document.inference.prediction;

    return {
      personalInfo: {
        name: prediction.givenNames?.map(name => name.value).join(' ') || null,
        surname: prediction.surname?.value || null,
        email: prediction.emailAddress?.value || null,
        phone: prediction.phoneNumber?.value || null,
        address: prediction.address?.value || null
      },
      professionalSummary: prediction.professionalSummary?.value || null,
      skills: prediction.skills?.map(skill => skill.value) || [],
      languages: prediction.languages?.map(lang => ({
        language: lang.language?.value || null,
        level: lang.level?.value || null
      })) || [],
      education: prediction.educations?.map(edu => ({
        degree: edu.degree?.value || null,
        school: edu.school?.value || null,
        year: edu.year?.value || null
      })) || [],
      experience: prediction.professionalExperiences?.map(exp => ({
        role: exp.role?.value || null,
        company: exp.employer?.value || null,
        startDate: exp.startDate?.value || null,
        endDate: exp.endDate?.value || null,
        description: exp.description?.value || null
      })) || []
    };
  }

  formatCustomData(document) {
    // For your trained custom model
    const prediction = document.inference.prediction;
    
    // Format based on your custom model's fields
    const customFields = {};
    
    // Iterate through all predicted fields in your custom model
    Object.keys(prediction).forEach(fieldName => {
      const field = prediction[fieldName];
      if (field && field.value !== undefined) {
        customFields[fieldName] = {
          value: field.value,
          confidence: field.confidence || null,
          polygon: field.polygon || null // Bounding box coordinates if needed
        };
      }
    });

    return customFields;
  }

  formatGenericData(document) {
    // Generic formatter for any document type
    const prediction = document.inference.prediction;
    const genericData = {};

    Object.keys(prediction).forEach(key => {
      const field = prediction[key];
      if (field && field.value !== undefined) {
        genericData[key] = {
          value: field.value,
          confidence: field.confidence || null
        };
      }
    });

    return genericData;
  }

  calculateOverallConfidence(document) {
    try {
      const prediction = document.inference.prediction;
      const confidenceValues = [];

      // Collect all confidence values
      Object.values(prediction).forEach(field => {
        if (field && typeof field.confidence === 'number') {
          confidenceValues.push(field.confidence);
        }
      });

      if (confidenceValues.length === 0) return null;

      // Calculate average confidence
      const avgConfidence = confidenceValues.reduce((sum, conf) => sum + conf, 0) / confidenceValues.length;
      return Math.round(avgConfidence * 100) / 100; // Round to 2 decimal places
    } catch (error) {
      console.error('Error calculating confidence:', error);
      return null;
    }
  }
}

module.exports = new MindeeService();