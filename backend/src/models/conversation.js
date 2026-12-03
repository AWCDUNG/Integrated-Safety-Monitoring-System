// File: src/models/conversation.js
// Model quản lý cuộc trò chuyện 1-1 giữa 2 người dùng
const mongoose = require('mongoose');
require('./user');

const conversationSchema = new mongoose.Schema({
  // Đúng 2 người, khác nhau
  participants: {
    type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    validate: {
      validator: (v) => v.length === 2 && String(v[0]) !== String(v[1]),
      message: 'Cuộc trò chuyện phải có đúng 2 người khác nhau'
    }
  },

  lastMessage: {
    text: { type: String, default: '' },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    timestamp: { type: Date, default: Date.now },
    type: { type: String, default: 'text' } // text | image | file
  },

  // Số tin chưa đọc theo từng user: { userId: number }
  unreadCount: { type: Map, of: Number, default: {} }
}, {
  timestamps: true // tự quản lý createdAt / updatedAt
});

conversationSchema.index({ participants: 1 });
conversationSchema.index({ updatedAt: -1 });

// ★ Chống tạo duplicate conversation giữa 2 người
// participants luôn được sắp xếp trước khi lưu (xem chatCtrl.getOrCreateConversation)
conversationSchema.index(
  { participants: 1 },
  { unique: true, partialFilterExpression: { 'participants.1': { $exists: true } } }
);

module.exports = mongoose.model('Conversation', conversationSchema);
