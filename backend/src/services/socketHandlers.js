// File: src/services/socketHandlers.js
// ★ Socket.IO handlers — tách từ server.js để dễ bảo trì

const { verifyJwt } = require('../utils/jwt');
const { isObjectId, cleanFile } = require('../utils/validate');
const { getUserState, getRoleName } = require('../middlewares/auth');
const Conversation = require('../models/conversation');
const Message = require('../models/message');
const Container = require('../models/container');

const MAX_TEXT_LENGTH = 5000;
const MESSAGE_TYPES = ['text', 'image', 'file'];
const FLEET_VIEW_ROLES = ['Admin', 'Guest'];

// userId -> Set<socketId>
const onlineUsers = new Map();

const createSocketLimiter = (max, windowMs) => {
  let count = 0;
  let resetAt = Date.now() + windowMs;
  return () => {
    const now = Date.now();
    if (now > resetAt) { count = 0; resetAt = now + windowMs; }
    return ++count <= max;
  };
};

const getContactIds = async (userId) => {
  const convs = await Conversation.find({ participants: userId }).select('participants').lean();
  const ids = new Set();
  convs.forEach(c => c.participants.forEach(p => {
    const s = p.toString();
    if (s !== userId) ids.add(s);
  }));
  return [...ids];
};

const emitPresence = async (io, userId, online) => {
  try {
    const contacts = await getContactIds(userId);
    contacts.forEach(id => io.to(`user:${id}`).emit('chat:online', { userId, online }));
  } catch (err) {
    console.error('[Chat - presence]', err.message);
  }
};

// ★ Xác thực JWT + user còn hoạt động + có role, ngay lúc handshake
const authMiddleware = async (socket, next) => {
  try {
    const token =
      (socket.handshake.auth && socket.handshake.auth.token) ||
      (socket.handshake.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return next(new Error('NO_TOKEN'));

    let decoded;
    try {
      decoded = verifyJwt(token);
    } catch (err) {
      return next(new Error(err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID'));
    }

    const state = await getUserState(decoded.id);
    if (!state) return next(new Error('USER_NOT_FOUND'));
    if (!state.a) return next(new Error('ACCOUNT_DISABLED'));
    if (!state.r) return next(new Error('NO_ROLE'));

    socket.userId = String(decoded.id);
    socket.roleName = await getRoleName(state.r);
    if (!socket.roleName) return next(new Error('NO_ROLE'));
    next();
  } catch (err) {
    console.error('[Socket.IO - auth]', err.message);
    next(new Error('AUTH_ERROR'));
  }
};

const onConnection = (io) => async (socket) => {
  const userId = socket.userId;
  socket.allowSend = createSocketLimiter(20, 10000);

  console.log(`[Socket.IO] ✅ ${socket.id} (user ${userId}, ${socket.roleName})`);

  // ===== Room cá nhân =====
  socket.join(`user:${userId}`);

  // ===== Room dữ liệu thiết bị =====
  try {
    if (FLEET_VIEW_ROLES.includes(socket.roleName)) {
      socket.join('devices:all');
    } else if (socket.roleName === 'Driver') {
      const c = await Container.findOne({ assignedDriver: userId }).select('deviceId').lean();
      if (c && c.deviceId) socket.join(`device:${c.deviceId}`);
    }
  } catch (err) {
    console.error('[Socket.IO - device rooms]', err.message);
  }

  // ===== Online =====
  let sockets = onlineUsers.get(userId);
  if (!sockets) { sockets = new Set(); onlineUsers.set(userId, sockets); }
  sockets.add(socket.id);
  if (sockets.size === 1) emitPresence(io, userId, true);

  socket.on('chat:join', () => {}); // tương thích client cũ

  // ===== Gửi tin nhắn =====
  socket.on('chat:send', async (data = {}, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      if (!socket.allowSend()) return reply({ ok: false, error: 'RATE_LIMITED' });

      const { conversationId } = data;
      const type = data.type === undefined ? 'text' : data.type;
      const text = typeof data.text === 'string' ? data.text.trim() : '';

      if (!isObjectId(conversationId)) return reply({ ok: false, error: 'INVALID_CONVERSATION' });
      if (!MESSAGE_TYPES.includes(type)) return reply({ ok: false, error: 'INVALID_TYPE' });
      if (text.length > MAX_TEXT_LENGTH) return reply({ ok: false, error: 'TEXT_TOO_LONG' });
      if (type === 'text' && !text) return reply({ ok: false, error: 'EMPTY_MESSAGE' });

      let file;
      if (type !== 'text') {
        file = cleanFile(data.file);
        if (!file) return reply({ ok: false, error: 'INVALID_FILE' });
      }

      const conversation = await Conversation.findOne({ _id: conversationId, participants: userId })
        .select('participants').lean();
      if (!conversation) return reply({ ok: false, error: 'FORBIDDEN' });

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
        .select('unreadCount').lean();

      console.log(`[Chat] 💾 ${conversationId} từ ${userId}`);

      conversation.participants.forEach(pId => {
        io.to(`user:${pId.toString()}`).emit('chat:newMessage', { message: newMessage, conversationId });
      });

      recipientIds.forEach(r => {
        const unread = (updated && updated.unreadCount && updated.unreadCount[r]) || 1;
        io.to(`user:${r}`).emit('chat:unreadUpdate', { conversationId, unread });
      });

      reply({ ok: true, messageId: newMessage._id });
    } catch (err) {
      console.error('[Chat - send error]', err);
      reply({ ok: false, error: 'SERVER_ERROR' });
    }
  });

  socket.on('chat:joinConversation', async (conversationId) => {
    try {
      if (!isObjectId(conversationId)) return;
      const ok = await Conversation.exists({ _id: conversationId, participants: userId });
      if (ok) socket.join(`conv:${conversationId}`);
    } catch (err) {
      console.error('[Chat - joinConversation]', err.message);
    }
  });

  socket.on('chat:leaveConversation', (conversationId) => {
    if (typeof conversationId === 'string') socket.leave(`conv:${conversationId}`);
  });

  socket.on('chat:typing', ({ conversationId, isTyping } = {}) => {
    if (typeof conversationId !== 'string') return;
    if (!socket.rooms.has(`conv:${conversationId}`)) return;
    socket.broadcast.to(`conv:${conversationId}`).emit('chat:typing', {
      conversationId, userId, isTyping: !!isTyping
    });
  });

  socket.on('chat:getOnlineUsers', async () => {
    try {
      const contacts = await getContactIds(userId);
      socket.emit('chat:onlineList', contacts.filter(id => onlineUsers.has(id)));
    } catch (err) {
      console.error('[Chat - getOnlineUsers]', err.message);
    }
  });

  socket.on('disconnect', () => {
    console.log(`[Socket.IO] ❌ ${socket.id}`);
    const set = onlineUsers.get(userId);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) {
        onlineUsers.delete(userId);
        emitPresence(io, userId, false);
      }
    }
  });
};

// ★ Entry point: gắn middleware + handlers vào io instance
function setupSocket(io) {
  io.use(authMiddleware);
  io.on('connection', onConnection(io));
}

module.exports = { setupSocket, onlineUsers };
