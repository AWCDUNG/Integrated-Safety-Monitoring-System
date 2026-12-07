// src/screens/dashboard/DashboardScreen.js
import React, { useState, useEffect, useCallback, useMemo, memo } from 'react';
import {
  Text,
  View,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { containerApi, deviceDataApi } from '../../api/containerApi';
import { scheduleApi } from '../../api/scheduleApi';
import { dashboardStyles as s } from '../../styles/dashboardStyles';
import { COLORS } from '../../styles/common';

const STALE_MS = 30000; // quá 30 giây không có dữ liệu → mất tín hiệu

// Cùng logic mức độ với bản web (VehicleStrip)
const getLevel = (d) => {
  if (d.flameDetected || d.shockDetected || d.mq2_alert === 'NGUY_HIEM' || d.mq7_danger === 'NGUY_HIEM' || d.tiltAngle > 30) return 'danger';
  if (d.mq2_alert === 'CANH_BAO' || d.mq7_danger === 'CANH_BAO' || d.lightLeakDetected || d.vibration || d.tiltAngle > 15 || d.speed > 80 || d.temperatureIndoor > 40) return 'warning';
  return 'ok';
};

const alertTone = (v) => (v === 'NGUY_HIEM' ? 'danger' : v === 'CANH_BAO' ? 'warn' : null);

const num = (v, d = 1) => (v == null || isNaN(Number(v)) ? '--' : Number(v).toFixed(d));

const ago = (ts, now) => {
  if (!ts) return 'Chưa có dữ liệu';
  const sec = Math.max(0, Math.round((now - ts) / 1000));
  if (sec < 5) return 'Vừa cập nhật';
  if (sec < 60) return `${sec} giây trước`;
  return `${Math.floor(sec / 60)} phút trước`;
};

function useNow(interval) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

// Thẻ dữ liệu realtime của 1 thiết bị
const LiveCard = memo(function LiveCard({ title, deviceId, live, onPress }) {
  const now = useNow(1000);
  const stale = live ? now - live.receivedAt > STALE_MS : false;
  const level = !live ? null : stale ? 'offline' : getLevel(live);

  const rows = live
    ? [
        { Icon: Ionicons, name: 'thermometer-outline', label: 'Nhiệt độ', value: `${num(live.temperatureIndoor)} °C`, tone: live.temperatureIndoor > 40 ? 'warn' : null },
        { Icon: Ionicons, name: 'water-outline', label: 'Độ ẩm', value: `${num(live.humidity)} %`, tone: live.humidity > 80 ? 'warn' : null },
        { Icon: MaterialCommunityIcons, name: 'gas-cylinder', label: 'Khí LPG', value: `${num(live.lpgGas, 0)} ppm`, tone: alertTone(live.mq2_alert) },
        { Icon: MaterialCommunityIcons, name: 'molecule-co', label: 'Khí CO', value: `${num(live.coGas, 0)} ppm`, tone: alertTone(live.mq7_danger) },
        { Icon: MaterialCommunityIcons, name: 'angle-acute', label: 'Nghiêng', value: `${num(live.tiltAngle)}°`, tone: live.tiltAngle > 30 ? 'danger' : live.tiltAngle > 15 ? 'warn' : null },
        { Icon: Ionicons, name: 'speedometer-outline', label: 'Tốc độ', value: `${num(live.speed)} km/h`, tone: live.speed > 80 ? 'warn' : null },
      ]
    : [];

  const toneStyle = (tone) => (tone === 'danger' ? s.textWarning : tone === 'warn' ? s.valCaution : null);
  const dotStyle = !level || level === 'offline' ? s.dotStale : level === 'ok' ? s.dotOnline : level === 'warning' ? s.dotCaution : s.dotOffline;

  return (
    <TouchableOpacity
      activeOpacity={onPress ? 0.7 : 1}
      onPress={onPress}
      style={[
        s.telemetryCard,
        level === 'ok' && s.cardOk,
        level === 'warning' && s.cardWarning,
        level === 'danger' && s.cardDanger,
      ]}
    >
      <View style={s.telemetryHeader}>
        <View>
          <Text style={s.telemetryTitle}>{title}</Text>
          <Text style={s.containerTag}>
            <Ionicons name="hardware-chip-outline" size={12} color={COLORS.accent} /> {deviceId || '---'}
          </Text>
        </View>
        <View style={s.agoRow}>
          <View style={[s.dot, dotStyle]} />
          <Text style={s.telemetryTime}>{live ? ago(live.receivedAt, now) : 'Chưa có dữ liệu'}</Text>
        </View>
      </View>

      {live ? (
        <>
          <View style={[s.grid, stale && { opacity: 0.78 }]}>
            {rows.map((r) => (
              <View key={r.label} style={s.metricItem}>
                <Text style={s.metricLabel}>
                  <r.Icon name={r.name} size={12} color={COLORS.textSecondary} /> {r.label}
                </Text>
                <Text style={[s.metricValue, toneStyle(r.tone)]}>{r.value}</Text>
              </View>
            ))}
          </View>

          <View style={s.alertRow}>
            {stale && (
              <View style={[s.safeBadge, { backgroundColor: 'rgba(100,116,139,0.22)' }]}>
                <Ionicons name="time-outline" size={12} color="#cbd5e1" />
                <Text style={[s.safeBadgeText, { color: '#cbd5e1' }]}> MẤT TÍN HIỆU MỚI · HIỆN SỐ LIỆU CUỐI</Text>
              </View>
            )}
            {live.flameDetected && (
              <View style={s.alertBadge}><Ionicons name="flame" size={12} color="#fca5a5" /><Text style={s.alertBadgeText}> PHÁT HIỆN LỬA</Text></View>
            )}
            {live.shockDetected && (
              <View style={s.alertBadge}><Ionicons name="alert-circle" size={12} color="#fca5a5" /><Text style={s.alertBadgeText}> RUNG CHẤN</Text></View>
            )}
            {live.lightLeakDetected && (
              <View style={s.alertBadge}><Ionicons name="bulb" size={12} color="#fca5a5" /><Text style={s.alertBadgeText}> RÒ SÁNG</Text></View>
            )}
            {!stale && level === 'ok' && (
              <View style={s.safeBadge}><Ionicons name="shield-checkmark" size={12} color={COLORS.success} /><Text style={s.safeBadgeText}> AN TOÀN</Text></View>
            )}
          </View>
        </>
      ) : (
        <View style={s.waitBox}>
          <Ionicons name="radio-outline" size={28} color="#475569" />
          <Text style={s.emptyText}>Đang chờ dữ liệu từ thiết bị ESP32...</Text>
        </View>
      )}
    </TouchableOpacity>
  );
});

export default function DashboardScreen({ navigation }) {
  const { user } = useAuth();
  const { socket, isConnected, latestByDevice } = useSocket();
  const isGuest = user?.role === 'Guest';
  const isStaff = user?.role === 'Admin' || isGuest;

  const [containers, setContainers] = useState([]);
  const [restByDevice, setRestByDevice] = useState({});
  const [trips, setTrips] = useState([]);
  const [tripBusyId, setTripBusyId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const now = useNow(5000);

  const fetchDashboardData = useCallback(async () => {
    try {
      setError(null);
      const tripsPromise = isGuest
        ? Promise.resolve({ data: [] })
        : scheduleApi.getSchedules({ limit: 8 }).catch(() => ({ data: [] }));
      if (isStaff) {
        const [res, allRes, tripsRes] = await Promise.all([
          containerApi.getAllContainers(),
          deviceDataApi.getAllDevicesLatest().catch(() => ({ data: [] })),
          tripsPromise,
        ]);
        setContainers(Array.isArray(res.data) ? res.data : []);
        setTrips(
          (Array.isArray(tripsRes?.data) ? tripsRes.data : []).filter(
            (t) => t.status === 'in_progress' || t.status === 'planned'
          )
        );
        const map = {};
        if (Array.isArray(allRes?.data)) {
          allRes.data.forEach((d) => {
            if (!d?.deviceId) return;
            const ts = d.timestamp ? new Date(d.timestamp).getTime() : 0;
            map[d.deviceId] = { ...d, receivedAt: ts };
          });
        }
        setRestByDevice(map);
      } else {
        try {
          const [res, tripsRes] = await Promise.all([containerApi.getMyContainer(), tripsPromise]);
          setTrips(
            (Array.isArray(tripsRes?.data) ? tripsRes.data : []).filter(
              (t) => t.status === 'in_progress' || t.status === 'planned'
            )
          );
          const c = res.data || null;
          setContainers(c ? [c] : []);
          if (c?.deviceId) {
            const latestRes = await deviceDataApi.getLatestData(c.deviceId).catch(() => null);
            const d = latestRes?.data;
            if (d?.deviceId) {
              const ts = d.timestamp ? new Date(d.timestamp).getTime() : 0;
              setRestByDevice({ [d.deviceId]: { ...d, receivedAt: ts } });
            }
          } else {
            setRestByDevice({});
          }
        } catch (e) {
          if (e.status === 404) {
            const tripsRes = await tripsPromise;
            setTrips(
              (Array.isArray(tripsRes?.data) ? tripsRes.data : []).filter(
                (t) => t.status === 'in_progress' || t.status === 'planned'
              )
            );
            setContainers([]);
            setRestByDevice({});
          } else {
            throw e;
          }
        }
      }
    } catch (e) {
      setError(e.message || 'Không tải được dữ liệu');
    } finally {
      setLoading(false);
    }
  }, [isStaff]);

  useEffect(() => {
    if (!socket) return undefined;
    const onTrip = () => fetchDashboardData();
    socket.on('schedule:updated', onTrip);
    return () => socket.off('schedule:updated', onTrip);
  }, [socket, fetchDashboardData]);

  const handleTripAction = async (trip, nextStatus) => {
    setTripBusyId(trip._id);
    try {
      await scheduleApi.updateStatus(trip._id, nextStatus);
      await fetchDashboardData();
    } catch (e) {
      Alert.alert('Không thể cập nhật chuyến', e.message || 'Thử lại sau');
    } finally {
      setTripBusyId(null);
    }
  };

  // Tải lại mỗi lần quay về màn hình này
  useFocusEffect(
    useCallback(() => {
      fetchDashboardData();
    }, [fetchDashboardData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchDashboardData();
    setRefreshing(false);
  };

  // Danh sách thẻ realtime: theo container; nếu chưa có container thì theo thiết bị đang gửi dữ liệu
  const items = useMemo(
    () =>
      containers.length
        ? containers.slice(0, 5).map((c) => ({ id: c._id, title: c.code || 'Container', deviceId: c.deviceId, container: c }))
        : Object.keys(latestByDevice).slice(0, 5).map((id) => ({ id, title: id, deviceId: id, container: null })),
    [containers, latestByDevice]
  );

  // Số xe đang cảnh báo / nguy hiểm (bỏ qua xe mất tín hiệu)
  const alertCount = useMemo(() => {
    const watched = containers.length ? containers : items;
    return watched.filter((c) => {
      const d = latestByDevice[c.deviceId] || restByDevice[c.deviceId];
      if (!d || now - d.receivedAt > STALE_MS) return false;
      return getLevel(d) !== 'ok';
    }).length;
  }, [containers, items, latestByDevice, restByDevice, now]);

  return (
    <ScrollView
      style={s.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
    >
      {/* Header */}
      <View style={s.header}>
        <View>
          <Text style={s.greeting}>Xin chào,</Text>
          <Text style={s.userName}>{user?.name || 'Người dùng'}</Text>
          <Text style={s.userRole}>{user?.role || 'Driver'}</Text>
        </View>
        <View style={[s.badge, isConnected ? s.badgeOnline : s.badgeOffline]}>
          <View style={[s.dot, isConnected ? s.dotOnline : s.dotOffline]} />
          <Text style={s.badgeText}>{isConnected ? 'LIVE' : 'OFFLINE'}</Text>
        </View>
      </View>

      {/* Lỗi tải dữ liệu */}
      {!!error && (
        <TouchableOpacity style={s.errorBox} onPress={fetchDashboardData} activeOpacity={0.7}>
          <Ionicons name="alert-circle" size={16} color="#fca5a5" />
          <Text style={s.errorText}>{error} — chạm để thử lại</Text>
        </TouchableOpacity>
      )}

      {/* Stats */}
      <View style={s.statsRow}>
        <TouchableOpacity style={s.statCard} onPress={() => navigation.navigate('ContainersTab')} activeOpacity={0.7}>
          <Ionicons name="cube-outline" size={24} color={COLORS.accent} />
          <Text style={s.statNumber}>{loading ? '…' : containers.length}</Text>
          <Text style={s.statLabel}>{isStaff ? 'Tổng container' : 'Container của tôi'}</Text>
        </TouchableOpacity>
        <View style={s.statCard}>
          <Ionicons name="warning-outline" size={24} color={alertCount > 0 ? COLORS.danger : COLORS.success} />
          <Text style={[s.statNumber, alertCount > 0 ? s.textOffline : s.textOnline]}>{alertCount}</Text>
          <Text style={s.statLabel}>Đang cảnh báo</Text>
        </View>
        <View style={s.statCard}>
          <Ionicons name="wifi-outline" size={24} color={isConnected ? COLORS.success : COLORS.danger} />
          <Text style={[s.statNumber, isConnected ? s.textOnline : s.textOffline]}>{isConnected ? 'OK' : '---'}</Text>
          <Text style={s.statLabel}>Kết nối Server</Text>
        </View>
      </View>

      {/* Lịch trình vận chuyển đang chạy / sắp chạy */}
      {trips.length > 0 && (
        <View style={s.section}>
          <Text style={s.sectionTitle}>
            <Ionicons name="navigate-outline" size={14} color={COLORS.textDark} /> LỊCH TRÌNH VẬN CHUYỂN ({trips.length})
          </Text>
          {trips.slice(0, 3).map((t) => {
            const running = t.status === 'in_progress';
            const busy = tripBusyId === t._id;
            return (
              <View
                key={t._id}
                style={[s.telemetryCard, running ? s.cardOk : { borderColor: COLORS.border }]}
              >
                <View style={s.telemetryHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.telemetryTitle}>
                      {t.tripCode} · {t.container?.code || t.containerCode}
                    </Text>
                    <Text style={[s.containerTag, { color: '#fca5a5' }]}>☣️ {t.cargoName}</Text>
                  </View>
                  <View style={[s.badge, running ? s.badgeOnline : { backgroundColor: '#1e3a5f' }]}>
                    <Text style={s.badgeText}>{running ? 'ĐANG CHẠY' : 'SẮP CHẠY'}</Text>
                  </View>
                </View>

                <Text style={{ color: '#cbd5e1', fontSize: 12, lineHeight: 18 }}>
                  📍 {t.origin?.address} → 🏁 {t.destination?.address}
                </Text>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                  <Text style={{ color: COLORS.textMuted, fontSize: 11 }}>
                    {t.distanceKm ? `${t.distanceKm} km · ` : ''}Tài xế: {t.driver?.name || 'Theo xe'}
                  </Text>
                  <TouchableOpacity
                    disabled={busy}
                    onPress={() => handleTripAction(t, running ? 'completed' : 'in_progress')}
                    style={{
                      backgroundColor: running ? '#0284c7' : '#059669',
                      paddingHorizontal: 12,
                      paddingVertical: 6,
                      borderRadius: 8,
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={{ color: '#fff', fontSize: 11, fontWeight: 'bold' }}>
                      {busy ? '...' : running ? 'Hoàn thành' : 'Xuất phát'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {/* Real-time Sensor Data */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>
          <Ionicons name="pulse-outline" size={14} color={COLORS.textDark} /> DỮ LIỆU CẢM BIẾN REAL-TIME
        </Text>

        {items.length > 0 ? (
          items.map((it) => (
            <LiveCard
              key={it.id}
              title={it.title}
              deviceId={it.deviceId}
              live={latestByDevice[it.deviceId] || restByDevice[it.deviceId]}
              onPress={
                it.container
                  ? () => navigation.navigate('ContainersTab', { screen: 'ContainerDetail', params: { container: it.container } })
                  : undefined
              }
            />
          ))
        ) : (
          <View style={s.emptyCard}>
            <Ionicons name="radio-outline" size={36} color="#475569" />
            <Text style={s.emptyText}>
              {loading ? 'Đang tải...' : isStaff ? 'Chưa có container nào' : 'Bạn chưa được gán container'}
            </Text>
            <Text style={s.emptyHint}>WebSocket: {isConnected ? 'Đã kết nối' : 'Chưa kết nối'}</Text>
          </View>
        )}

        {containers.length > 5 && (
          <TouchableOpacity onPress={() => navigation.navigate('ContainersTab')} activeOpacity={0.7}>
            <Text style={s.seeAll}>Xem tất cả {containers.length} container ›</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={{ height: 30 }} />
    </ScrollView>
  );
}