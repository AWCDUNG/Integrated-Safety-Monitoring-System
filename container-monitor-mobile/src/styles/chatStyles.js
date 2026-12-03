// src/styles/chatStyles.js
import { StyleSheet } from 'react-native';
import { COLORS } from './common';

// ==========================================
// ChatListScreen
// ==========================================
export const chatListStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  center: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: { color: COLORS.textSecondary, marginTop: 12, fontSize: 13 },
  list: { padding: 12, paddingBottom: 90, flexGrow: 1 },

  // Card cuộc trò chuyện
  chatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bgCard,
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  avatarText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  chatContent: { flex: 1 },
  chatName: { color: COLORS.textPrimary, fontSize: 15, fontWeight: '600' },
  chatLastMsg: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },
  chatLastMsgUnread: { color: '#e2e8f0', fontWeight: '600' },
  chatMeta: { alignItems: 'flex-end', gap: 4, marginLeft: 8 },
  chatTime: { color: COLORS.textMuted, fontSize: 10 },
  unreadBadge: {
    backgroundColor: COLORS.accent,
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  unreadText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },

  // Nút tin nhắn mới
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0284c7',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },

  // Chọn người nhắn mới (modal)
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: COLORS.bgPrimary,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: '70%',
    minHeight: 220,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: 'bold' },
  modalError: { color: '#fca5a5', fontSize: 12, marginBottom: 8 },
  modalEmpty: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center', marginVertical: 30 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  userAvatar: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },

  // Empty / error state
  emptyContainer: { alignItems: 'center', marginTop: 80 },
  emptyTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: 'bold', marginTop: 12 },
  emptySub: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center', paddingHorizontal: 40 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0284c7',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 20,
  },
  retryText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});

// ==========================================
// ChatRoomScreen
// ==========================================
export const chatRoomStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  center: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },

  // Messages list
  messageList: { padding: 12, paddingBottom: 4, flexGrow: 1 },
  emptyChat: { alignItems: 'center', marginTop: 80 },
  emptyText: { color: '#64748b', marginTop: 12, fontSize: 13, textAlign: 'center' },

  // Bong bóng tin nhắn
  msgRow: { marginBottom: 8 },
  msgRowMe: { alignItems: 'flex-end' },
  msgRowOther: { alignItems: 'flex-start' },
  senderName: { color: COLORS.textMuted, fontSize: 10, marginBottom: 2, marginHorizontal: 4 },
  bubble: { maxWidth: '78%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16 },
  bubbleMe: { backgroundColor: COLORS.accentDark, borderBottomRightRadius: 4 },
  bubbleOther: {
    backgroundColor: COLORS.bgCard,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubblePending: { opacity: 0.6 },
  bubbleText: { color: COLORS.textPrimary, fontSize: 14, lineHeight: 20 },
  bubbleTime: { color: 'rgba(255,255,255,0.5)', fontSize: 9, textAlign: 'right', marginTop: 4 },
  bubbleTimeOther: { color: COLORS.textMuted },

  // Báo lỗi gửi tin
  errorBar: { backgroundColor: 'rgba(239, 68, 68, 0.15)', paddingHorizontal: 14, paddingVertical: 6 },
  errorBarText: { color: '#fca5a5', fontSize: 12 },

  // Thanh nhập tin nhắn
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    paddingHorizontal: 12,
    backgroundColor: COLORS.bgCard,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 8,
  },
  textInput: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: COLORS.textPrimary,
    fontSize: 14,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.accentDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendBtnDisabled: { opacity: 0.4 },

  // Lỗi tải
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0284c7',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 20,
  },
  retryText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});