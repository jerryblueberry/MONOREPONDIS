const mongoose = require('mongoose');
const DocumentTracking = require('../models/documets-tracking-model');

const DocumentTrackingSchema = new mongoose.Schema({
    userId:{
        type:mongoose.Schema.Types.ObjectId,
        ref:'User',
        required:true,
        unique:true,
    },
    overAlldocuments:{
        type:[{
            documentName: {
                type: String,
                required: true
            },
            documentType: {
                type: String,
                required: true
            },
            documentUrl: {
                type: String,
                required: true
            },
            uploadDate: {
                type: Date,
                default: Date.now
            },
            isVerified: {
                type: Boolean,
                default: false
            },
            additionalInfo: {
                type: mongoose.Schema.Types.Mixed,
                default: {}
            }
        }],
        default: []
    },
    isUsed:{
        type:Boolean,
        default:false
    }
},{timestamps:true});

module.exports = mongoose.model('DocumentTracking', DocumentTrackingSchema);

