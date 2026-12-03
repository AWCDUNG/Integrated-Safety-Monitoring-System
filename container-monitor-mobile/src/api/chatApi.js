// src/api/chatApi.js
import client from './client';

export const chatApi = {
  // GET /api/chat/users → Danh sách user có thể chat
  getChatUsers: () => client.get('/chat/users'),

  // GET /api/chat/conversations → Danh sách cuộc trò chuyện của tôi
  getMyConversations: () => client.get('/chat/conversations'),

  // POST /api/chat/conversations → Tạo hoặc lấy cuộc trò chuyện với 1 người
  getOrCreateConversation: (targetUserId) =>
    client.post('/chat/conversations', { targetUserId }),

  // GET /api/chat/conversations/:id/messages → Lấy tin nhắn (phân trang)
  getMessages: (conversationId, params = {}) =>
    client.get(`/chat/conversations/${conversationId}/messages`, { params }),

  // POST /api/chat/conversations/:id/messages → Gửi tin nhắn
  sendMessage: (conversationId, text, type = 'text') =>
    client.post(`/chat/conversations/${conversationId}/messages`, { text, type }),

  // PUT /api/chat/conversations/:id/read → Đánh dấu đã đọc
  markAsRead: (conversationId) =>
    client.put(`/chat/conversations/${conversationId}/read`),

  // GET /api/chat/unread → Tổng tin nhắn chưa đọc
  getTotalUnread: () => client.get('/chat/unread'),
};
