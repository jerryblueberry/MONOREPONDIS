const asyncHandler = require('express-async-handler');
const DocumentTracking  = require('../models/documets-tracking-model');
const AppError = require('../utils/appError');

//  Save all the documents associated to the user
exports.saveAssociatedDocumnetTracker = asyncHandler(async(req,res) => {
    try {
        const userId = req.user._id;
        const { documents } = req.body;
        
        if(!userId){
            return res.status(401).json({
                success: false,
                message: "You are not authenticated"
            });
        }

        if(!documents || !Array.isArray(documents)){
            return res.status(400).json({
                success: false,
                message: "Documents array is required"
            });
        }

        // Transform documents array to match the expected schema
        const transformedDocuments = documents.map((doc, index) => {
            // If doc is already an object with the expected properties, use it as is
            if (typeof doc === 'object' && doc.documentName && doc.documentType && doc.documentUrl) {
                return doc;
            }
            
            // If doc is a string, create an object with default values
            if (typeof doc === 'string') {
                return {
                    documentName: `Document ${index + 1}`,
                    documentType: 'Support Worker',
                    documentUrl: doc,
                    uploadDate: new Date(),
                    isVerified: false,
                    additionalInfo: {}
                };
            }
            
            // If doc is an object but missing required fields, provide defaults
            return {
                documentName: doc.documentName || `Document ${index + 1}`,
                documentType: doc.documentType || 'Support Worker',
                documentUrl: doc.documentUrl || doc,
                uploadDate: doc.uploadDate || new Date(),
                isVerified: doc.isVerified || false,
                additionalInfo: doc.additionalInfo || {}
            };
        });

        // Check if document tracking already exists for this user
        let documentTracking = await DocumentTracking.findOne({ userId });

        if(documentTracking){
            // Update existing document tracking
            documentTracking.overAlldocuments = transformedDocuments;
            documentTracking.isUsed = true;
            await documentTracking.save();
        } else {
            // Create new document tracking
            documentTracking = new DocumentTracking({
                userId,
                overAlldocuments: transformedDocuments,
                isUsed: true
            });
            await documentTracking.save();
        }

        res.status(200).json({
            success: true,
            message: "Documents saved successfully",
            data: documentTracking
        });

    } catch (error) {
        console.error('Error saving documents:', error);
        res.status(500).json({
            success: false,
            message: error.message || "Internal server error"
        });
    }
});

// Get all documents for a user
exports.getUserDocuments = asyncHandler(async(req,res) => {
    try {
        const userId = req.user._id;
        
        if(!userId){
            return res.status(401).json({
                success: false,
                message: "You are not authenticated"
            });
        }

        const documentTracking = await DocumentTracking.findOne({ userId });

        if(!documentTracking){
            return res.status(404).json({
                success: false,
                message: "No documents found for this user"
            });
        }

        res.status(200).json({
            success: true,
            data: documentTracking
        });

    } catch (error) {
        console.error('Error fetching documents:', error);
        res.status(500).json({
            success: false,
            message: error.message || "Internal server error"
        });
    }
});

// Clear all documents for a user
exports.clearUserDocuments = asyncHandler(async(req,res) => {
    try {
        const userId = req.user._id;
        
        if(!userId){
            return res.status(401).json({
                success: false,
                message: "You are not authenticated"
            });
        }

        const documentTracking = await DocumentTracking.findOne({ userId });

        if(documentTracking){
            documentTracking.overAlldocuments = [];
            documentTracking.isUsed = false;
            await documentTracking.save();
        }

        res.status(200).json({
            success: true,
            message: "All documents cleared successfully"
        });

    } catch (error) {
        console.error('Error clearing documents:', error);
        res.status(500).json({
            success: false,
            message: error.message || "Internal server error"
        });
    }
});


