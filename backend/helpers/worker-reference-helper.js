const crypto = require('crypto');
const mongoose = require('mongoose');
const WorkerReference = require('../models/worker-reference-model');
const Questionnaire = require('../models/reference-questions-model');
const config = require('../config/appConfig');
const { sendReferenceCheckMail } = require('../utils/mailer');
const { ObjectId } = require('mongoose').Types;
const User = require('../models/user-model');
const referenceListCache = require('../utils/referenceListCache');

// Helper class for managing reference checks
class ReferenceCheckManager {
  /**
   * Get default active questionnaire (first active reference_check questionnaire)
   * @returns {Object} Default questionnaire or null
   */
  static async getDefaultQuestionnaire() {
    const questionnaire = await Questionnaire.findOne({
      category: 'reference_check',
      isActive: true
    }).sort({ createdAt: -1 });
    
    if (!questionnaire) {
      throw new Error('No active reference check questionnaire found. Please create one first.');
    }
    
    return questionnaire;
  }

  /**
   * Sync references from WorkerProfile to WorkerReference collection
   * Auto-uses default questionnaire if questionnaireId not provided
   * @param {Object} workerProfile - The worker profile document
   * @param {String} questionnaireId - The questionnaire to use (optional, will use default if not provided)
   */
  static async syncReferencesFromProfile(workerProfile, questionnaireId = null) {
    const references = [];
    if (!workerProfile.references || workerProfile.references.length === 0) {
      return references;
    }
    if (!workerProfile.user) {
      throw new Error('Worker profile must have a valid user association');
    }
    
    // Get questionnaire ID (use provided or default)
    let finalQuestionnaireId = questionnaireId;
    if (!finalQuestionnaireId) {
      const defaultQuestionnaire = await this.getDefaultQuestionnaire();
      finalQuestionnaireId = defaultQuestionnaire._id;
    }
    
    // Validate questionnaire exists
    if (!mongoose.Types.ObjectId.isValid(finalQuestionnaireId)) {
      throw new Error('Invalid questionnaire ID format');
    }
    const questionnaire = await Questionnaire.findById(finalQuestionnaireId);
    if (!questionnaire) {
      throw new Error('Questionnaire not found');
    }
    
    for (const ref of workerProfile.references) {
      // Check if reference already exists
      let existingRef = await WorkerReference.findOne({
        worker: workerProfile.user,
        'referenceInfo.email': ref.email
      });
      if (!existingRef) {
        // Create new reference record
        const verificationToken = crypto.randomBytes(32).toString('hex');
        const expirationDate = new Date();
        expirationDate.setDate(expirationDate.getDate() + config.REFERENCE_TOKEN_EXPIRY_DAYS);
        existingRef = new WorkerReference({
          worker: workerProfile.user,
          referenceInfo: {
            name: ref.name,
            company: ref.company,
            phone: ref.phone,
            email: ref.email,
            position: ref.position
          },
          questionnaire: finalQuestionnaireId,
          verificationToken,
          verificationTokenExpires: expirationDate,
          status: 'Pending'
        });
        await existingRef.save();
      } else {
        // Update existing reference info if needed
        existingRef.referenceInfo = {
          name: ref.name,
          company: ref.company,
          phone: ref.phone,
          email: ref.email,
          position: ref.position
        };
        if (existingRef.questionnaire.toString() !== finalQuestionnaireId.toString()) {
          existingRef.questionnaire = finalQuestionnaireId;
          existingRef.status = 'Pending'; // Reset status if questionnaire changed
        }
        await existingRef.save();
      }
      references.push(existingRef);
    }
    referenceListCache.clear();
    return references;
  }

  /**
   * Send reference check email
   * @param {String} referenceId - The WorkerReference ID
   */
  static async sendReferenceCheckEmail(referenceId) {
    const reference = await WorkerReference.findById(referenceId)
      .populate('worker questionnaire');
    if (!reference) {
      throw new Error('Reference not found');
    }
    if (!reference.worker) {
      throw new Error('Worker information not found for this reference');
    }
    const questionnaire = reference.questionnaire;
    if (!questionnaire) {
      throw new Error('Questionnaire not found for this reference');
    }
    // Get worker name - use fullName virtual or fallback
    const workerName = reference.worker?.fullName || 
                       (reference.worker?.firstName && reference.worker?.lastName 
                         ? `${reference.worker.firstName} ${reference.worker.lastName}` 
                         : 'the candidate');
    
    const referenceLink = `${config.FRONTEND_URL}/reference-check/${reference.verificationToken}`;
    // Replace template variables
    const emailContent = {
      subject: questionnaire.emailTemplate.subject
        .replace('{{workerName}}', workerName),
      greeting: questionnaire.emailTemplate.greeting
        .replace('{{referenceName}}', reference.referenceInfo.name),
      introduction: questionnaire.emailTemplate.introduction
        .replace('{{workerName}}', workerName),
      instructions: questionnaire.emailTemplate.instructions,
      footer: questionnaire.emailTemplate.footer
        .replace('{{supportEmail}}', config.SUPPORT_EMAIL),
      referenceLink
    };
    // Send email using MJML mailer
    try {
      await sendReferenceCheckMail({
        email: reference.referenceInfo.email,
        subject: emailContent.subject,
        content: emailContent,
        reference
      });
      // Update reference status
      if (typeof reference.updateStatus === 'function') {
        reference.updateStatus('EmailSent', 'Reference check email sent');
      } else {
        reference.status = 'EmailSent';
      }
      if (reference.emailTracking) {
        reference.emailTracking.emailsSent += 1;
        reference.emailTracking.lastEmailSent = new Date();
      }
      await reference.save();
      // Update questionnaire analytics atomically
      if (typeof questionnaire.updateAnalytics === 'function') {
        questionnaire.updateAnalytics(false);
        await questionnaire.save();
      } else {
        await Questionnaire.updateOne(
          { _id: questionnaire._id },
          { $inc: { 'analytics.totalSent': 1 }, $set: { 'analytics.completionRate': (questionnaire.analytics.totalCompleted / (questionnaire.analytics.totalSent + 1)) * 100 } }
        );
      }
      referenceListCache.clear();
      return reference;
    } catch (err) {
      // Log error and update status
      console.error('Error sending reference check email:', err);
      if (typeof reference.updateStatus === 'function') {
        reference.updateStatus('EmailError', 'Failed to send reference check email');
      } else {
        reference.status = 'EmailError';
      }
      await reference.save();
      referenceListCache.clear();
      throw new Error('Failed to send reference check email.');
    }
  }

  /**
   * Process reference check response
   */
  static async processReferenceResponse(verificationToken, responses) {
    // First check if reference exists
    const reference = await WorkerReference.findOne({ 
      verificationToken 
    }).populate('questionnaire');
    
    if (!reference) {
      throw new Error('Reference not found. The link may be invalid.');
    }
    
    // Check if token has expired
    if (reference.verificationTokenExpires && reference.verificationTokenExpires < new Date()) {
      throw new Error('This reference link has expired. Please contact the administrator for a new link.');
    }
    
    // Check if already completed
    if (reference.status === 'Completed') {
      throw new Error('This reference check has already been completed. Thank you!');
    }
    const questionnaire = reference.questionnaire;
    const startTime = reference.startedAt || new Date();
    // Process each response
    for (const response of responses) {
      const question = questionnaire.questions.find(q => q._id.toString() === response.questionId);
      if (question && typeof reference.addResponse === 'function') {
        reference.addResponse(
          response.questionId,
          response.answer,
          question.text,
          question.type
        );
      }
    }
    // Update completion status
    const totalQuestions = questionnaire.questions.filter(q => q.isActive !== false).length;
    const answeredQuestions = reference.responses ? reference.responses.filter(r => !r.skipped && r.answer !== null).length : 0;
    reference.progress = reference.progress || {};
    reference.progress.totalQuestions = totalQuestions;
    reference.progress.answeredQuestions = answeredQuestions;
    reference.progress.percentageComplete = totalQuestions > 0 ? Math.round((answeredQuestions / totalQuestions) * 100) : 0;
    if (reference.progress.percentageComplete >= 100) {
      if (typeof reference.updateStatus === 'function') {
        reference.updateStatus('Completed', 'Reference check completed');
      } else {
        reference.status = 'Completed';
      }
      reference.completedAt = new Date();
      reference.timeSpent = Math.round((new Date() - startTime) / (1000 * 60)); // minutes
      // Update questionnaire analytics
      if (typeof questionnaire.updateAnalytics === 'function') {
        questionnaire.updateAnalytics(true, reference.timeSpent);
        await questionnaire.save();
      } else {
        await Questionnaire.updateOne(
          { _id: questionnaire._id },
          { $inc: { 'analytics.totalCompleted': 1 }, $set: { 'analytics.completionRate': ((questionnaire.analytics.totalCompleted + 1) / questionnaire.analytics.totalSent) * 100 } }
        );
      }
    } else {
      if (typeof reference.updateStatus === 'function') {
        reference.updateStatus('InProgress', 'Reference check in progress');
      } else {
        reference.status = 'InProgress';
      }
    }
    if (!reference.startedAt) {
      reference.startedAt = startTime;
    }
    await reference.save();
    referenceListCache.clear();
    return reference;
  }

  /**
   * Auto-sync all unsynced references from all worker profiles
   * Useful for migration or bulk sync operations
   * @param {String} questionnaireId - Optional questionnaire ID, uses default if not provided
   * @returns {Object} Sync results
   */
  static async syncAllUnsyncedReferences(questionnaireId = null) {
    const WorkerProfile = require('../models/worker-profile-model');
    
    // Get questionnaire
    let finalQuestionnaireId = questionnaireId;
    if (!finalQuestionnaireId) {
      const defaultQuestionnaire = await this.getDefaultQuestionnaire();
      finalQuestionnaireId = defaultQuestionnaire._id;
    }
    
    // Find all profiles with references
    const profiles = await WorkerProfile.find({
      references: { $exists: true, $not: { $size: 0 } }
    }).populate('user');
    
    let totalSynced = 0;
    let totalSkipped = 0;
    const errors = [];
    
    for (const profile of profiles) {
      if (!profile.user) continue;
      
      try {
        const synced = await this.syncReferencesFromProfile(profile, finalQuestionnaireId);
        totalSynced += synced.length;
      } catch (error) {
        errors.push({
          profileId: profile._id,
          userId: profile.user?._id,
          error: error.message
        });
        totalSkipped++;
      }
    }
    
    return {
      totalProfilesProcessed: profiles.length,
      totalReferencesSynced: totalSynced,
      totalErrors: totalSkipped,
      errors
    };
  }

  /**
   * Get reference check statistics for a worker
   */
  static async getWorkerReferenceStats(workerId) {
    const stats = await WorkerReference.aggregate([
      { $match: { worker: ObjectId.createFromHexString(workerId) } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          averageScore: { $avg: '$scoring.overallRating' }
        }
      }
    ]);
    const references = await WorkerReference.find({ worker: workerId })
      .populate('worker', 'firstName lastName email role profilePicture')
      .populate('questionnaire', 'name version')
      .sort({ createdAt: -1 });

    const workerDetails = await User.findById(workerId).select('firstName lastName email role profilePicture')
    return {
      summary: stats,
      references,
      totalReferences: references.length,
      completedReferences: references.filter(r => r.status === 'Completed').length,
      pendingReferences: references.filter(r => ['Pending', 'EmailSent', 'Viewed', 'InProgress'].includes(r.status)).length,
      worker: workerDetails
    };
  }
}

// Sample questionnaire data (unchanged)
const sampleQuestionnaires = {
  basicReferenceCheck: {
    name: 'Basic Reference Check',
    description: 'Standard reference check for employment verification',
    version: '1.0.0',
    category: 'reference_check',
    questions: [
      {
        text: 'How long did you work with the candidate?',
        type: 'text',
        required: true,
        order: 1,
        section: 'Basic Information'
      },
      {
        text: 'What was your working relationship with the candidate?',
        type: 'single_choice',
        required: true,
        order: 2,
        section: 'Basic Information',
        options: [
          { value: 'direct_supervisor', label: 'Direct Supervisor', order: 1 },
          { value: 'colleague', label: 'Colleague', order: 2 },
          { value: 'subordinate', label: 'Subordinate', order: 3 },
          { value: 'client', label: 'Client', order: 4 },
          { value: 'other', label: 'Other', order: 5 }
        ]
      },
      {
        text: "Please rate the candidate's overall work performance",
        type: 'rating',
        required: true,
        order: 3,
        section: 'Performance Evaluation',
        ratingConfig: {
          min: 1,
          max: 5,
          labels: {
            min: 'Poor',
            max: 'Excellent'
          }
        }
      },
      {
        text: "How would you rate the candidate's reliability and punctuality?",
        type: 'rating',
        required: true,
        order: 4,
        section: 'Performance Evaluation',
        ratingConfig: {
          min: 1,
          max: 5,
          labels: {
            min: 'Poor',
            max: 'Excellent'
          }
        }
      },
      {
        text: 'Would you rehire this candidate?',
        type: 'yesno',
        required: true,
        order: 5,
        section: 'Recommendation'
      },
      {
        text: 'Please provide any additional comments about the candidate',
        type: 'textarea',
        required: false,
        order: 6,
        section: 'Additional Comments',
        validation: {
          maxLength: 1000
        }
      }
    ],
    settings: {
      allowSaveProgress: true,
      showProgressBar: true,
      expirationDays: 14,
      requireAllQuestions: false
    }
  },
  healthcareReferenceCheck: {
    name: 'Healthcare Reference Check',
    description: 'Comprehensive reference check for healthcare workers',
    version: '1.0.0',
    category: 'reference_check',
    questions: [
      {
        text: 'In what capacity did you work with the candidate?',
        type: 'single_choice',
        required: true,
        order: 1,
        section: 'Background',
        options: [
          { value: 'direct_supervisor', label: 'Direct Supervisor', order: 1 },
          { value: 'senior_colleague', label: 'Senior Colleague', order: 2 },
          { value: 'peer', label: 'Peer/Colleague', order: 3 },
          { value: 'subordinate', label: 'Subordinate', order: 4 }
        ]
      },
      {
        text: 'How long did you work with the candidate?',
        type: 'text',
        required: true,
        order: 2,
        section: 'Background',
        placeholder: 'e.g., 2 years, 6 months'
      },
      {
        text: "Please rate the candidate's clinical competence",
        type: 'rating',
        required: true,
        order: 3,
        section: 'Clinical Skills',
        ratingConfig: {
          min: 1,
          max: 5,
          labels: {
            min: 'Needs Improvement',
            max: 'Excellent'
          }
        }
      }
      // ... Add more questions as needed ...
    ],
    settings: {
      allowSaveProgress: true,
      showProgressBar: true,
      expirationDays: 14,
      requireAllQuestions: false
    }
  }
};

module.exports = {
  ReferenceCheckManager,
  sampleQuestionnaires
};
