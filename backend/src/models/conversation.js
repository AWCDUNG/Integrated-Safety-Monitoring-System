// File: src/models/conversation.js
// Model quản lý cuộc trò chuyện 1-1 giữa 2 người dùng
const mongoose = require('mongoose');
require('./user');

const conversationSchema = new mongoose.Schema({
  // Khóa định danh cặp hội thoại 1-1 chuẩn hóa ("<smallerId>:<largerId>") giúp upsert nguyên tử không đụng lỗi mảng $all của MongoDB
  pairKey: {
    type: String,
    trim: true,
  },

  // Đúng 2 người, khác nhau (được sắp xếp thứ tự trước khi tạo tại chatCtrl)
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
  timestamps: true
});

// Khóa duy nhất theo cặp 2 người dùng (sparse để tương thích ngược với dữ liệu cũ chưa có pairKey)
conversationSchema.index({ pairKey: 1 }, { unique: true, sparse: true });
// Compound multikey index phục vụ cả tìm hội thoại theo thành viên lẫn sắp xếp tin mới nhất
conversationSchema.index({ participants: 1, updatedAt: -1 });

module.exports = mongoose.model('Conversation', conversationSchema);
