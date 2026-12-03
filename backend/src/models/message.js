// File: src/models/message.js
// Model tin nhắn — Hỗ trợ text, emoji, file/hình ảnh
// ★ TTL Index: Tin nhắn tự xóa sau 30 ngày
const mongoose = require('mongoose');
require('./user'); // Đảm bảo model User luôn được đăng ký

const messageSchema = new mongoose.Schema({
  // Thuộc cuộc trò chuyện nào
  conversation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true,
    index: true
  },

  // Người gửi
  sender: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  // Nội dung tin nhắn
  text: { type: String, default: '' },

  // Loại tin nhắn: text | image | file
  type: {
    type: String,
    enum: ['text', 'image', 'file'],
    default: 'text'
  },

  // Thông tin file đính kèm (nếu type = image hoặc file)
  file: {
    originalName: { type: String },  // Tên file gốc
    url: { type: String },           // Đường dẫn file trên server
    size: { type: Number },          // Kích thước (bytes)
    mimeType: { type: String }       // Loại MIME (image/png, application/pdf...)
  },

  // Trạng thái đã đọc — Map<userId, boolean>
  readBy: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],

  // Thời gian tạo — dùng cho TTL tự xóa
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 2592000 // ★ 30 ngày = 30 * 24 * 60 * 60 = 2,592,000 giây
  }
});

// Index để phân trang tin nhắn nhanh
messageSchema.index({ conversation: 1, createdAt: -1 });

module.exports = mongoose.model('Message', messageSchema);
