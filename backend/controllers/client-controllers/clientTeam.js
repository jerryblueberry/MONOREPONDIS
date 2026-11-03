/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * CLIENT TEAM CONTROLLER
 * ═══════════════════════════════════════════════════════════════════════════════
 * 
 * Production-ready controller for managing organization team members:
 * - List team members
 * - Add/invite team members
 * - Update member roles and permissions
 * - Remove team members
 * - Get permissions matrix
 * 
 * Features:
 * - Organization-only operations
 * - Role-based access control
 * - Change tracking for audit trail
 * 
 * @module controllers/client-controllers/clientTeam
 */

const ClientProfile = require('../../models/client-profile-model');
const { logger } = require('../../config/logger');
const AppError = require('../../utils/appError');

/**
 * Check if profile is an organization
 */
function requireOrganization(profile) {
  if (!['organization', 'government', 'nonprofit', 'agency'].includes(profile.accountType)) {
    throw new AppError('Team management is only available for organization accounts', 403);
  }
}

/**
 * GET /api/client/team/members
 * List all team members
 */
exports.listMembers = async (req, res, next) => {
  try {
    const userId = req.user._id;
    
    const profile = await ClientProfile.findOne({ user: userId })
      .select('accountType organizationMembers')
      .populate('organizationMembers.user', 'name email role')
      .lean();
    
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    requireOrganization(profile);
    
    res.status(200).json({
      success: true,
      data: {
        members: profile.organizationMembers || [],
        total: profile.organizationMembers?.length || 0,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    
    logger.error('Error listing team members', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * POST /api/client/team/members
 * Add/invite a new team member
 */
exports.addMember = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { user: memberUserId, role = 'staff', permissions = {} } = req.body;
    
    if (!memberUserId) {
      return res.status(400).json({
        success: false,
        message: 'User ID is required',
      });
    }
    
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    requireOrganization(profile);
    
    // Check if member already exists
    if (profile.organizationMembers?.some(m => m.user.toString() === memberUserId)) {
      return res.status(400).json({
        success: false,
        message: 'User is already a team member',
      });
    }
    
    // Add member
    if (!profile.organizationMembers) {
      profile.organizationMembers = [];
    }
    
    const newMember = {
      user: memberUserId,
      role,
      permissions: {
        canEditProfile: permissions.canEditProfile || false,
        canPostJobs: permissions.canPostJobs || false,
        canManageWorkers: permissions.canManageWorkers || false,
        canViewDocuments: permissions.canViewDocuments !== false, // Default true
        canManageTeam: permissions.canManageTeam || false,
      },
      invitedAt: new Date(),
      invitedBy: userId,
      status: 'pending',
    };
    
    profile.organizationMembers.push(newMember);
    
    // Track change
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push({
      field: 'organizationMembers',
      oldValue: null,
      newValue: newMember,
      changedBy: userId,
      changedAt: new Date(),
      changeType: 'create',
    });
    
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    
    await profile.save();
    
    const addedMember = profile.organizationMembers[profile.organizationMembers.length - 1];
    
    logger.info('Team member added', {
      userId,
      profileId: profile._id,
      memberId: memberUserId,
      role,
    });
    
    res.status(201).json({
      success: true,
      data: {
        member: addedMember,
      },
      message: 'Team member added successfully',
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    
    logger.error('Error adding team member', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * PATCH /api/client/team/members/:id
 * Update team member (role, permissions, status)
 */
exports.updateMember = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const { role, permissions, status } = req.body;
    
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    requireOrganization(profile);
    
    // Find member
    const memberIndex = profile.organizationMembers?.findIndex(
      m => m._id.toString() === id
    );
    
    if (memberIndex === -1 || !profile.organizationMembers) {
      return res.status(404).json({
        success: false,
        message: 'Team member not found',
      });
    }
    
    const oldMember = JSON.parse(JSON.stringify(profile.organizationMembers[memberIndex]));
    
    // Apply updates
    if (role) {
      profile.organizationMembers[memberIndex].role = role;
    }
    if (permissions) {
      profile.organizationMembers[memberIndex].permissions = {
        ...profile.organizationMembers[memberIndex].permissions,
        ...permissions,
      };
    }
    if (status) {
      profile.organizationMembers[memberIndex].status = status;
      if (status === 'active' && !profile.organizationMembers[memberIndex].joinedAt) {
        profile.organizationMembers[memberIndex].joinedAt = new Date();
      }
    }
    
    const newMember = profile.organizationMembers[memberIndex];
    
    // Track change
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push({
      field: `organizationMembers.${id}`,
      oldValue: oldMember,
      newValue: newMember,
      changedBy: userId,
      changedAt: new Date(),
      changeType: 'update',
    });
    
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    
    await profile.save();
    
    logger.info('Team member updated', {
      userId,
      profileId: profile._id,
      memberId: id,
    });
    
    res.status(200).json({
      success: true,
      data: {
        member: newMember,
      },
      message: 'Team member updated successfully',
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    
    logger.error('Error updating team member', {
      error: error.message,
      userId: req.user._id,
      memberId: req.params.id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * DELETE /api/client/team/members/:id
 * Remove a team member
 */
exports.removeMember = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    
    const profile = await ClientProfile.findOne({ user: userId });
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Profile not found',
      });
    }
    
    requireOrganization(profile);
    
    // Find member
    const memberIndex = profile.organizationMembers?.findIndex(
      m => m._id.toString() === id
    );
    
    if (memberIndex === -1 || !profile.organizationMembers) {
      return res.status(404).json({
        success: false,
        message: 'Team member not found',
      });
    }
    
    const removedMember = profile.organizationMembers[memberIndex];
    
    // Remove from array
    profile.organizationMembers.splice(memberIndex, 1);
    
    // Track change
    if (!profile.changeHistory) {
      profile.changeHistory = [];
    }
    profile.changeHistory.push({
      field: 'organizationMembers',
      oldValue: removedMember,
      newValue: null,
      changedBy: userId,
      changedAt: new Date(),
      changeType: 'delete',
    });
    
    if (profile.changeHistory.length > 100) {
      profile.changeHistory = profile.changeHistory.slice(-100);
    }
    
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    
    await profile.save();
    
    logger.info('Team member removed', {
      userId,
      profileId: profile._id,
      memberId: id,
    });
    
    res.status(200).json({
      success: true,
      message: 'Team member removed successfully',
      data: {
        removedMemberId: id,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }
    
    logger.error('Error removing team member', {
      error: error.message,
      userId: req.user._id,
      memberId: req.params.id,
      stack: error.stack,
    });
    next(error);
  }
};

/**
 * GET /api/client/team/permissions
 * Get permissions matrix for roles
 */
exports.getPermissions = async (req, res, next) => {
  try {
    // Return permissions matrix
    const permissionsMatrix = {
      owner: {
        canEditProfile: true,
        canPostJobs: true,
        canManageWorkers: true,
        canViewDocuments: true,
        canManageTeam: true,
      },
      manager: {
        canEditProfile: true,
        canPostJobs: true,
        canManageWorkers: true,
        canViewDocuments: true,
        canManageTeam: false,
      },
      staff: {
        canEditProfile: false,
        canPostJobs: true,
        canManageWorkers: false,
        canViewDocuments: true,
        canManageTeam: false,
      },
      viewer: {
        canEditProfile: false,
        canPostJobs: false,
        canManageWorkers: false,
        canViewDocuments: true,
        canManageTeam: false,
      },
    };
    
    res.status(200).json({
      success: true,
      data: {
        permissionsMatrix,
      },
    });
  } catch (error) {
    logger.error('Error fetching permissions', {
      error: error.message,
      userId: req.user._id,
      stack: error.stack,
    });
    next(error);
  }
};

