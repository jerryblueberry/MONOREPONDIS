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

const crypto = require('crypto');
const ClientProfile = require('../../models/client-profile-model');
const User = require('../../models/user-model');
const { logger } = require('../../config/logger');
const AppError = require('../../utils/appError');
const { sendTeamInviteMail } = require('../../utils/mailer');

const loadActingProfile = async (req) => {
  if (req.clientProfile?._id) {
    return ClientProfile.findById(req.clientProfile._id);
  }
  return ClientProfile.findOne({ user: req.user._id });
};

const ROLE_DEFAULT_PERMISSIONS = {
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
    res.status(200).json({
      success: true,
      data: {
        permissionsMatrix: ROLE_DEFAULT_PERMISSIONS,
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

/**
 * GET /api/client/team/invitations
 * Pending member invites + email-only invites (no account yet).
 */
exports.listInvitations = async (req, res, next) => {
  try {
    const profile = await loadActingProfile(req);
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    requireOrganization(profile);

    await profile.populate('organizationMembers.user', 'name firstName lastName email role');
    const invitations = (profile.organizationMembers || []).filter((m) => m.status === 'pending');
    const emailInvites = (profile.pendingEmailInvitations || []).map((row) => ({
      _id: row._id,
      email: row.email,
      role: row.role,
      invitedAt: row.invitedAt,
      expiresAt: row.expiresAt,
      kind: 'email',
    }));

    res.status(200).json({
      success: true,
      data: {
        invitations: [
          ...invitations.map((row) => ({ ...row.toObject?.() || row, kind: 'member' })),
          ...emailInvites,
        ],
        total: invitations.length + emailInvites.length,
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

/**
 * POST /api/client/team/invitations
 * Invite by email. Existing users → pending member. Unknown emails → token + email.
 * Body: { email, role? }
 */
exports.createInvitation = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const email = String(req.body.email || '').trim().toLowerCase();
    const role = req.body.role || 'staff';

    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }
    if (!ROLE_DEFAULT_PERMISSIONS[role]) {
      return res.status(400).json({
        success: false,
        message: `role must be one of: ${Object.keys(ROLE_DEFAULT_PERMISSIONS).join(', ')}`,
      });
    }

    const profile = await loadActingProfile(req);
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    requireOrganization(profile);

    if (String(req.user.email || '').toLowerCase() === email) {
      return res.status(400).json({ success: false, message: 'You cannot invite yourself' });
    }

    const invitee = await User.findOne({
      email: { $regex: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
    }).select('_id email firstName lastName role');

    // Existing account → pending membership
    if (invitee) {
      if (profile.organizationMembers?.some((m) => String(m.user) === String(invitee._id))) {
        return res.status(400).json({ success: false, message: 'User is already a team member' });
      }

      const newMember = {
        user: invitee._id,
        role,
        permissions: { ...ROLE_DEFAULT_PERMISSIONS[role] },
        invitedAt: new Date(),
        invitedBy: userId,
        status: 'pending',
      };
      if (!profile.organizationMembers) profile.organizationMembers = [];
      profile.organizationMembers.push(newMember);
      profile.lastModifiedBy = userId;
      profile.lastModifiedAt = new Date();
      await profile.save();

      const added = profile.organizationMembers[profile.organizationMembers.length - 1];
      return res.status(201).json({
        success: true,
        message: 'Invitation created',
        data: {
          invitation: {
            ...added.toObject(),
            kind: 'member',
            user: {
              _id: invitee._id,
              email: invitee.email,
              firstName: invitee.firstName,
              lastName: invitee.lastName,
            },
          },
        },
      });
    }

    // No account yet → email token invite
    if (profile.pendingEmailInvitations?.some((row) => row.email === email)) {
      return res.status(400).json({
        success: false,
        message: 'An email invitation is already pending for that address',
      });
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    if (!profile.pendingEmailInvitations) profile.pendingEmailInvitations = [];
    profile.pendingEmailInvitations.push({
      email,
      role,
      permissions: { ...ROLE_DEFAULT_PERMISSIONS[role] },
      tokenHash,
      invitedBy: userId,
      invitedAt: new Date(),
      expiresAt,
    });
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    await profile.save();

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const acceptUrl = `${frontendUrl}/client/team/accept-invite?token=${rawToken}`;
    const mailResult = await sendTeamInviteMail({
      email,
      acceptUrl,
      role,
      orgName: profile.organizationName || profile.displayName || 'an organisation',
    }).catch((err) => ({ success: false, error: err.message }));

    const created = profile.pendingEmailInvitations[profile.pendingEmailInvitations.length - 1];
    res.status(201).json({
      success: true,
      message: mailResult?.success === false
        ? 'Invitation saved; email could not be sent — share the accept link manually'
        : 'Invitation email sent',
      data: {
        invitation: {
          _id: created._id,
          email,
          role,
          expiresAt,
          kind: 'email',
          acceptUrl: process.env.NODE_ENV === 'production' ? undefined : acceptUrl,
          emailSent: mailResult?.success !== false,
        },
      },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

/**
 * POST /api/client/team/invitations/accept-token
 * Body: { token } — logged-in user accepts an email invite (email must match).
 */
exports.acceptEmailInviteToken = async (req, res, next) => {
  try {
    const token = String(req.body.token || '').trim();
    if (!token) {
      return res.status(400).json({ success: false, message: 'token is required' });
    }
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const userEmail = String(req.user.email || '').toLowerCase();

    const profile = await ClientProfile.findOne({
      'pendingEmailInvitations.tokenHash': tokenHash,
    }).select('+pendingEmailInvitations.tokenHash');

    if (!profile) {
      return res.status(404).json({ success: false, message: 'Invitation not found or expired' });
    }

    const invite = (profile.pendingEmailInvitations || []).find(
      (row) => row.tokenHash === tokenHash,
    );
    if (!invite || invite.expiresAt < new Date()) {
      return res.status(400).json({ success: false, message: 'Invitation expired' });
    }
    if (invite.email !== userEmail) {
      return res.status(403).json({
        success: false,
        message: 'Sign in with the invited email address to accept',
      });
    }

    if (profile.organizationMembers?.some((m) => String(m.user) === String(req.user._id))) {
      profile.pendingEmailInvitations = profile.pendingEmailInvitations.filter(
        (row) => row.tokenHash !== tokenHash,
      );
      await profile.save();
      return res.status(400).json({ success: false, message: 'Already a team member' });
    }

    if (!profile.organizationMembers) profile.organizationMembers = [];
    profile.organizationMembers.push({
      user: req.user._id,
      role: invite.role,
      permissions: invite.permissions || { ...ROLE_DEFAULT_PERMISSIONS[invite.role] },
      invitedAt: invite.invitedAt,
      invitedBy: invite.invitedBy,
      joinedAt: new Date(),
      status: 'active',
    });
    profile.pendingEmailInvitations = profile.pendingEmailInvitations.filter(
      (row) => row.tokenHash !== tokenHash,
    );
    await profile.save();

    const member = profile.organizationMembers[profile.organizationMembers.length - 1];
    res.status(200).json({
      success: true,
      message: 'Invitation accepted',
      data: { member, orgProfileId: profile._id },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/client/team/my-memberships
 * Orgs where the current user is an active member (for X-Org-Profile-Id switching).
 */
exports.listMyMemberships = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const profiles = await ClientProfile.find({
      organizationMembers: {
        $elemMatch: { user: userId, status: 'active' },
      },
    })
      .select('organizationName displayName accountType organizationMembers')
      .lean();

    const memberships = profiles.map((p) => {
      const member = (p.organizationMembers || []).find(
        (m) => String(m.user) === String(userId) && m.status === 'active',
      );
      return {
        orgProfileId: p._id,
        organizationName: p.organizationName || p.displayName || 'Organisation',
        accountType: p.accountType,
        role: member?.role,
        permissions: member?.permissions,
      };
    });

    res.status(200).json({ success: true, data: { memberships, total: memberships.length } });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/client/team/invitations/:id/accept
 * Invitee accepts a pending membership on the caller's org profile lookup by member user id.
 * Finds any org profile where this user is a pending member.
 */
exports.acceptInvitation = async (req, res, next) => {
  try {
    const inviteeId = req.user._id;
    const { id } = req.params;

    const profile = await ClientProfile.findOne({
      'organizationMembers._id': id,
      'organizationMembers.user': inviteeId,
      'organizationMembers.status': 'pending',
    });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Invitation not found or already accepted',
      });
    }
    requireOrganization(profile);

    const member = profile.organizationMembers.id(id);
    if (!member || String(member.user) !== String(inviteeId)) {
      return res.status(404).json({ success: false, message: 'Invitation not found' });
    }

    member.status = 'active';
    member.joinedAt = new Date();
    profile.lastModifiedBy = inviteeId;
    profile.lastModifiedAt = new Date();
    await profile.save();

    res.status(200).json({
      success: true,
      message: 'Invitation accepted',
      data: { member },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

/**
 * DELETE /api/client/team/invitations/:id
 * Cancel a pending invitation (member row or email invite).
 */
exports.cancelInvitation = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const { id } = req.params;
    const profile = await loadActingProfile(req);
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    requireOrganization(profile);

    const memberIndex = profile.organizationMembers?.findIndex(
      (m) => m._id.toString() === id && m.status === 'pending',
    );
    if (memberIndex !== -1 && memberIndex != null) {
      const removed = profile.organizationMembers[memberIndex];
      profile.organizationMembers.splice(memberIndex, 1);
      profile.lastModifiedBy = userId;
      profile.lastModifiedAt = new Date();
      await profile.save();
      return res.status(200).json({
        success: true,
        message: 'Invitation cancelled',
        data: { cancelledInvitationId: id, kind: 'member' },
      });
    }

    const emailIndex = profile.pendingEmailInvitations?.findIndex(
      (row) => row._id.toString() === id,
    );
    if (emailIndex === -1 || emailIndex == null) {
      return res.status(404).json({ success: false, message: 'Pending invitation not found' });
    }
    profile.pendingEmailInvitations.splice(emailIndex, 1);
    profile.lastModifiedBy = userId;
    profile.lastModifiedAt = new Date();
    await profile.save();

    res.status(200).json({
      success: true,
      message: 'Invitation cancelled',
      data: { cancelledInvitationId: id, kind: 'email' },
    });
  } catch (error) {
    if (error instanceof AppError) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

