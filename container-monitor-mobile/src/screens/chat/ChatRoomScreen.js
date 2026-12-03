// src/screens/chat/ChatRoomScreen.js
import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import {
  Text,
  View,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  Linking,
} from 'react-native';
import { useHeaderHeight } from '@react-navigation/elements';
import { Ionicons } from '@expo/vector-icons';
import { chatApi } from '../../api/chatApi';
import { CONFIG } from '../../config';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { chatRoomStyles as styles } from '../../styles/chatStyles';

// Web (AppShell) nghe 'chat:newMessage'; giữ thêm 'newMessage' cho tương thích
const MSG_EVENTS = ['chat:newMessage', 'newMessage'];

// Thêm tin vào danh sách nếu chưa có (tránh hiện 2 lần: vừa nhận REST vừa nhận socket)
const mergeMsg = (list, msg) => (msg?._id && list.some((m) => m._id === msg._id) ? list : [...list, msg]);

const fmtClock = (iso) => {
  const t = new Date(iso);
  if (isNaN(t)) return '';
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
};

const resolveFileUrl = (u) => {
  if (typeof u !== 'string') return '';
  if (/^https:\/\//i.test(u)) return u;
  if (/^\/(api\/)?uploads\//.test(u)) return `${CONFIG.BASE_URL}${u}`;
  return '';
};

const Bubble = memo(function Bubble({ item, me }) {
  const displayBody = item.text ?? item.content ?? '';
  const mediaUrl = resolveFileUrl(item.file?.url);

  return (
    <View style={[styles.msgRow, me ? styles.msgRowMe : styles.msgRowOther]}>
      {!me && <Text style={styles.senderName}>{item.sender?.name || 'Người gửi'}</Text>}
      <View style={[styles.bubble, me ? styles.bubbleMe : styles.bubbleOther, item.pending && styles.bubblePending]}>
        {!!displayBody && <Text style={styles.bubbleText}>{displayBody}</Text>}
        {item.type === 'image' && !!mediaUrl && (
          <TouchableOpacity onPress={() => Linking.openURL(mediaUrl).catch(() => {})} activeOpacity={0.8}>
            <Image
              source={{ uri: mediaUrl }}
              style={{ width: 200, height: 150, borderRadius: 10, marginTop: displayBody ? 6 : 0 }}
              resizeMode="cover"
            />
          </TouchableOpacity>
        )}
        {item.type === 'file' && !!mediaUrl && (
          <TouchableOpacity
            onPress={() => Linking.openURL(mediaUrl).catch(() => {})}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: displayBody ? 6 : 0 }}
            activeOpacity={0.7}
          >
            <Ionicons name="document-attach-outline" size={16} color="#e0f2fe" />
            <Text style={[styles.bubbleText, { textDecorationLine: 'underline', flexShrink: 1 }]}>
              {item.file?.originalName || 'Tệp đính kèm'}
            </Text>
          </TouchableOpacity>
        )}
        <Text style={[styles.bubbleTime, !me && styles.bubbleTimeOther]}>
          {item.pending ? 'Đang gửi...' : fmtClock(item.createdAt)}
        </Text>
      </View>
    </View>
  );
});

export default function ChatRoomScreen({ route }) {
  const { conversationId, otherUser } = route.params || {};
  const { user } = useAuth();
  const { socket } = useSocket();
  const headerHeight = useHeaderHeight();

  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [sendError, setSendError] = useState(null);
  const flatListRef = useRef(null);

  // Lấy tin nhắn cũ
  const fetchMessages = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await chatApi.getMessages(conversationId);
      const msgs = Array.isArray(res.data) ? [...res.data] : [];
      msgs.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)); // cũ → mới
      setMessages(msgs);
      chatApi.markAsRead(conversationId).catch(() => {});
    } catch (e) {
      setLoadError(e.message || 'Không tải được tin nhắn');
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => { fetchMessages(); }, [fetchMessages]);

  // Tin nhắn mới qua Socket.IO + join/leave room hội thoại
  useEffect(() => {
    if (!socket || !conversationId) return undefined;

    const joinRoom = () => socket.emit('chat:joinConversation', conversationId);
    joinRoom();
    socket.on('connect', joinRoom);

    const handleNewMessage = (payload) => {
      const msg = payload?.message || payload;
      const convId = msg?.conversationId ?? msg?.conversation?._id ?? msg?.conversation ?? payload?.conversationId;
      if (!msg || String(convId) !== String(conversationId)) return;
      setMessages((prev) => mergeMsg(prev, msg));
      chatApi.markAsRead(conversationId).catch(() => {});
    };

    MSG_EVENTS.forEach((e) => socket.on(e, handleNewMessage));
    return () => {
      socket.off('connect', joinRoom);
      socket.emit('chat:leaveConversation', conversationId);
      MSG_EVENTS.forEach((e) => socket.off(e, handleNewMessage));
    };
  }, [socket, conversationId]);

  const handleSend = async () => {
    const content = text.trim();
    if (!content) return;

    // Hiện tin ngay (mờ) trong lúc chờ server
    const tempId = `tmp-${Date.now()}`;
    setSendError(null);
    setText('');
    setMessages((prev) => [
      ...prev,
      { _id: tempId, text: content, pending: true, createdAt: new Date().toISOString(), sender: { _id: user?.id, name: user?.name } },
    ]);

    try {
      const res = await chatApi.sendMessage(conversationId, content);
      // Thay tin tạm bằng tin thật (socket có thể đã đưa tin thật vào trước → mergeMsg chống trùng)
      setMessages((prev) => (res.data ? mergeMsg(prev.filter((m) => m._id !== tempId), res.data) : prev.filter((m) => m._id !== tempId)));
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      setText(content); // trả lại nội dung để gửi lại
      setSendError(e.message || 'Gửi tin nhắn thất bại');
    }
  };

  const renderMessage = useCallback(
    ({ item }) => {
      const senderId = item.sender?._id || item.sender;
      return <Bubble item={item} me={String(senderId) === String(user?.id)} />;
    },
    [user?.id]
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#38bdf8" />
      </View>
    );
  }

  if (loadError && messages.length === 0) {
    return (
      <View style={styles.center}>
        <Ionicons name="cloud-offline-outline" size={48} color="#475569" />
        <Text style={styles.emptyText}>{loadError}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); fetchMessages(); }}>
          <Ionicons name="refresh" size={16} color="#fff" />
          <Text style={styles.retryText}> Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={headerHeight}
    >
      <FlatList
        ref={flatListRef}
        data={messages}
        keyExtractor={(item) => item._id}
        renderItem={renderMessage}
        contentContainerStyle={styles.messageList}
        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: false })}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyChat}>
            <Ionicons name="chatbubble-ellipses-outline" size={48} color="#334155" />
            <Text style={styles.emptyText}>Bắt đầu cuộc trò chuyện với {otherUser?.name || 'đồng nghiệp'}</Text>
          </View>
        }
      />

      {!!sendError && (
        <View style={styles.errorBar}>
          <Text style={styles.errorBarText}>{sendError}</Text>
        </View>
      )}

      {/* Thanh nhập tin nhắn */}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.textInput}
          placeholder="Nhập tin nhắn..."
          placeholderTextColor="#475569"
          value={text}
          onChangeText={(t) => { setText(t); if (sendError) setSendError(null); }}
          multiline
          maxLength={5000}
        />
        <TouchableOpacity
          style={[styles.sendBtn, !text.trim() && styles.sendBtnDisabled]}
          onPress={handleSend}
          disabled={!text.trim()}
          activeOpacity={0.7}
          accessibilityLabel="Gửi"
        >
          <Ionicons name="send" size={18} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}