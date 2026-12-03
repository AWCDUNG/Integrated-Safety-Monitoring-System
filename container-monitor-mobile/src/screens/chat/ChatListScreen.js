// src/screens/chat/ChatListScreen.js
import React, { useState, useEffect, useCallback, useMemo, memo } from 'react';
import {
  Text,
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { chatApi } from '../../api/chatApi';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { chatListStyles as styles } from '../../styles/chatStyles';

const AVATAR_COLORS = ['#0284c7', '#7c3aed', '#db2777', '#059669', '#d97706', '#dc2626'];
// Web (AppShell) nghe 'chat:newMessage' / 'chat:unreadUpdate'; giữ thêm 'newMessage' cho tương thích
const CHAT_EVENTS = ['chat:newMessage', 'chat:unreadUpdate', 'newMessage'];

const avatarColor = (name) => AVATAR_COLORS[((name || '?').charCodeAt(0) || 0) % AVATAR_COLORS.length];

const convTime = (c) => new Date(c.lastMessage?.timestamp || c.lastMessage?.createdAt || c.updatedAt || 0).getTime() || 0;

const fmtListTime = (iso) => {
  const t = new Date(iso);
  if (isNaN(t)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return t.toDateString() === new Date().toDateString()
    ? `${p(t.getHours())}:${p(t.getMinutes())}`
    : `${p(t.getDate())}/${p(t.getMonth() + 1)}`;
};

const ChatItem = memo(function ChatItem({ conv, meId, onPress }) {
  const participants = conv.participants || [];
  const other = participants.find((p) => String(p._id) !== String(meId)) || participants[0] || {};
  const lastMsg = conv.lastMessage;
  const unread =
    typeof conv.myUnread === 'number'
      ? conv.myUnread
      : typeof conv.unreadCount === 'number'
      ? conv.unreadCount
      : conv.unreadCount?.[meId] || 0;
  const lastText = lastMsg?.text || lastMsg?.content || 'Bắt đầu cuộc trò chuyện...';
  const lastTime = lastMsg?.timestamp || lastMsg?.createdAt;

  return (
    <TouchableOpacity style={styles.chatItem} onPress={() => onPress(conv, other)} activeOpacity={0.7}>
      <View style={[styles.avatar, { backgroundColor: avatarColor(other.name) }]}>
        <Text style={styles.avatarText}>{other.name ? other.name.charAt(0).toUpperCase() : '?'}</Text>
      </View>
      <View style={styles.chatContent}>
        <Text style={styles.chatName} numberOfLines={1}>{other.name || 'Người dùng'}</Text>
        <Text style={[styles.chatLastMsg, unread > 0 && styles.chatLastMsgUnread]} numberOfLines={1}>
          {lastText}
        </Text>
      </View>
      <View style={styles.chatMeta}>
        {!!lastTime && <Text style={styles.chatTime}>{fmtListTime(lastTime)}</Text>}
        {unread > 0 && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadText}>{unread > 99 ? '99+' : unread}</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
});

export default function ChatListScreen({ navigation }) {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Chọn người để nhắn mới
  const [pickerOpen, setPickerOpen] = useState(false);
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState(null);

  const fetchConversations = useCallback(async () => {
    try {
      setError(null);
      const res = await chatApi.getMyConversations();
      setConversations(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setError(e.message || 'Không tải được cuộc trò chuyện');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Tải khi mở và mỗi lần quay về từ phòng chat (thay cho 2 effect gọi trùng nhau)
  useFocusEffect(
    useCallback(() => {
      fetchConversations();
    }, [fetchConversations])
  );

  // Có tin mới → cập nhật danh sách (gộp các sự kiện dồn dập trong 400ms)
  useEffect(() => {
    if (!socket) return undefined;
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(fetchConversations, 400);
    };
    CHAT_EVENTS.forEach((e) => socket.on(e, refresh));
    return () => {
      clearTimeout(timer);
      CHAT_EVENTS.forEach((e) => socket.off(e, refresh));
    };
  }, [socket, fetchConversations]);

  const onRefresh = () => { setRefreshing(true); fetchConversations(); };

  const sorted = useMemo(() => [...conversations].sort((a, b) => convTime(b) - convTime(a)), [conversations]);

  const openRoom = useCallback(
    (conv, other) => navigation.navigate('ChatRoom', { conversationId: conv._id, otherUser: other }),
    [navigation]
  );

  const renderItem = useCallback(
    ({ item }) => <ChatItem conv={item} meId={user?.id} onPress={openRoom} />,
    [user?.id, openRoom]
  );

  const openPicker = async () => {
    setPickerOpen(true);
    setUsersLoading(true);
    setUsersError(null);
    try {
      const res = await chatApi.getChatUsers();
      setUsers(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setUsersError(e.message || 'Không tải được danh sách người dùng');
    } finally {
      setUsersLoading(false);
    }
  };

  const startChat = async (u) => {
    try {
      setUsersError(null);
      const res = await chatApi.getOrCreateConversation(u._id);
      const convId = res.data?._id;
      if (!convId) throw new Error('Không tạo được cuộc trò chuyện');
      setPickerOpen(false);
      navigation.navigate('ChatRoom', { conversationId: convId, otherUser: u });
    } catch (e) {
      setUsersError(e.message || 'Không tạo được cuộc trò chuyện');
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#38bdf8" />
        <Text style={styles.loadingText}>Đang tải cuộc trò chuyện...</Text>
      </View>
    );
  }

  if (error && conversations.length === 0) {
    return (
      <View style={styles.center}>
        <Ionicons name="cloud-offline-outline" size={48} color="#475569" />
        <Text style={styles.emptyTitle}>Không tải được dữ liệu</Text>
        <Text style={styles.emptySub}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); fetchConversations(); }}>
          <Ionicons name="refresh" size={16} color="#fff" />
          <Text style={styles.retryText}> Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={sorted}
        keyExtractor={(item) => item._id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="chatbubbles-outline" size={48} color="#475569" />
            <Text style={styles.emptyTitle}>Chưa có cuộc trò chuyện</Text>
            <Text style={styles.emptySub}>Bấm nút bên dưới để nhắn tin cho đồng nghiệp hoặc quản lý</Text>
          </View>
        }
      />

      {/* Nút tin nhắn mới */}
      <TouchableOpacity style={styles.fab} onPress={openPicker} activeOpacity={0.8} accessibilityLabel="Tin nhắn mới">
        <Ionicons name="create-outline" size={24} color="#fff" />
      </TouchableOpacity>

      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tin nhắn mới</Text>
              <TouchableOpacity onPress={() => setPickerOpen(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={22} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            {!!usersError && <Text style={styles.modalError}>{usersError}</Text>}

            {usersLoading ? (
              <ActivityIndicator color="#38bdf8" style={{ marginVertical: 30 }} />
            ) : (
              <FlatList
                data={users}
                keyExtractor={(u) => u._id}
                renderItem={({ item: u }) => (
                  <TouchableOpacity style={styles.userRow} onPress={() => startChat(u)} activeOpacity={0.7}>
                    <View style={[styles.userAvatar, { backgroundColor: avatarColor(u.name) }]}>
                      <Text style={styles.avatarText}>{u.name ? u.name.charAt(0).toUpperCase() : '?'}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.chatName} numberOfLines={1}>{u.name || 'Người dùng'}</Text>
                      <Text style={styles.chatLastMsg} numberOfLines={1}>
                        {u.roleName || u.role?.name || (typeof u.role === 'string' ? u.role : '') || u.email || ''}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}
                ListEmptyComponent={<Text style={styles.modalEmpty}>Không có ai để nhắn tin</Text>}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}