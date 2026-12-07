// src/screens/alerts/AlertListScreen.js
// Đồng bộ trực tiếp với Backend /api/alerts + Socket 'alert:new' / 'alert:updated' + Tiếp nhận/Xử lý
import React, { useState, useEffect, useCallback, memo } from 'react';
import {
  Text,
  View,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Alert as RNAlert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { alertApi } from '../../api/alertApi';
import { alertStyles as styles } from '../../styles/alertStyles';
import { COLORS } from '../../styles/common';

const SEVERITY = {
  critical: { label: 'NGUY HIỂM', bg: '#7f1d1d', text: '#fca5a5', border: '#b91c1c' },
  warning:  { label: 'CẢNH BÁO',  bg: '#78350f', text: '#fde68a', border: '#d97706' },
};

const STATUS_META = {
  active:       { label: 'Chưa xử lý',  bg: 'rgba(239,68,68,0.18)',  color: '#fca5a5' },
  acknowledged: { label: 'Đã tiếp nhận', bg: 'rgba(56,189,248,0.18)', color: '#7dd3fc' },
  resolved:     { label: 'Đã xử lý',     bg: 'rgba(16,185,129,0.18)', color: '#6ee7b7' },
};

const TYPE_ICONS = {
  flame: 'flame',
  shock: 'alert-circle',
  gas_lpg: 'warning',
  gas_co: 'cloud',
  light_leak: 'bulb',
  tilt: 'compass',
  temperature: 'thermometer',
  speed: 'speedometer',
};

const TABS = [
  { key: 'active', label: 'Chưa xử lý' },
  { key: 'acknowledged', label: 'Đang xử lý' },
  { key: 'resolved', label: 'Đã xong' },
  { key: 'all', label: 'Tất cả' },
];

const fmtTime = (iso) => {
  const t = new Date(iso);
  if (isNaN(t)) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(t.getHours())}:${p(t.getMinutes())} ${p(t.getDate())}/${p(t.getMonth() + 1)}`;
};

const AlertCard = memo(function AlertCard({ item, busyId, onAction }) {
  const sev = SEVERITY[item.severity] || SEVERITY.warning;
  const st = STATUS_META[item.status] || STATUS_META.active;
  const icon = TYPE_ICONS[item.type] || 'warning';
  const isBusy = busyId === item._id;

  return (
    <View style={[styles.card, { borderColor: item.status === 'resolved' ? COLORS.border : sev.border }]}>
      <View style={styles.cardHeader}>
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <View style={[styles.badge, { backgroundColor: sev.bg }]}>
            <Text style={[styles.badgeText, { color: sev.text }]}>{sev.label}</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: st.bg }]}>
            <Text style={[styles.statusPillText, { color: st.color }]}>{st.label}</Text>
          </View>
        </View>
        <Text style={styles.timeText}>{fmtTime(item.createdAt)}</Text>
      </View>

      <View style={styles.titleRow}>
        <Ionicons name={icon} size={16} color={sev.text} />
        <Text style={styles.alertTitle}>{item.title}</Text>
      </View>
      <Text style={styles.alertMsg}>{item.message}</Text>
      {!!item.note && (
        <Text style={[styles.deviceTag, { marginTop: 6, fontStyle: 'italic' }]}>
          Ghi chú: {item.note}
        </Text>
      )}

      <View style={styles.footer}>
        <Text style={styles.deviceTag} numberOfLines={1}>
          <Ionicons name="hardware-chip-outline" size={11} color={COLORS.textSecondary} />{' '}
          {item.containerCode || item.deviceId || '--'}
        </Text>

        {item.status !== 'resolved' && (
          <View style={styles.actionRow}>
            {item.status === 'active' && (
              <TouchableOpacity
                style={styles.ackBtn}
                disabled={isBusy}
                onPress={() => onAction(item, 'acknowledged')}
                activeOpacity={0.7}
              >
                <Text style={styles.ackBtnText}>{isBusy ? '...' : 'Tiếp nhận'}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.resolveBtn}
              disabled={isBusy}
              onPress={() => onAction(item, 'resolved')}
              activeOpacity={0.7}
            >
              <Text style={styles.resolveBtnText}>{isBusy ? '...' : 'Đã xử lý'}</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  );
});

export default function AlertListScreen() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const isStaff = user?.role === 'Admin';
  const isGuest = user?.role === 'Guest';

  const [alerts, setAlerts] = useState([]);
  const [summary, setSummary] = useState({ active: 0, critical: 0, acknowledged: 0, resolved: 0 });
  const [statusFilter, setStatusFilter] = useState('active');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  const loadAlerts = useCallback(async () => {
    try {
      setError(null);
      const params = { limit: 100 };
      if (statusFilter !== 'all') params.status = statusFilter;

      const [listRes, sumRes] = await Promise.all([
        alertApi.getAlerts(params),
        alertApi.getSummary().catch(() => ({ data: null })),
      ]);

      setAlerts(Array.isArray(listRes.data) ? listRes.data : []);
      if (sumRes?.data) setSummary(sumRes.data);
    } catch (e) {
      setError(e.message || 'Không tải được cảnh báo');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  // Real-time Socket.IO
  useEffect(() => {
    if (!socket) return undefined;
    let timer = null;
    const reload = () => {
      clearTimeout(timer);
      timer = setTimeout(loadAlerts, 350);
    };
    socket.on('alert:new', reload);
    socket.on('alert:updated', reload);
    return () => {
      clearTimeout(timer);
      socket.off('alert:new', reload);
      socket.off('alert:updated', reload);
    };
  }, [socket, loadAlerts]);

  const handleAction = useCallback(
    async (item, nextStatus) => {
      if (isGuest) {
        RNAlert.alert('Chế độ Chỉ xem', 'Tài khoản Khách không có quyền xử lý cảnh báo.');
        return;
      }
      setBusyId(item._id);
      try {
        await alertApi.updateStatus(item._id, { status: nextStatus });
        await loadAlerts();
      } catch (e) {
        RNAlert.alert('Lỗi', e.message || 'Không cập nhật được cảnh báo');
      } finally {
        setBusyId(null);
      }
    },
    [loadAlerts, isGuest]
  );

  const handleAckAll = async () => {
    setBusyId('__ALL__');
    try {
      await alertApi.acknowledgeAll('all');
      await loadAlerts();
    } catch (e) {
      RNAlert.alert('Lỗi', e.message || 'Không thể tiếp nhận hàng loạt');
    } finally {
      setBusyId(null);
    }
  };

  const renderItem = useCallback(
    ({ item }) => <AlertCard item={item} busyId={busyId} onAction={handleAction} />,
    [busyId, handleAction]
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#ef4444" />
        <Text style={styles.loadingText}>Đang tải danh sách cảnh báo...</Text>
      </View>
    );
  }

  if (error && alerts.length === 0) {
    return (
      <View style={styles.center}>
        <Ionicons name="cloud-offline-outline" size={48} color="#475569" />
        <Text style={styles.errorTitle}>Không tải được cảnh báo</Text>
        <Text style={styles.emptySub}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); loadAlerts(); }} activeOpacity={0.7}>
          <Ionicons name="refresh" size={16} color="#fff" />
          <Text style={styles.retryText}> Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const countOf = (key) => {
    if (key === 'active') return summary.active || 0;
    if (key === 'acknowledged') return summary.acknowledged || 0;
    if (key === 'resolved') return summary.resolved || 0;
    return (summary.active || 0) + (summary.acknowledged || 0) + (summary.resolved || 0);
  };

  return (
    <View style={styles.container}>
      <View style={styles.filterRow}>
        {TABS.map((t) => {
          const on = statusFilter === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.filterChip, on && styles.filterChipActive]}
              onPress={() => setStatusFilter(t.key)}
              activeOpacity={0.7}
            >
              <Text style={[styles.filterText, on && styles.filterTextActive]}>
                {t.label} ({countOf(t.key)})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {isStaff && summary.active > 0 && (
        <View style={styles.bulkRow}>
          <TouchableOpacity
            style={styles.bulkBtn}
            disabled={busyId === '__ALL__'}
            onPress={handleAckAll}
            activeOpacity={0.7}
          >
            <Ionicons name="checkmark-done" size={14} color="#fff" />
            <Text style={styles.bulkBtnText}>
              {busyId === '__ALL__' ? 'Đang xử lý...' : `Tiếp nhận tất cả (${summary.active})`}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        data={alerts}
        keyExtractor={(item) => item._id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => { setRefreshing(true); loadAlerts(); }}
            tintColor="#ef4444"
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="checkmark-circle" size={56} color={COLORS.success} />
            <Text style={styles.emptyTitle}>Hệ thống an toàn</Text>
            <Text style={styles.emptySub}>Không có cảnh báo ở mục đang lọc.</Text>
          </View>
        }
      />
    </View>
  );
}
