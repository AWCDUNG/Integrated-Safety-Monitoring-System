// File: src/services/socketHandlers.js
// ★ Socket.IO handlers + Đồng bộ danh sách online qua Redis (sẵn sàng horizontal scale)

const { verifyJwt } = require('../utils/jwt');
const { isObjectId, cleanFile } = require('../utils/validate');
const { getUserState, getRoleName } = require('../middlewares/auth');
const { getClient, isReady } = require('../config/redis');
const { createModuleLogger } = require('../utils/logger');
const { setSocketConnections, setOnlineUsersCount } = require('./metrics');
const Conversation = require('../models/conversation');
const Message = require('../models/message');
const Container = require('../models/container');

const log = createModuleLogger('socketHandlers');

const MAX_TEXT_LENGTH = 5000;
const MESSAGE_TYPES = ['text', 'image', 'file'];
const FLEET_VIEW_ROLES = ['Admin', 'Guest'];
const ONLINE_USERS_SET = 'socket:online_users';
const ONLINE_SOCKET_TTL = 86400;
const userSocketsKey = (userId) => `socket:online:${userId}`;

// Fallback in-memory + theo dõi socket thuộc tiến trình hiện tại: userId -> Set<socketId>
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
    log.error({ err: err.message, userId }, 'socket_emit_presence_error');
  }
};

async function markSocketOnline(userId, socketId) {
  let set = onlineUsers.get(userId);
  if (!set) {
    set = new Set();
    onlineUsers.set(userId, set);
  }
  set.add(socketId);

  const client = getClient();
  if (client && isReady()) {
    try {
      const key = userSocketsKey(userId);
      await client.sAdd(key, socketId);
      await client.expire(key, ONLINE_SOCKET_TTL);
      await client.sAdd(ONLINE_USERS_SET, userId);
      const total = await client.sCard(key);
      return total === 1;
    } catch (err) {
      log.warn({ err: err.message, userId }, 'redis_mark_online_fallback');
    }
  }
  return set.size === 1;
}

async function markSocketOffline(userId, socketId) {
  const set = onlineUsers.get(userId);
  let becameOfflineLocal = false;
  if (set) {
    set.delete(socketId);
    if (set.size === 0) {
      onlineUsers.delete(userId);
      becameOfflineLocal = true;
    }
  }

  const client = getClient();
  if (client && isReady()) {
    try {
      const key = userSocketsKey(userId);
      await client.sRem(key, socketId);
      const remaining = await client.sCard(key);
      if (remaining <= 0) {
        await client.sRem(ONLINE_USERS_SET, userId);
        return true;
      }
      return false;
    } catch (err) {
      log.warn({ err: err.message, userId }, 'redis_mark_offline_fallback');
    }
  }
  return becameOfflineLocal;
}

async function getOnlineUserIds() {
  const set = new Set(onlineUsers.keys());
  const client = getClient();
  if (client && isReady()) {
    try {
      const members = await client.sMembers(ONLINE_USERS_SET);
      const staleIds = [];
      await Promise.all(
        members.map(async (rawId) => {
          const id = String(rawId);
          if (set.has(id)) return;
          const activeSockets = await client.sCard(userSocketsKey(id));
          if (activeSockets > 0) set.add(id);
          else staleIds.push(id);
        })
      );
      if (staleIds.length > 0) {
        await client.sRem(ONLINE_USERS_SET, staleIds).catch(() => {});
      }
    } catch (err) {
      log.warn({ err: err.message }, 'redis_get_online_users_fallback');
    }
  }
  return set;
}

async function isUserOnline(userId) {
  const uid = String(userId);
  if (onlineUsers.has(uid)) return true;
  const client = getClient();
  if (client && isReady()) {
    try {
      return (await client.sCard(userSocketsKey(uid))) > 0;
    } catch (err) {
      log.warn({ err: err.message, userId: uid }, 'redis_is_user_online_fallback');
    }
  }
  return false;
}

async function cleanupInstancePresence() {
  const client = getClient();
  if (!client || !isReady()) {
    onlineUsers.clear();
    return;
  }
  for (const [uid, sockets] of onlineUsers.entries()) {
    try {
      const key = userSocketsKey(uid);
      if (sockets.size > 0) {
        await client.sRem(key, [...sockets]);
      }
      const remaining = await client.sCard(key);
      if (remaining <= 0) {
        await client.sRem(ONLINE_USERS_SET, uid);
      }
    } catch (err) {
      log.warn({ err: err.message, userId: uid }, 'redis_cleanup_presence_error');
    }
  }
  onlineUsers.clear();
}

function updateSocketMetrics(io) {
  setSocketConnections(io?.engine?.clientsCount || 0);
  getOnlineUserIds()
    .then((ids) => setOnlineUsersCount(ids.size))
    .catch(() => {});
}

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
    if (Number(decoded.tv || 0) < Number(state.v || 0)) return next(new Error('TOKEN_INVALID'));
    if (!state.r) return next(new Error('NO_ROLE'));

    socket.userId = String(decoded.id);
    socket.roleName = await getRoleName(state.r);
    if (!socket.roleName) return next(new Error('NO_ROLE'));
    next();
  } catch (err) {
    log.error({ err: err.message }, 'socket_auth_error');
    next(new Error('AUTH_ERROR'));
  }
};

const onConnection = (io) => async (socket) => {
  const userId = socket.userId;
  socket.allowSend = createSocketLimiter(20, 10000);
  let hasDisconnected = false;

  log.info({ socketId: socket.id, userId, role: socket.roleName }, 'socket_connected');

  // Đăng ký listener trước các lệnh await để không bỏ sót disconnect xảy ra sớm
  socket.on('disconnect', async () => {
    hasDisconnected = true;
    log.info({ socketId: socket.id, userId }, 'socket_disconnected');
    const becameOffline = await markSocketOffline(userId, socket.id);
    updateSocketMetrics(io);
    if (becameOffline) emitPresence(io, userId, false);
  });

  // ===== Room cá nhân =====
  socket.join(`user:${userId}`);

  // ===== Room dữ liệu thiết bị =====
  try {
    if (FLEET_VIEW_ROLES.includes(socket.roleName)) {
      socket.join('devices:all');
    } else if (socket.roleName === 'Driver') {
      const c = await Container.findOne({ assignedDriver: userId }).select('deviceId').lean();
      if (!hasDisconnected && c && c.deviceId) socket.join(`device:${c.deviceId}`);
    }
  } catch (err) {
    log.error({ err: err.message, userId }, 'socket_join_device_rooms_error');
  }

  if (hasDisconnected) {
    await markSocketOffline(userId, socket.id);
    updateSocketMetrics(io);
    return;
  }

  // ===== Online (Redis + local) =====
  const becameOnline = await markSocketOnline(userId, socket.id);
  if (hasDisconnected) {
    await markSocketOffline(userId, socket.id);
    updateSocketMetrics(io);
    return;
  }
  updateSocketMetrics(io);
  if (becameOnline) emitPresence(io, userId, true);

  socket.on('chat:join', () => {}); // tương thích client cũ

  // ===== Gửi tin nhắn =====
  socket.on('chat:send', async (data = {}, ack) => {
    const reply = typeof ack === 'function' ? ack : () => {};
    try {
      if (!data || typeof data !== 'object') return reply({ ok: false, error: 'INVALID_PAYLOAD' });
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

      log.debug({ conversationId, userId }, 'chat_message_saved');

      conversation.participants.forEach(pId => {
        io.to(`user:${pId.toString()}`).emit('chat:newMessage', { message: newMessage, conversationId });
      });

      recipientIds.forEach(r => {
        const unread = (updated && updated.unreadCount && updated.unreadCount[r]) || 1;
        io.to(`user:${r}`).emit('chat:unreadUpdate', { conversationId, unread });
      });

      reply({ ok: true, messageId: newMessage._id });
    } catch (err) {
      log.error({ err, userId }, 'chat_send_error');
      reply({ ok: false, error: 'SERVER_ERROR' });
    }
  });

  socket.on('chat:joinConversation', async (conversationId) => {
    try {
      if (!isObjectId(conversationId)) return;
      const ok = await Conversation.exists({ _id: conversationId, participants: userId });
      if (ok) socket.join(`conv:${conversationId}`);
    } catch (err) {
      log.error({ err: err.message, conversationId }, 'chat_join_conversation_error');
    }
  });

  socket.on('chat:leaveConversation', (conversationId) => {
    if (typeof conversationId === 'string') socket.leave(`conv:${conversationId}`);
  });

  socket.on('chat:typing', (payload) => {
    try {
      if (!payload || typeof payload !== 'object') return;
      const { conversationId, isTyping } = payload;
      if (typeof conversationId !== 'string' || !isObjectId(conversationId)) return;
      if (!socket.rooms.has(`conv:${conversationId}`)) return;
      socket.broadcast.to(`conv:${conversationId}`).emit('chat:typing', {
        conversationId, userId, isTyping: !!isTyping
      });
    } catch (err) {
      log.warn({ err: err.message, userId }, 'chat_typing_error');
    }
  });

  socket.on('chat:getOnlineUsers', async () => {
    try {
      const [contacts, onlineSet] = await Promise.all([
        getContactIds(userId),
        getOnlineUserIds(),
      ]);
      socket.emit('chat:onlineList', contacts.filter(id => onlineSet.has(id)));
    } catch (err) {
      log.error({ err: err.message, userId }, 'chat_get_online_users_error');
    }
  });
};

// ★ Entry point: gắn middleware + handlers vào io instance
function setupSocket(io) {
  io.use(authMiddleware);
  io.on('connection', onConnection(io));
}

module.exports = {
  setupSocket,
  onlineUsers,
  getOnlineUserIds,
  isUserOnline,
  markSocketOnline,
  markSocketOffline,
  cleanupInstancePresence,
};
