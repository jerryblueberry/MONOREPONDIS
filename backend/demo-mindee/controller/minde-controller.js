
const mindeeService = require('../services/mindeeServices');

exports.extractDataFromDocument = async (req, res) => {
  try {
    const { documentUrl, documentType = 'invoice' } = req.body;

    // Validation
    if (!documentUrl) {
      return res.status(400).json({
        success: false,
        error: 'Document URL is required'
      });
    }

    // Validate URL format
    if (!isValidUrl(documentUrl)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid URL format'
      });
    }

    console.log(`Processing document: ${documentUrl}`);

    // Call Mindee service
    const extractedData = await mindeeService.processDocument(documentUrl, documentType);

    // Return successful response
    res.status(200).json({
      success: true,
      data: extractedData,
      documentUrl,
      processedAt: new Date().toISOString()
    });

  } catch (error) {
    console.error('Error in extractDataFromDocument:', error);

    // Handle different types of errors
    if (error.name === 'MindeeAPIError') {
      return res.status(400).json({
        success: false,
        error: error.message,
        details: error.details
      });
    }

    if (error.name === 'NetworkError') {
      return res.status(503).json({
        success: false,
        error: 'Service temporarily unavailable. Please try again later.'
      });
    }

    // Generic error response
    res.status(500).json({
      success: false,
      error: 'Internal server error occurred while processing document'
    });
  }
};

// Helper function to validate URL
const isValidUrl = (string) => {
  try {
    new URL(string);
    return true;
  } catch (_) {
    return false;
  }
};




