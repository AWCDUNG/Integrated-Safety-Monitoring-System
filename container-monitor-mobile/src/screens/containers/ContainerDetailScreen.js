// src/screens/containers/ContainerDetailScreen.js
import React, { useState, useEffect, useCallback, memo } from 'react';
import {
  Text,
  View,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { deviceDataApi } from '../../api/containerApi';
import { useSocket } from '../../context/SocketContext';
import { containerDetailStyles as s } from '../../styles/containerDetailStyles';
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

const CONTAINER_STATUS_LABELS = {
  active: 'Hoạt động',
  maintenance: 'Đang bảo trì',
  inactive: 'Tạm ngưng',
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

// Khai báo NGOÀI component để không bị huỷ/dựng lại mỗi lần render
const MetricBox = memo(function MetricBox({ Icon, icon, label, value, tone }) {
  return (
    <View style={s.box}>
      <Icon name={icon} size={22} color={COLORS.accent} />
      <Text style={s.boxLabel}>{label}</Text>
      <Text style={[s.boxVal, tone === 'danger' && s.textDanger, tone === 'warn' && s.textCaution]}>{value}</Text>
    </View>
  );
});

export default function ContainerDetailScreen({ route, navigation }) {
  const { container } = route.params || {};
  const deviceId = container?.deviceId;
  const { latestByDevice } = useSocket();

  const [deviceData, setDeviceData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const now = useNow(1000);

  const fetchLatestData = useCallback(async () => {
    if (!deviceId) { setLoading(false); return; }
    try {
      setError(null);
      const res = await deviceDataApi.getLatestData(deviceId);
      setDeviceData(res.data || null);
    } catch (e) {
      if (e.status !== 404) setError(e.message || 'Không tải được dữ liệu'); // 404 = thiết bị chưa gửi gì
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [deviceId]);

  useEffect(() => { fetchLatestData(); }, [fetchLatestData]);

  const onRefresh = () => { setRefreshing(true); fetchLatestData(); };

  // Ưu tiên dữ liệu realtime của ĐÚNG thiết bị này, dự phòng là dữ liệu REST
  const live = latestByDevice[deviceId];
  const d = live || deviceData;
  const updatedAt = live?.receivedAt ?? (deviceData?.timestamp ? new Date(deviceData.timestamp).getTime() : null);
  const stale = !updatedAt || now - updatedAt > STALE_MS;
  const level = d ? (stale ? 'offline' : getLevel(d)) : null;
  const badge = level ? LEVEL[level] : null;

  const driverName = container?.assignedDriver?.name || 'Chưa gán';
  const hasGps = d && d.isValid !== false && (Number(d.latitude) || Number(d.longitude));

  const metrics = d
    ? [
        { Icon: Ionicons, icon: 'thermometer-outline', label: 'Nhiệt độ', value: `${num(d.temperatureIndoor)} °C`, tone: d.temperatureIndoor > 40 ? 'warn' : null },
        { Icon: Ionicons, icon: 'water-outline', label: 'Độ ẩm', value: `${num(d.humidity)} %`, tone: d.humidity > 80 ? 'warn' : null },
        { Icon: Ionicons, icon: 'thermometer-outline', label: 'Điểm sương', value: `${num(d.dewPoint)} °C` },
        { Icon: MaterialCommunityIcons, icon: 'gas-cylinder', label: 'Khí LPG (MQ-2)', value: `${num(d.lpgGas, 0)} ppm`, tone: alertTone(d.mq2_alert) },
        { Icon: MaterialCommunityIcons, icon: 'molecule-co', label: 'Khí CO (MQ-7)', value: `${num(d.coGas, 0)} ppm`, tone: alertTone(d.mq7_danger) },
        { Icon: Ionicons, icon: 'flame-outline', label: 'Cường độ lửa', value: num(d.flameIntensity, 0) },
        { Icon: Ionicons, icon: 'bulb-outline', label: 'Cường độ sáng', value: num(d.lightIntensity, 0) },
        { Icon: MaterialCommunityIcons, icon: 'angle-acute', label: 'Góc nghiêng', value: `${num(d.tiltAngle)}°`, tone: d.tiltAngle > 30 ? 'danger' : d.tiltAngle > 15 ? 'warn' : null },
        { Icon: Ionicons, icon: 'location-outline', label: 'Vị trí GPS', value: hasGps ? `${num(d.latitude, 4)}, ${num(d.longitude, 4)}` : 'Chưa có tín hiệu GPS' },
        { Icon: Ionicons, icon: 'speedometer-outline', label: 'Tốc độ', value: `${num(d.speed)} km/h`, tone: d.speed > 80 ? 'warn' : null },
      ]
    : [];

  return (
    <ScrollView
      style={s.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
    >
      {!!error && (
        <TouchableOpacity style={s.errorBox} onPress={fetchLatestData} activeOpacity={0.7}>
          <Ionicons name="alert-circle" size={16} color="#fca5a5" />
          <Text style={s.errorText}>{error} — chạm để thử lại</Text>
        </TouchableOpacity>
      )}

      {/* Thông tin container */}
      <View style={s.card}>
        <View style={s.headRow}>
          <View style={s.headLeft}>
            <Ionicons name="cube" size={24} color={COLORS.accent} />
            <View>
              <Text style={s.title}>{container?.code || 'Chi tiết Container'}</Text>
              <Text style={s.subTitle}>Thiết bị: {deviceId || '--'}</Text>
            </View>
          </View>
          {badge && (
            <View style={[s.levelBadge, { backgroundColor: badge.bg }]}>
              <Ionicons name={badge.icon} size={12} color={badge.color} />
              <Text style={[s.levelText, { color: badge.color }]}> {badge.label}</Text>
            </View>
          )}
        </View>
        {d && <Text style={s.agoText}>{ago(updatedAt, now)}</Text>}
        <View style={s.divider} />
        {!!container?.name && (
          <View style={s.row}>
            <Text style={s.label}><Ionicons name="pricetag-outline" size={13} color="#94a3b8" /> Tên xe:</Text>
            <Text style={s.value}>{container.name}</Text>
          </View>
        )}
        {!!container?.licensePlate && (
          <View style={s.row}>
            <Text style={s.label}><Ionicons name="car-outline" size={13} color="#94a3b8" /> Biển số:</Text>
            <Text style={s.value}>{container.licensePlate}</Text>
          </View>
        )}
        {!!container?.trackingNumber && (
          <View style={s.row}>
            <Text style={s.label}><Ionicons name="barcode-outline" size={13} color="#94a3b8" /> Mã vận đơn:</Text>
            <Text style={s.value}>#{container.trackingNumber}</Text>
          </View>
        )}
        <View style={s.row}>
          <Text style={s.label}><Ionicons name="person-outline" size={13} color="#94a3b8" /> Tài xế:</Text>
          <Text style={s.value}>{driverName}</Text>
        </View>
        <View style={s.row}>
          <Text style={s.label}><Ionicons name="radio-button-on" size={13} color={COLORS.success} /> Trạng thái:</Text>
          <Text style={[s.value, s.statusVal]}>
            {CONTAINER_STATUS_LABELS[container?.status] || container?.status || 'Hoạt động'}
          </Text>
        </View>
      </View>

      {/* Thông số cảm biến */}
      <View style={s.card}>
        <Text style={s.sectionHeader}>THÔNG SỐ MÔI TRƯỜNG & VẬN HÀNH</Text>
        {loading ? (
          <ActivityIndicator color="#38bdf8" style={{ marginVertical: 20 }} />
        ) : !d ? (
          <View style={s.emptyBox}>
            <Ionicons name="radio-outline" size={32} color="#475569" />
            <Text style={s.emptyText}>
              {deviceId ? 'Thiết bị chưa gửi dữ liệu' : 'Container chưa gắn thiết bị IoT'}
            </Text>
          </View>
        ) : (
          <View style={s.grid}>
            {metrics.map((m) => (
              <MetricBox key={m.label} Icon={m.Icon} icon={m.icon} label={m.label} value={m.value} tone={m.tone} />
            ))}
          </View>
        )}
      </View>

      {/* Trạng thái cảnh báo */}
      {d && (
        <View style={s.card}>
          <Text style={s.sectionHeader}>TRẠNG THÁI CẢNH BÁO</Text>
          <View style={s.statusGrid}>
            <View style={[s.statusItem, d.flameDetected ? s.statusDanger : s.statusSafe]}>
              <Ionicons name={d.flameDetected ? 'flame' : 'shield-checkmark-outline'} size={18} color={d.flameDetected ? '#fca5a5' : COLORS.success} />
              <Text style={s.statusLabel}>{d.flameDetected ? 'Phát hiện lửa!' : 'Không có lửa'}</Text>
            </View>
            <View style={[s.statusItem, d.shockDetected ? s.statusDanger : s.statusSafe]}>
              <Ionicons name={d.shockDetected ? 'alert-circle' : 'shield-checkmark-outline'} size={18} color={d.shockDetected ? '#fca5a5' : COLORS.success} />
              <Text style={s.statusLabel}>{d.shockDetected ? 'Rung chấn mạnh!' : 'Không rung'}</Text>
            </View>
            <View style={[s.statusItem, d.lightLeakDetected ? s.statusDanger : s.statusSafe]}>
              <Ionicons name={d.lightLeakDetected ? 'bulb' : 'shield-checkmark-outline'} size={18} color={d.lightLeakDetected ? '#fca5a5' : COLORS.success} />
              <Text style={s.statusLabel}>{d.lightLeakDetected ? 'Rò rỉ ánh sáng!' : 'Kín sáng'}</Text>
            </View>
            <View style={[s.statusItem, d.vibration ? s.statusWarning : s.statusSafe]}>
              <MaterialCommunityIcons name={d.vibration ? 'vibrate' : 'vibrate-off'} size={18} color={d.vibration ? '#fde68a' : COLORS.success} />
              <Text style={s.statusLabel}>{d.vibration ? 'Đang rung' : 'Ổn định'}</Text>
            </View>
          </View>
          {!!d.motionStatus && (
            <View style={s.motionRow}>
              <Text style={s.motionLabel}><Ionicons name="move-outline" size={13} color="#94a3b8" /> Chuyển động:</Text>
              <Text style={s.motionVal}>{d.motionStatus}</Text>
            </View>
          )}
        </View>
      )}

      {/* Nút xem biểu đồ + bản đồ */}
      {!!deviceId && (
        <View style={s.actionRow}>
          <TouchableOpacity
            style={[s.actionBtn, s.actionBlue]}
            onPress={() => navigation.navigate('SensorCharts', { container })}
            activeOpacity={0.7}
          >
            <Ionicons name="bar-chart-outline" size={16} color="#fff" />
            <Text style={s.actionText}>BIỂU ĐỒ</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.actionBtn, s.actionGreen]}
            onPress={() => navigation.navigate('GPSMap', { container })}
            activeOpacity={0.7}
          >
            <Ionicons name="map-outline" size={16} color="#fff" />
            <Text style={s.actionText}>BẢN ĐỒ GPS</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={{ height: 30 }} />
    </ScrollView>
  );
}