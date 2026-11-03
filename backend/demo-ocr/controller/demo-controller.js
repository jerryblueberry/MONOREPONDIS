// controllers/documentController.js
const asyncHandler = require('express-async-handler');
const VisionService = require('../services/visionService');
const ParserFactory = require('../services/parser/ParserFactory');

// Helper functions outside the class
function createSuccessResponse(documentType, data) {
  return {
    status: 'success',
    documentType,
    data,
    timestamp: new Date().toISOString()
  };
}

function createErrorResponse(error, message, details = null) {
  return {
    status: 'error',
    error,
    message,
    details,
    timestamp: new Date().toISOString()
  };
}

function logDocumentProcessing(documentType, rawText, parsedData) {
  console.log(`[${new Date().toISOString()}] Processed ${documentType} document`);
  console.log('Raw text length:', rawText.length);
  console.log('Parsed data:', JSON.stringify(parsedData, null, 2));
}

exports.extractDocumentData = asyncHandler(async (req, res) => {
  const { url, documentType } = req.body;
  
  // Validate input
  if (!url || !documentType) {
    return res.status(400).json(createErrorResponse(
      'Missing parameters',
      'Both URL and documentType are required'
    ));
  }

  try {
    // Get appropriate parser
    const Parser = ParserFactory.getParser(documentType);
    
    // Extract and parse text
    const extractedText = await VisionService.detectTextFromUrl(url);
    const parsedData = Parser.extractInfo(extractedText);
    
    // Log for debugging
    logDocumentProcessing(documentType, extractedText, parsedData);
    
    return res.status(200).json(createSuccessResponse(documentType, parsedData));
  } catch (error) {
    console.error(`Document processing error:`, error);
    return res.status(500).json(createErrorResponse(
      'Processing failed',
      error.message,
      process.env.NODE_ENV === 'development' ? error.stack : undefined
    ));
  }
});