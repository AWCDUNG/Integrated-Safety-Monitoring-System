// File: src/controllers/chatCtrl.js
// Controller xử lý Chat 1-1 — REST API cho lịch sử, Socket.IO cho real-time

const Conversation = require('../models/conversation');
const Message = require('../models/message');
const User = require('../models/user');
const Role = require('../models/role');
const { getRoleName } = require('../middlewares/auth');
const { isObjectId, toInt, toDate, cleanFile } = require('../utils/validate');
const { createServerError } = require('../utils/logger');

const MAX_TEXT = 5000;
const TYPES = ['text', 'image', 'file'];

const fail = (res, code, message) => res.status(code).json({ status: 'error', message });
const serverError = createServerError('chatCtrl');

// Đọc unread cho cả Map (document) lẫn object (lean)
const unreadOf = (conv, key) => {
  const u = conv.unreadCount;
  if (!u) return 0;
  return (typeof u.get === 'function' ? u.get(key) : u[key]) || 0;
};

// ==========================================
// 1. DANH SÁCH CUỘC TRÒ CHUYỆN CỦA TÔI
// ==========================================
exports.getMyConversations = async (req, res) => {
  try {
    const userId = req.user.id;

    const conversations = await Conversation.find({ participants: userId })
      .populate({
        path: 'participants',
        select: 'name email role',
        populate: { path: 'role', select: 'name' }
      })
      .populate('lastMessage.sender', 'name')
      .sort({ updatedAt: -1 })
      .lean();

    for (const conv of conversations) {
      conv.participants = (conv.participants || []).filter(Boolean);
      for (const p of conv.participants) p.roleName = p.role?.name || 'Unknown';
      conv.myUnread = unreadOf(conv, userId);
    }

    res.json({ status: 'success', data: conversations });
  } catch (error) {
    serverError(res, 'getMyConversations', error);
  }
};

// ==========================================
// 2. TẠO / LẤY CUỘC TRÒ CHUYỆN VỚI 1 NGƯỜI
// ★ FIX RACE CONDITION: dùng findOneAndUpdate + upsert
// ==========================================
exports.getOrCreateConversation = async (req, res) => {
  try {
    const userId = req.user.id;
    const { targetUserId } = req.body || {};

    if (!isObjectId(targetUserId)) return fail(res, 400, 'targetUserId không hợp lệ!');
    if (targetUserId === userId) return fail(res, 400, 'Không thể chat với chính mình!');

    const target = await User.findOne({ _id: targetUserId, isActive: true }).select('_id').lean();
    if (!target) return fail(res, 404, 'Người dùng không tồn tại!');

    // ★ Sắp xếp participants & dùng pairKey vô hướng để tránh lỗi MongoDB code 54 (NotSingleValueField) khi upsert với $all
    const sorted = [String(userId), String(targetUserId)].sort();
    const pairKey = `${sorted[0]}:${sorted[1]}`;

    let conversation = await Conversation.findOne({
      $or: [{ pairKey }, { participants: { $all: sorted, $size: 2 } }]
    }).select('_id pairKey').lean();

    if (!conversation) {
      conversation = await Conversation.findOneAndUpdate(
        { pairKey },
        {
          $setOnInsert: {
            pairKey,
            participants: sorted,
            unreadCount: { [userId]: 0, [targetUserId]: 0 }
          }
        },
        { upsert: true, returnDocument: 'after' }
      );
    } else if (!conversation.pairKey) {
      await Conversation.updateOne({ _id: conversation._id }, { $set: { pairKey } }, { timestamps: false });
    }

    const populated = await Conversation.findById(conversation._id)
      .populate({
        path: 'participants',
        select: 'name email role',
        populate: { path: 'role', select: 'name' }
      })
      .populate('lastMessage.sender', 'name')
      .lean();

    if (populated) {
      populated.participants = (populated.participants || []).filter(Boolean);
      for (const p of populated.participants) p.roleName = p.role?.name || 'Unknown';
      populated.myUnread = unreadOf(populated, userId);
    }

    res.json({ status: 'success', data: populated });
  } catch (error) {
    serverError(res, 'getOrCreateConversation', error);
  }
};

// ==========================================
// 3. LẤY TIN NHẮN (cursor pagination)
// ==========================================
exports.getMessages = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.params;
    const limit = toInt(req.query.limit, 50, 1, 100);

    let before = null;
    if (req.query.before !== undefined) {
      before = toDate(req.query.before);
      if (!before) return fail(res, 400, 'Tham số before không hợp lệ!');
    }

    const allowed = await Conversation.exists({ _id: conversationId, participants: userId });
    if (!allowed) return fail(res, 403, 'Bạn không thuộc cuộc trò chuyện này!');

    const query = { conversation: conversationId };
    if (before) query.createdAt = { $lt: before };

    const messages = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('sender', 'name email')
      .lean();

    messages.reverse();

    res.json({
      status: 'success',
      count: messages.length,
      data: messages,
      hasMore: messages.length === limit
    });
  } catch (error) {
    serverError(res, 'getMessages', error);
  }
};

// ==========================================
// 3.5. GỬI TIN NHẮN (REST)
// ==========================================
exports.sendMessage = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.params;
    const body = req.body || {};
    const type = body.type === undefined ? 'text' : body.type;
    const text = typeof body.text === 'string' ? body.text.trim() : '';

    if (!TYPES.includes(type)) return fail(res, 400, 'Loại tin nhắn không hợp lệ!');
    if (text.length > MAX_TEXT) return fail(res, 400, `Tin nhắn tối đa ${MAX_TEXT} ký tự!`);
    if (type === 'text' && !text) return fail(res, 400, 'Nội dung tin nhắn không được để trống!');

    let file;
    if (type !== 'text') {
      file = cleanFile(body.file);
      if (!file) return fail(res, 400, 'File đính kèm không hợp lệ!');
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: userId
    }).select('participants').lean();
    if (!conversation) return fail(res, 403, 'Không tìm thấy cuộc trò chuyện hoặc bạn không có quyền!');

    const doc = await Message.create({
      conversation: conversationId,
      sender: userId,
      text,
      type,
      file,
      readBy: [userId]
    });
    await doc.populate('sender', 'name email');
    const newMessage = doc.toObject();

    // Cập nhật nguyên tử — không race, không VersionError
    const recipientIds = conversation.participants.map(String).filter(p => p !== userId);
    const update = {
      $set: {
        lastMessage: {
          text: type === 'text' ? text : (file.originalName || `[${type}]`),
          sender: userId,
          timestamp: new Date(),
          type
        }
      }
    };
    if (recipientIds.length) {
      update.$inc = {};
      recipientIds.forEach(r => { update.$inc[`unreadCount.${r}`] = 1; });
    }
    const updated = await Conversation.findByIdAndUpdate(conversationId, update, { returnDocument: 'after' })
      .select('unreadCount')
      .lean();

    const io = req.app.get('io');
    if (io) {
      conversation.participants.forEach(pId => {
        io.to(`user:${pId.toString()}`).emit('chat:newMessage', {
          message: newMessage,
          conversationId
        });
      });
      recipientIds.forEach(r => {
        io.to(`user:${r}`).emit('chat:unreadUpdate', {
          conversationId,
          unread: unreadOf(updated, r) || 1
        });
      });
    }

    res.status(201).json({ status: 'success', data: newMessage });
  } catch (error) {
    serverError(res, 'sendMessage', error);
  }
};

// ==========================================
// 4. ĐÁNH DẤU ĐÃ ĐỌC
// ==========================================
exports.markAsRead = async (req, res) => {
  try {
    const userId = req.user.id;
    const { conversationId } = req.params;

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: userId
    }).select('participants').lean();
    if (!conversation) return fail(res, 403, 'Bạn không thuộc cuộc trò chuyện này!');

    await Message.updateMany(
      { conversation: conversationId, sender: { $ne: userId }, readBy: { $ne: userId } },
      { $addToSet: { readBy: userId } }
    );

    // timestamps:false → đọc tin không làm đảo thứ tự danh sách chat
    await Conversation.updateOne(
      { _id: conversationId },
      { $set: { [`unreadCount.${userId}`]: 0 } },
      { timestamps: false }
    );

    const io = req.app?.get?.('io');
    if (io) {
      io.to(`user:${userId}`).emit('chat:unreadUpdate', { conversationId, unreadCount: 0 });
      conversation.participants
        .map(String)
        .filter(p => p !== userId)
        .forEach(other => {
          io.to(`user:${other}`).emit('chat:seen', { conversationId, seenBy: userId });
        });
    }

    res.json({ status: 'success', message: 'Đã đánh dấu đã đọc' });
  } catch (error) {
    serverError(res, 'markAsRead', error);
  }
};

// ==========================================
// 5. DANH SÁCH NGƯỜI DÙNG CÓ THỂ CHAT
// ==========================================
exports.getChatUsers = async (req, res) => {
  try {
    const callerRole = req.user?.roleName || (req.user?.role ? await getRoleName(req.user.role) : null);
    const filter = { _id: { $ne: req.user.id }, isActive: true };
    let selectFields = 'name email role';

    // Guest chỉ nhìn thấy danh sách Admin hỗ trợ (ẩn email cá nhân của nhân sự/tài xế)
    if (callerRole === 'Guest') {
      const adminRole = await Role.findOne({ name: 'Admin' }).select('_id').lean();
      if (!adminRole) return res.json({ status: 'success', data: [] });
      filter.role = adminRole._id;
      selectFields = 'name role';
    }

    const users = await User.find(filter)
      .populate('role', 'name')
      .select(selectFields)
      .sort({ name: 1 })
      .lean();

    res.json({
      status: 'success',
      data: users.map(u => ({ ...u, roleName: u.role?.name || 'Unknown' }))
    });
  } catch (error) {
    serverError(res, 'getChatUsers', error);
  }
};

// ==========================================
// 6. TỔNG TIN CHƯA ĐỌC (badge)
// ==========================================
exports.getTotalUnread = async (req, res) => {
  try {
    const userId = req.user.id;
    const conversations = await Conversation.find({ participants: userId })
      .select('unreadCount')
      .lean();

    const total = conversations.reduce((sum, c) => sum + unreadOf(c, userId), 0);
    res.json({ status: 'success', unread: total });
  } catch (error) {
    serverError(res, 'getTotalUnread', error);
  }
};
