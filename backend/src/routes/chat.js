// File: src/routes/chat.js
// Router cho tính năng Chat / Nhắn tin
const express = require('express');
const router = express.Router();
const chatCtrl = require('../controllers/chatCtrl');
const { verifyToken } = require('../middlewares/auth');
const { isObjectId } = require('../utils/validate');

router.use(verifyToken);

// Validate :conversationId một lần cho mọi route
router.param('conversationId', (req, res, next, id) => {
  if (!isObjectId(id)) {
    return res.status(400).json({ status: 'error', message: 'conversationId không hợp lệ!' });
  }
  next();
});

router.get('/users', chatCtrl.getChatUsers);
router.get('/conversations', chatCtrl.getMyConversations);
router.post('/conversations', chatCtrl.getOrCreateConversation);
router.get('/conversations/:conversationId/messages', chatCtrl.getMessages);
router.post('/conversations/:conversationId/messages', chatCtrl.sendMessage);
router.put('/conversations/:conversationId/read', chatCtrl.markAsRead);
router.get('/unread', chatCtrl.getTotalUnread);

module.exports = router;
