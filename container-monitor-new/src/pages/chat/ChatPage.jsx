// src/pages/chat/ChatPage.jsx
// Trang nhắn tin kiểu Messenger — Chat 1-1 giữa các vai trò
import { useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useSocket } from '@/contexts/SocketContext';
import api, { getErrorMessage } from '@/services/api';
import { MessageCircle, Send, Search, ChevronLeft, Check, CheckCheck, Smile, X, Paperclip, FileText, Plus } from 'lucide-react';
import useEscapeKey from '@/hooks/useEscapeKey';
import toast from 'react-hot-toast';

const MAX_TEXT = 5000;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

// Chỉ hiển thị file có URL https, /uploads/ hoặc /api/uploads/ (khớp kiểm tra ở backend)
const isSafeUrl = (u) =>
  typeof u === 'string' && (/^https:\/\//i.test(u) || /^\/uploads\//.test(u) || /^\/api\/uploads\//.test(u));

const isInternalUploadUrl = (u) => typeof u === 'string' && (/^\/uploads\//.test(u) || /^\/api\/uploads\//.test(u));

// Chuẩn hóa đường dẫn nội bộ tương đối với axios `baseURL` (/api)
const toApiUploadPath = (u) => {
  if (/^\/api\/uploads\//.test(u)) return u.replace(/^\/api/, '');
  return u;
};

function useAuthBlobUrl(rawUrl, enabled) {
  const [blobUrl, setBlobUrl] = useState('');
  const internal = Boolean(enabled && isInternalUploadUrl(rawUrl));

  useEffect(() => {
    if (!internal) return;
    let active = true;
    let createdUrl = '';

    api
      .get(toApiUploadPath(rawUrl), { responseType: 'blob' })
      .then((res) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(res.data);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (active) setBlobUrl('');
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [rawUrl, internal]);

  if (!enabled || !isSafeUrl(rawUrl)) return '';
  return internal ? blobUrl : rawUrl;
}

const formatRelativeTime = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  const diff = Date.now() - d;
  if (diff < 60000) return 'Vừa xong';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} phút`;
  if (diff < 86400000) return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
};

const formatBytes = (b) => {
  if (!Number.isFinite(b) || b <= 0) return '';
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1048576).toFixed(1)} MB`;
};

const idOf = (v) => (v?._id || v)?.toString();

// ==========================================
// EMOJI PICKER
// ==========================================
const EMOJI_LIST = ['😀','😂','😍','🥰','😎','🤔','👍','👋','❤️','🔥','✅','⚡','🎉','🚚','📦','⚠️','🆘','💬','📍','🛣️'];
function EmojiPicker({ onSelect, onClose }) {
  return (
    <div className="absolute bottom-full mb-2 left-0 z-50 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-2xl">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500">Chọn emoji</span>
        <button type="button" onClick={onClose} aria-label="Đóng bảng emoji" className="text-slate-400 hover:text-slate-700"><X className="size-4" /></button>
      </div>
      <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
        {EMOJI_LIST.map(e => (
          <button key={e} type="button" onClick={() => onSelect(e)} className="rounded-md p-1.5 text-lg hover:bg-slate-100 transition-colors">{e}</button>
        ))}
      </div>
    </div>
  );
}

// ==========================================
// CONVERSATION LIST (Sidebar trái)
// ==========================================
function ConversationList({ conversations, activeId, onSelect, onlineUsers, currentUserId, onNewChat }) {
  const [search, setSearch] = useState('');

  const filtered = conversations.filter(c => {
    const other = c.participants?.find(p => p._id !== currentUserId);
    const q = search.toLowerCase();
    return other?.name?.toLowerCase().includes(q) || other?.email?.toLowerCase().includes(q);
  });

  const formatTime = formatRelativeTime;

  return (
    <div className="flex h-full flex-col border-r border-slate-200">
      <div className="flex items-center justify-between border-b border-slate-200 p-4">
        <h2 className="text-lg font-bold text-slate-900">Tin nhắn</h2>
        <button
          onClick={onNewChat}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-blue-700"
          title="Cuộc trò chuyện mới"
        >
          <Plus className="size-3.5" />
          <span>Tin mới</span>
        </button>
      </div>

      <div className="p-3">
        <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
          <Search className="size-4 text-slate-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Tìm kiếm..."
            className="flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <div className="p-6 text-center text-sm text-slate-400">
            {conversations.length === 0 ? 'Chưa có cuộc trò chuyện nào' : 'Không tìm thấy'}
          </div>
        )}
        {filtered.map(conv => {
          const other = conv.participants?.find(p => p._id !== currentUserId);
          const isOnline = onlineUsers.includes(other?._id);
          const isActive = conv._id === activeId;
          const unread = conv.myUnread || 0;
          const mine = idOf(conv.lastMessage?.sender) === currentUserId;

          return (
            <button
              key={conv._id}
              onClick={() => onSelect(conv)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50
                ${isActive ? 'bg-blue-50/80 border-r-2 border-blue-600' : ''}`}
            >
              <div className="relative shrink-0">
                <div className={`grid size-11 place-items-center rounded-full font-bold text-sm
                  ${isActive ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {other?.name?.charAt(0)?.toUpperCase() || '?'}
                </div>
                {isOnline && (
                  <div className="absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full border-2 border-white bg-emerald-500" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className={`truncate text-sm ${unread > 0 ? 'font-bold text-slate-900' : 'font-medium text-slate-800'}`}>
                    {other?.name || 'Không xác định'}
                  </span>
                  <span className="ml-2 shrink-0 text-[10px] text-slate-400">
                    {formatTime(conv.lastMessage?.timestamp)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className={`truncate text-xs ${unread > 0 ? 'font-semibold text-slate-800' : 'text-slate-500'}`}>
                    {mine ? 'Bạn: ' : ''}
                    {conv.lastMessage?.text || 'Chưa có tin nhắn'}
                  </span>
                  {unread > 0 && (
                    <span className="ml-2 grid size-5 shrink-0 place-items-center rounded-full bg-blue-600 text-[10px] font-bold text-white">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400">{other?.roleName || ''}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ==========================================
// NEW CHAT MODAL
// ==========================================
function NewChatModal({ users, onSelect, onClose, onlineUsers }) {
  const [search, setSearch] = useState('');
  useEscapeKey(true, onClose);
  const q = search.toLowerCase();
  const filtered = users.filter(u =>
    u.name?.toLowerCase().includes(q) || u.email?.toLowerCase().includes(q)
  );

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/50 backdrop-blur-xs" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 p-4">
          <h3 className="text-base font-bold text-slate-900">Tin nhắn mới</h3>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100"><X className="size-5 text-slate-400" /></button>
        </div>
        <div className="p-3">
          <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
            <Search className="size-4 text-slate-400" />
            <input autoFocus value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Tìm tên hoặc email..." className="flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400" />
          </div>
        </div>
        <div className="max-h-80 overflow-y-auto px-2 pb-3">
          {filtered.map(user => {
            const isOnline = onlineUsers.includes(user._id);
            return (
              <button key={user._id} onClick={() => onSelect(user._id)}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-50">
                <div className="relative">
                  <div className="grid size-10 place-items-center rounded-full bg-slate-100 font-bold text-sm text-slate-600">
                    {user.name?.charAt(0)?.toUpperCase()}
                  </div>
                  {isOnline && <div className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-800">{user.name}</div>
                  <div className="text-xs text-slate-500">{user.email} · {user.roleName}</div>
                </div>
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div className="p-5 text-center text-sm text-slate-400">
              {users.length === 0
                ? 'Chưa có thành viên nào khác trong hệ thống. Hãy thêm Quản trị viên hoặc Tài xế tại mục Người dùng để bắt đầu trò chuyện.'
                : 'Không tìm thấy người dùng phù hợp'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MESSAGE BUBBLE
// ==========================================
function AuthDownloadButton({ rawUrl, file, isMine }) {
  const [downloading, setDownloading] = useState(false);

  const handleOpenFile = async () => {
    if (!isSafeUrl(rawUrl)) return;
    if (!isInternalUploadUrl(rawUrl)) {
      window.open(rawUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    setDownloading(true);
    try {
      const res = await api.get(toApiUploadPath(rawUrl), { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = file?.originalName || 'attachment';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch {
      toast.error('Không tải được tệp đính kèm');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <button
      type="button"
      disabled={downloading}
      onClick={handleOpenFile}
      className={`mt-1 flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs disabled:opacity-60 ${
        isMine ? 'border-white/25 bg-white/10 text-white hover:bg-white/20' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
      }`}
    >
      <FileText className="size-4 shrink-0" />
      <span className="truncate font-medium">{file?.originalName || 'Tệp đính kèm'}</span>
      {file?.size ? <span className="shrink-0 opacity-75">({formatBytes(file.size)})</span> : null}
    </button>
  );
}

function MessageBubble({ message, isMine, showSeen }) {
  const time = new Date(message.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const rawUrl = isSafeUrl(message.file?.url) ? message.file.url : '';
  const imageSrc = useAuthBlobUrl(rawUrl, message.type === 'image');

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} mb-1`}>
      <div className={`group relative max-w-[75%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed
        ${isMine ? 'bg-blue-600 text-white rounded-br-md' : 'bg-slate-100 text-slate-800 rounded-bl-md'}`}>
        {message.text && <div className="whitespace-pre-wrap break-words">{message.text}</div>}

        {message.type === 'image' && rawUrl && (
          imageSrc ? (
            <a href={imageSrc} target="_blank" rel="noopener noreferrer" className="mt-1 block">
              <img src={imageSrc} alt={message.file?.originalName || 'Hình ảnh'} className="max-h-56 rounded-lg object-cover border border-black/10" />
            </a>
          ) : (
            <div className="mt-1 flex h-24 w-40 items-center justify-center rounded-lg border border-black/10 bg-black/5 text-xs opacity-75">
              Đang tải ảnh...
            </div>
          )
        )}
        {message.type === 'file' && rawUrl && (
          <AuthDownloadButton rawUrl={rawUrl} file={message.file} isMine={isMine} />
        )}

        <div className={`mt-0.5 flex items-center gap-1 text-[10px] ${isMine ? 'justify-end text-white/70' : 'text-slate-400'}`}>
          <span>{time}</span>
          {isMine && (
            showSeen
              ? <CheckCheck className="size-3.5 text-blue-200" />
              : <Check className="size-3.5" />
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// CHAT WINDOW
// ==========================================
function ChatWindow({ conversation, currentUserId, socket, onlineUsers = [], onBack, onNewChat }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [typing, setTyping] = useState(false);
  const [isSeen, setIsSeen] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const messagesEndRef = useRef(null);
  const messagesContainerRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const remoteTypingTimerRef = useRef(null);
  const isTypingRef = useRef(false);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);

  const other = conversation?.participants?.find(p => p._id !== currentUserId);
  const otherId = other?._id?.toString();
  const convId = conversation?._id;

  const convIdRef = useRef(convId);
  useEffect(() => {
    convIdRef.current = convId;
  }, [convId]);

  const scrollToBottom = useCallback((behavior = 'smooth') => {
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior }), 50);
  }, []);

  // Tải tin nhắn + join room (join lại mỗi lần socket nối lại)
  useEffect(() => {
    if (!convId) return;
    let cancelled = false;

    api.get(`/chat/conversations/${convId}/messages`, { params: { limit: 50 } })
      .then(res => {
        if (cancelled) return;
        setMessages(res.data.data || []);
        setHasMore(Boolean(res.data.hasMore));
        setIsSeen(false);
        setTyping(false);
        setError('');
        scrollToBottom('instant');
      })
      .catch(err => { if (!cancelled) setError(getErrorMessage(err, 'Không tải được tin nhắn')); });

    api.put(`/chat/conversations/${convId}/read`).catch(() => {});

    const join = () => socket?.emit('chat:joinConversation', convId);
    join();
    socket?.on('connect', join);

    return () => {
      cancelled = true;
      if (socket) {
        socket.off('connect', join);
        socket.emit('chat:leaveConversation', convId);
      }
    };
  }, [convId, socket, scrollToBottom]);

  // Dọn timer khi đổi cuộc trò chuyện / rời trang
  useEffect(() => () => {
    clearTimeout(typingTimeoutRef.current);
    clearTimeout(remoteTypingTimerRef.current);
    isTypingRef.current = false;
  }, [convId]);

  // Tải tin cũ, giữ nguyên vị trí cuộn
  const loadMore = async () => {
    if (!hasMore || loadingMore || messages.length === 0) return;
    const id = convId;
    const el = messagesContainerRef.current;
    const prevHeight = el?.scrollHeight || 0;
    setLoadingMore(true);
    try {
      const res = await api.get(`/chat/conversations/${id}/messages`, {
        params: { limit: 50, before: messages[0].createdAt }
      });
      if (convIdRef.current !== id) return;
      setMessages(prev => [...(res.data.data || []), ...prev]);
      setHasMore(Boolean(res.data.hasMore));
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - prevHeight;
      });
    } catch (err) {
      setError(getErrorMessage(err, 'Không tải được tin cũ'));
    } finally {
      setLoadingMore(false);
    }
  };

  // Real-time
  useEffect(() => {
    if (!socket || !convId) return;

    const handleNewMessage = ({ message, conversationId }) => {
      if (conversationId !== convId) return;
      setMessages(prev => (prev.some(m => m._id === message._id) ? prev : [...prev, message]));
      scrollToBottom();
      if (idOf(message.sender) !== currentUserId) {
        setTyping(false);
        api.put(`/chat/conversations/${convId}/read`).catch(() => {});
      }
    };

    const handleTyping = ({ conversationId, userId, isTyping: t }) => {
      if (conversationId !== convId || userId === currentUserId) return;
      setTyping(Boolean(t));
      clearTimeout(remoteTypingTimerRef.current);
      // Tự tắt sau 5s phòng bên kia rớt mạng
      if (t) remoteTypingTimerRef.current = setTimeout(() => setTyping(false), 5000);
    };

    const handleSeen = ({ conversationId, seenBy }) => {
      if (conversationId === convId && seenBy !== currentUserId) setIsSeen(true);
    };

    socket.on('chat:newMessage', handleNewMessage);
    socket.on('chat:typing', handleTyping);
    socket.on('chat:seen', handleSeen);

    return () => {
      socket.off('chat:newMessage', handleNewMessage);
      socket.off('chat:typing', handleTyping);
      socket.off('chat:seen', handleSeen);
    };
  }, [socket, convId, currentUserId, scrollToBottom]);

  const stopTyping = () => {
    clearTimeout(typingTimeoutRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      socket?.emit('chat:typing', { conversationId: convId, isTyping: false });
    }
  };

  // Gửi qua REST (lưu MongoDB, server tự phát socket). Lỗi → trả lại chữ, báo lỗi.
  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !convId || sending) return;

    setSending(true);
    setError('');
    setInput('');
    setShowEmoji(false);
    setIsSeen(false);
    stopTyping();

    try {
      const res = await api.post(`/chat/conversations/${convId}/messages`, { text, type: 'text' });
      const saved = res.data.data;
      setMessages(prev => (prev.some(m => m._id === saved._id) ? prev : [...prev, saved]));
      scrollToBottom();
    } catch (err) {
      setInput(prev => prev || text);
      setError(getErrorMessage(err, 'Gửi tin nhắn thất bại'));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  };

  // Upload tệp / ảnh rồi gửi ngay vào cuộc trò chuyện
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !convId || uploading) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error('Dung lượng tệp tối đa 5 MB!');
      return;
    }

    setUploading(true);
    setError('');
    const caption = input.trim();
    try {
      const upRes = await api.post('/uploads', file, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-File-Name': encodeURIComponent(file.name),
        },
      });
      const uploaded = upRes.data?.data;
      const msgRes = await api.post(`/chat/conversations/${convId}/messages`, {
        type: uploaded.msgType,
        text: caption,
        file: {
          originalName: uploaded.originalName,
          url: uploaded.url,
          size: uploaded.size,
          mimeType: uploaded.mimeType,
        },
      });
      const saved = msgRes.data.data;
      setMessages(prev => (prev.some(m => m._id === saved._id) ? prev : [...prev, saved]));
      if (caption) setInput('');
      setIsSeen(false);
      scrollToBottom();
    } catch (err) {
      const msg = getErrorMessage(err, 'Tải tệp lên thất bại');
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  // Chỉ phát "đang nhập" khi bắt đầu gõ, không phát mỗi phím
  const handleInputChange = (e) => {
    setInput(e.target.value);
    if (!socket || !convId) return;

    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit('chat:typing', { conversationId: convId, isTyping: true });
    }
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(stopTyping, 2000);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  if (!conversation) {
    return (
      <div className="grid h-full place-items-center p-6">
        <div className="max-w-xs text-center">
          <div className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-blue-50 text-blue-600">
            <MessageCircle className="size-7" />
          </div>
          <p className="text-base font-bold text-slate-800">Chọn một cuộc trò chuyện</p>
          <p className="mt-1 text-xs text-slate-500">Liên lạc tức thì với Quản trị viên và Tài xế theo thời gian thực</p>
          {onNewChat && (
            <button
              type="button"
              onClick={onNewChat}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700"
            >
              <Plus className="size-4" />
              <span>Bắt đầu trò chuyện mới</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const isOtherOnline = Boolean(otherId && onlineUsers.includes(otherId));

  // "Đã xem": từ socket, hoặc từ readBy của tin cuối (còn đúng sau khi tải lại trang)
  const last = messages[messages.length - 1];
  const lastIsMine = Boolean(last) && idOf(last.sender) === currentUserId;
  const lastSeen = lastIsMine && (isSeen || (last.readBy || []).some(id => id?.toString() === otherId));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <button onClick={onBack} className="rounded-lg p-1 hover:bg-slate-100 lg:hidden">
          <ChevronLeft className="size-5 text-slate-400" />
        </button>
        <div className="relative shrink-0">
          <div className="grid size-10 place-items-center rounded-full bg-slate-100 font-bold text-sm text-slate-600">
            {other?.name?.charAt(0)?.toUpperCase() || '?'}
          </div>
          {isOtherOnline && (
            <div className="absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-slate-900">{other?.name || 'Không xác định'}</div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            {typing ? (
              <span className="font-medium text-blue-600 animate-pulse">Đang nhập...</span>
            ) : (
              <>
                <span>{other?.roleName || other?.email || ''}</span>
                {isOtherOnline && (
                  <span className="font-medium text-emerald-600">· Đang trực tuyến</span>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto px-4 py-3"
        onScroll={(e) => {
          if (e.target.scrollTop < 80 && hasMore && !loadingMore) loadMore();
        }}
      >
        {loadingMore && (
          <div className="mb-3 text-center text-xs text-slate-400 animate-pulse">Đang tải tin cũ...</div>
        )}

        {messages.map((msg, idx) => {
          const isMine = idOf(msg.sender) === currentUserId;
          const isLast = idx === messages.length - 1;
          return (
            <MessageBubble key={msg._id || idx} message={msg} isMine={isMine} showSeen={isLast && lastSeen} />
          );
        })}

        {lastSeen && <div className="mb-1 text-right text-[10px] text-slate-400">Đã xem</div>}

        <div ref={messagesEndRef} />
      </div>

      {error && (
        <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">{error}</div>
      )}

      <div className="border-t border-slate-200 p-3">
        <div className="relative flex items-end gap-2 rounded-2xl bg-slate-50 border border-slate-200 px-3 py-2">
          {showEmoji && (
            <EmojiPicker
              onSelect={(emoji) => setInput(prev => (prev + emoji).slice(0, MAX_TEXT))}
              onClose={() => setShowEmoji(false)}
            />
          )}
          <button type="button" onClick={() => setShowEmoji(!showEmoji)}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700"
            title="Chọn emoji">
            <Smile className="size-5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/gif,image/webp,.pdf,.txt,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="shrink-0 rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-700 disabled:opacity-40"
            title="Đính kèm ảnh / PDF / CSV (tối đa 5MB)"
          >
            <Paperclip className={`size-5 ${uploading ? 'animate-pulse text-blue-600' : ''}`} />
          </button>
          <textarea
            ref={inputRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            maxLength={MAX_TEXT}
            placeholder="Nhập tin nhắn..."
            rows={1}
            className="max-h-28 flex-1 resize-none bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
            style={{ minHeight: '24px' }}
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || sending}
            className="shrink-0 rounded-lg bg-blue-600 p-2 text-white transition-all hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
          >
            <Send className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

// ==========================================
// TRANG CHÍNH — ChatPage
// ==========================================
const ChatPage = () => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [chatUsers, setChatUsers] = useState([]);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [showNewChat, setShowNewChat] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  const myId = (user?.id || user?._id)?.toString();

  // Ref để handler socket luôn đọc giá trị mới nhất, không cần gắn lại listener
  const activeIdRef = useRef(null);
  const conversationsRef = useRef([]);
  useEffect(() => {
    activeIdRef.current = activeConv?._id;
  }, [activeConv?._id]);
  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const loadConversations = useCallback(async () => {
    const res = await api.get('/chat/conversations');
    const list = res.data.data || [];
    setConversations(list);
    return list;
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.get('/chat/conversations')
      .then(res => { if (!cancelled) setConversations(res.data.data || []); })
      .catch(err => { if (!cancelled) setPageError(getErrorMessage(err, 'Không tải được danh sách trò chuyện')); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.get('/chat/users')
      .then(res => { if (!cancelled) setChatUsers(res.data.data || []); })
      .catch(err => { if (!cancelled) setPageError(getErrorMessage(err, 'Không tải được danh sách người dùng')); });
    return () => { cancelled = true; };
  }, []);

  // Socket: server tự join room user:<id> khi kết nối, ở đây chỉ lắng nghe sự kiện
  useEffect(() => {
    if (!socket || !myId) return;

    const refreshOnline = () => socket.emit('chat:getOnlineUsers');
    refreshOnline();
    socket.on('connect', refreshOnline);

    const handleOnline = ({ userId, online }) => {
      setOnlineUsers(prev =>
        online ? [...new Set([...prev, userId])] : prev.filter(id => id !== userId)
      );
    };

    const handleOnlineList = (list) => setOnlineUsers(list);

    const handleNewMessage = ({ message, conversationId }) => {
      // Cuộc trò chuyện mới (chưa có trong danh sách) → tải lại
      if (!conversationsRef.current.some(c => c._id === conversationId)) {
        loadConversations().catch(() => {});
        return;
      }

      const isActive = conversationId === activeIdRef.current;
      const fromOther = idOf(message.sender) !== myId;

      setConversations(prev =>
        prev
          .map(c => c._id === conversationId ? {
            ...c,
            lastMessage: {
              text: message.text || message.file?.originalName || `[${message.type}]`,
              sender: message.sender,
              timestamp: message.createdAt,
              type: message.type
            },
            // Cuộc đang mở luôn là 0 chưa đọc
            myUnread: isActive ? 0 : fromOther ? (c.myUnread || 0) + 1 : c.myUnread,
            updatedAt: new Date().toISOString()
          } : c)
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      );
    };

    const handleUnreadUpdate = ({ conversationId, unread }) => {
      const value = conversationId === activeIdRef.current ? 0 : unread;
      setConversations(prev =>
        prev.map(c => c._id === conversationId ? { ...c, myUnread: value } : c)
      );
    };

    socket.on('chat:online', handleOnline);
    socket.on('chat:onlineList', handleOnlineList);
    socket.on('chat:newMessage', handleNewMessage);
    socket.on('chat:unreadUpdate', handleUnreadUpdate);

    return () => {
      socket.off('connect', refreshOnline);
      socket.off('chat:online', handleOnline);
      socket.off('chat:onlineList', handleOnlineList);
      socket.off('chat:newMessage', handleNewMessage);
      socket.off('chat:unreadUpdate', handleUnreadUpdate);
    };
  }, [socket, myId, loadConversations]);

  const selectConversation = (conv) => {
    setActiveConv(conv);
    setMobileShowChat(true);
    setConversations(prev =>
      prev.map(c => c._id === conv._id ? { ...c, myUnread: 0 } : c)
    );
  };

  const startNewChat = useCallback(async (targetUserId) => {
    try {
      setPageError('');
      const res = await api.post('/chat/conversations', { targetUserId });
      const conv = res.data.data;
      const list = await loadConversations();

      setActiveConv(list.find(c => c._id === conv._id) || conv);
      setMobileShowChat(true);
      setShowNewChat(false);
      // Server chỉ gửi trạng thái online của người đã có chung cuộc trò chuyện
      socket?.emit('chat:getOnlineUsers');
    } catch (err) {
      setShowNewChat(false);
      setPageError(getErrorMessage(err, 'Không tạo được cuộc trò chuyện'));
    }
  }, [loadConversations, socket]);

  const socketRef = useRef(socket);
  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  // Nếu điều hướng từ nút "Nhắn tin tài xế" kèm ?targetUserId=..., tự mở hội thoại
  useEffect(() => {
    if (!myId || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const rawTarget = params.get('targetUserId');
    const targetUserId = rawTarget ? rawTarget.replace(/^"|"$/g, '') : '';
    if (!targetUserId || targetUserId === myId) return;

    let cancelled = false;

    api.post('/chat/conversations', { targetUserId })
      .then(async (res) => {
        if (cancelled) return;
        window.history.replaceState({}, '', window.location.pathname);
        const conv = res.data.data;
        const list = await loadConversations();
        if (cancelled) return;
        setActiveConv(list.find(c => c._id === conv._id) || conv);
        setMobileShowChat(true);
        socketRef.current?.emit('chat:getOnlineUsers');
      })
      .catch((err) => {
        if (!cancelled) setPageError(getErrorMessage(err, 'Không tạo được cuộc trò chuyện'));
      });

    return () => { cancelled = true; };
  }, [myId, loadConversations]);

  if (loading) {
    return (
      <div className="grid h-[calc(100dvh-8rem)] place-items-center">
        <div className="text-center">
          <div className="mx-auto mb-3 size-8 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
          <p className="text-sm text-slate-500">Đang tải...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" style={{ height: 'calc(100dvh - 10rem)' }}>
      {pageError && (
        <div className="flex items-center justify-between border-b border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
          <span>{pageError}</span>
          <button type="button" onClick={() => setPageError('')} className="rounded p-0.5 text-red-500 hover:bg-red-100">
            <X className="size-3.5" />
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className={`w-full flex-shrink-0 lg:w-80 xl:w-96 ${mobileShowChat ? 'hidden lg:block' : 'block'}`}>
          <ConversationList
            conversations={conversations}
            activeId={activeConv?._id}
            onSelect={selectConversation}
            onlineUsers={onlineUsers}
            currentUserId={myId}
            onNewChat={() => setShowNewChat(true)}
          />
        </div>

        <div className={`min-w-0 flex-1 ${!mobileShowChat ? 'hidden lg:block' : 'block'}`}>
          <ChatWindow
            key={activeConv?._id || 'empty'}
            conversation={activeConv}
            currentUserId={myId}
            socket={socket}
            onlineUsers={onlineUsers}
            onBack={() => setMobileShowChat(false)}
            onNewChat={() => setShowNewChat(true)}
          />
        </div>
      </div>

      {showNewChat && (
        <NewChatModal
          users={chatUsers}
          onSelect={startNewChat}
          onClose={() => setShowNewChat(false)}
          onlineUsers={onlineUsers}
        />
      )}
    </div>
  );
};

export default ChatPage;