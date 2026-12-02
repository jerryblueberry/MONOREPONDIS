const ClientConversation = require('../../models/Message/conversation-model');
const ClientMessage = require('../../models/Message/message-model');
const ClientProfile = require('../../models/client-profile-model');
const User = require('../../models/user-model');
const AppError = require('../../utils/appError');
const asyncHandler = require('express-async-handler');

const bumpEngagement = async (clientUserId) => {
  await ClientProfile.updateOne(
    { user: clientUserId },
    {
      $inc: { 'engagementMetrics.messagesExchanged': 1 },
      $set: { 'engagementMetrics.lastWorkerContactedAt': new Date() },
    },
  ).catch(() => {});
};

const assertParticipant = (conversation, userId) => {
  const id = String(userId);
  if (
    String(conversation.clientUserId) !== id
    && String(conversation.workerUserId || '') !== id
  ) {
    throw new AppError('Not authorized for this conversation', 403, undefined, true, 'NOT_AUTHORIZED');
  }
};

/** Product decision: no direct client↔worker chat until admin-mediated inbox ships. */
const assertDirectChatEnabled = () => {
  const enabled = String(process.env.DIRECT_CLIENT_WORKER_CHAT_ENABLED || '').toLowerCase() === 'true';
  if (!enabled) {
    throw new AppError(
      'Direct messaging between clients and workers is not available yet.',
      403,
      undefined,
      true,
      'FEATURE_DISABLED',
    );
  }
};

exports.listConversations = asyncHandler(async (req, res) => {
  assertDirectChatEnabled();

  const userId = req.user._id;
  const role = req.user.role;
  const filter =
    role === 'worker'
      ? { workerUserId: userId, archivedAt: null }
      : { clientUserId: userId, archivedAt: null };

  const conversations = await ClientConversation.find(filter)
    .sort({ lastMessageAt: -1 })
    .limit(100)
    .populate('workerUserId', 'firstName lastName email')
    .populate('clientUserId', 'firstName lastName email')
    .lean();

  res.json({ success: true, data: { conversations, total: conversations.length } });
});

exports.createConversation = asyncHandler(async (req, res) => {
  assertDirectChatEnabled();

  if (req.user.role !== 'client') {
    throw new AppError('Only clients can start workforce conversations', 403);
  }

  const subject = String(req.body.subject || 'Support conversation').trim().slice(0, 200);
  const body = String(req.body.body || '').trim();
  const workerUserId = req.body.workerUserId || undefined;

  if (workerUserId) {
    const worker = await User.findById(workerUserId).select('role');
    if (!worker || worker.role !== 'worker') {
      throw new AppError('workerUserId must reference a worker account', 400);
    }
  }

  const conversation = await ClientConversation.create({
    clientUserId: req.user._id,
    workerUserId: workerUserId || undefined,
    jobId: req.body.jobId || undefined,
    subject,
    lastMessageAt: new Date(),
    lastMessagePreview: body ? body.slice(0, 280) : undefined,
  });

  let message = null;
  if (body) {
    message = await ClientMessage.create({
      conversationId: conversation._id,
      senderId: req.user._id,
      body,
    });
    await bumpEngagement(req.user._id);
  }

  res.status(201).json({
    success: true,
    message: 'Conversation created',
    data: { conversation, message },
  });
});

exports.listMessages = asyncHandler(async (req, res) => {
  assertDirectChatEnabled();

  const conversation = await ClientConversation.findById(req.params.id);
  if (!conversation) throw new AppError('Conversation not found', 404);
  assertParticipant(conversation, req.user._id);

  const limit = Math.min(parseInt(req.query.limit, 10) || 100, 200);
  const messages = await ClientMessage.find({ conversationId: conversation._id })
    .sort({ createdAt: 1 })
    .limit(limit)
    .populate('senderId', 'firstName lastName email role')
    .lean();

  res.json({ success: true, data: { messages, conversation } });
});

exports.sendMessage = asyncHandler(async (req, res) => {
  assertDirectChatEnabled();

  const body = String(req.body.body || '').trim();
  if (!body) throw new AppError('Message body is required', 400);

  const conversation = await ClientConversation.findById(req.params.id);
  if (!conversation) throw new AppError('Conversation not found', 404);
  assertParticipant(conversation, req.user._id);

  const message = await ClientMessage.create({
    conversationId: conversation._id,
    senderId: req.user._id,
    body: body.slice(0, 4000),
  });

  conversation.lastMessageAt = new Date();
  conversation.lastMessagePreview = body.slice(0, 280);
  await conversation.save();

  if (req.user.role === 'client') {
    await bumpEngagement(req.user._id);
  }

  res.status(201).json({
    success: true,
    message: 'Message sent',
    data: { message },
  });
});
