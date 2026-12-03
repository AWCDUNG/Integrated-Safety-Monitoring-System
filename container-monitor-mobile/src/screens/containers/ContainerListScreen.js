// src/screens/containers/ContainerListScreen.js
import React, { useState, useEffect, useCallback, memo } from 'react';
import {
  Text,
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { containerApi } from '../../api/containerApi';
import { containerListStyles as styles } from '../../styles/containerListStyles';
import { COLORS } from '../../styles/common';

const STALE_MS = 30000; // quá 30 giây không có dữ liệu → mất tín hiệu

// Cùng logic mức độ với bản web (VehicleStrip)
const getLevel = (d) => {
  if (d.flameDetected || d.shockDetected || d.mq2_alert === 'NGUY_HIEM' || d.mq7_danger === 'NGUY_HIEM' || d.tiltAngle > 30) return 'danger';
  if (d.mq2_alert === 'CANH_BAO' || d.mq7_danger === 'CANH_BAO' || d.lightLeakDetected || d.vibration || d.tiltAngle > 15 || d.speed > 80 || d.temperatureIndoor > 40) return 'warning';
  return 'ok';
};

const LEVEL = {
  ok:      { bg: '#064e3b', color: '#34d399', label: 'An toàn',      icon: 'shield-checkmark' },
  warning: { bg: '#78350f', color: '#fbbf24', label: 'Cảnh báo',     icon: 'warning' },
  danger:  { bg: '#7f1d1d', color: '#fca5a5', label: 'Nguy hiểm',    icon: 'alert-circle' },
  offline: { bg: '#334155', color: '#94a3b8', label: 'Mất tín hiệu', icon: 'cloud-offline' },
};

// Trạng thái tĩnh của container (dùng khi chưa có dữ liệu realtime)
const getStatusStyle = (status) => {
  switch (status?.toLowerCase()) {
    case 'active':      return { bg: '#064e3b', color: '#34d399', label: 'Hoạt động', icon: 'checkmark-circle' };
    case 'maintenance': return { bg: '#78350f', color: '#fbbf24', label: 'Bảo trì',    icon: 'construct' };
    case 'warning':     return { bg: '#78350f', color: '#fbbf24', label: 'Cảnh báo',  icon: 'warning' };
    case 'inactive':    return { bg: '#334155', color: '#94a3b8', label: 'Ngừng',     icon: 'pause-circle' };
    default:            return { bg: '#1e3a5f', color: '#7dd3fc', label: status || 'Active', icon: 'checkmark-circle' };
  }
};

const num = (v, d = 1) => (v == null || isNaN(Number(v)) ? '--' : Number(v).toFixed(d));

function useNow(interval) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

const LiveChip = ({ icon, text }) => (
  <View style={styles.liveChip}>
    <Ionicons name={icon} size={13} color={COLORS.accent} />
    <Text style={styles.liveText}>{text}</Text>
  </View>
);

const ContainerCard = memo(function ContainerCard({ item, live, onPress }) {
  const now = useNow(5000);
  const stale = live ? now - live.receivedAt > STALE_MS : false;
  const level = live ? (stale ? 'offline' : getLevel(live)) : null;
  const badge = level ? LEVEL[level] : getStatusStyle(item.status);
  const driverName = item.assignedDriver?.name || 'Chưa gán tài xế';

  return (
    <TouchableOpacity
      style={[
        styles.card,
        level === 'danger' && styles.cardDanger,
        level === 'warning' && styles.cardWarning,
      ]}
      onPress={() => onPress(item)}
      activeOpacity={0.7}
    >
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleRow}>
          <Ionicons name="cube" size={22} color={COLORS.accent} />
          <View>
            <Text style={styles.codeText}>{item.code || 'CONTAINER'}</Text>
            <Text style={styles.typeText}>{item.name || item.licensePlate || 'Container chuyên dụng'}</Text>
          </View>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
          <Ionicons name={badge.icon} size={12} color={badge.color} />
          <Text style={[styles.statusText, { color: badge.color }]}> {badge.label}</Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}><Ionicons name="hardware-chip-outline" size={13} color="#94a3b8" /> Thiết bị IoT</Text>
          <Text style={styles.infoVal}>{item.deviceId || '--'}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}><Ionicons name="person-outline" size={13} color="#94a3b8" /> Tài xế</Text>
          <Text style={styles.infoVal}>{driverName}</Text>
        </View>
      </View>

      {live && (
        <View style={[styles.liveRow, stale && { opacity: 0.7 }]}>
          <LiveChip icon="thermometer-outline" text={`${num(live.temperatureIndoor)}°C`} />
          <LiveChip icon="speedometer-outline" text={`${num(live.speed)} km/h`} />
          <LiveChip icon="flame-outline" text={`${num(live.lpgGas, 0)} ppm`} />
        </View>
      )}
    </TouchableOpacity>
  );
});

export default function ContainerListScreen({ navigation }) {
  const { user } = useAuth();
  const { latestByDevice } = useSocket();
  const isStaff = user?.role === 'Admin' || user?.role === 'Manager';
  const [containers, setContainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const fetchContainers = useCallback(async () => {
    try {
      setError(null);
      if (isStaff) {
        const res = await containerApi.getAllContainers();
        setContainers(Array.isArray(res.data) ? res.data : []);
      } else {
        try {
          const res = await containerApi.getMyContainer();
          setContainers(res.data ? [res.data] : []);
        } catch (e) {
          if (e.status === 404) setContainers([]); // tài xế chưa được gán container
          else throw e;
        }
      }
    } catch (e) {
      setError(e.message || 'Không tải được danh sách container');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isStaff]);

  // Tải lại mỗi lần quay về màn hình này
  useFocusEffect(
    useCallback(() => {
      fetchContainers();
    }, [fetchContainers])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchContainers();
  };

  const openDetail = useCallback(
    (item) => navigation.navigate('ContainerDetail', { container: item }),
    [navigation]
  );

  const renderItem = useCallback(
    ({ item }) => <ContainerCard item={item} live={latestByDevice[item.deviceId]} onPress={openDetail} />,
    [latestByDevice, openDetail]
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#38bdf8" />
        <Text style={styles.loadingText}>Đang tải danh sách container...</Text>
      </View>
    );
  }

  if (error && containers.length === 0) {
    return (
      <View style={styles.center}>
        <Ionicons name="cloud-offline-outline" size={48} color="#475569" />
        <Text style={styles.emptyTitle}>Không tải được dữ liệu</Text>
        <Text style={styles.emptySub}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); fetchContainers(); }}>
          <Ionicons name="refresh" size={16} color="#fff" />
          <Text style={styles.retryText}> Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={containers}
        extraData={latestByDevice}
        keyExtractor={(item) => item._id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="cube-outline" size={48} color="#475569" />
            <Text style={styles.emptyTitle}>{isStaff ? 'Chưa có container nào' : 'Bạn chưa được gán container'}</Text>
            <Text style={styles.emptySub}>{isStaff ? 'Hãy tạo container từ trang quản trị web' : 'Liên hệ Admin để được phân công'}</Text>
          </View>
        }
      />
    </View>
  );
}