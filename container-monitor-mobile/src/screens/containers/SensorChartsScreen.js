// src/screens/containers/SensorChartsScreen.js
import React, { useState, useEffect, useCallback, useMemo, useRef, memo } from 'react';
import {
  Text,
  View,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { LineChart } from 'react-native-chart-kit';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { deviceDataApi } from '../../api/containerApi';
import { useSocket } from '../../context/SocketContext';
import { chartStyles as s, CHART_CONFIG } from '../../styles/chartStyles';
import { COLORS } from '../../styles/common';

const LIMITS = [20, 50, 100];
const LIVE_APPEND_MS = 5000; // thêm điểm mới từ socket tối đa mỗi 5 giây (tránh vẽ lại liên tục)

// Cấu hình từng biểu đồ. threshold: đường ngưỡng cảnh báo (nếu có)
const CHARTS = [
  { id: 'temp', title: 'Nhiệt độ trong container', sub: 'Cảm biến DHT11/DHT22 - °C', icon: 'thermometer-outline', lib: 'ion', unit: '°C', threshold: 40,
    fields: [{ key: 'temperatureIndoor', rgb: '239, 68, 68' }] },
  { id: 'hum', title: 'Độ ẩm không khí', sub: 'Cảm biến DHT11/DHT22 - %', icon: 'water-outline', lib: 'ion', unit: '%', threshold: 80,
    fields: [{ key: 'humidity', rgb: '56, 189, 248' }] },
  { id: 'gas', title: 'Nồng độ khí gas', sub: 'LPG (MQ-2) & CO (MQ-7)', icon: 'gas-cylinder', lib: 'mci', unit: 'ppm',
    fields: [{ key: 'lpgGas', label: 'LPG', rgb: '245, 158, 11' }, { key: 'coGas', label: 'CO', rgb: '148, 163, 184' }] },
  { id: 'tilt', title: 'Góc nghiêng container', sub: 'MPU6050 - Cảnh báo > 15°', icon: 'angle-acute', lib: 'mci', unit: '°', threshold: 15,
    fields: [{ key: 'tiltAngle', rgb: '168, 85, 247' }] },
  { id: 'speed', title: 'Tốc độ di chuyển', sub: 'GPS Module - km/h', icon: 'speedometer-outline', lib: 'ion', unit: 'km/h',
    fields: [{ key: 'speed', rgb: '34, 197, 94' }] },
  { id: 'flame', title: 'Cường độ ngọn lửa', sub: 'Flame Sensor - 100 khi phát hiện lửa', icon: 'flame-outline', lib: 'ion', unit: '',
    fields: [{ key: 'flameIntensity', rgb: '251, 146, 60' }] },
  { id: 'light', title: 'Cường độ ánh sáng', sub: 'LDR Sensor - Phát hiện rò sáng', icon: 'bulb-outline', lib: 'ion', unit: '',
    fields: [{ key: 'lightIntensity', rgb: '250, 204, 21' }] },
];

// Model DeviceData lưu thời gian ở `timestamp` (gói socket thì chỉ có receivedAt)
const tsOf = (d) => new Date(d.timestamp ?? d.receivedAt).getTime();

const hhmm = (ms) => {
  const t = new Date(ms);
  return `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
};

// Chỉ hiện ~5 nhãn thời gian để không chồng chéo
const buildLabels = (rows) => {
  if (!rows.length) return [''];
  const step = Math.max(1, Math.floor(rows.length / 5));
  return rows.map((d, i) => (i % step === 0 ? hhmm(tsOf(d)) : ''));
};

const series = (rows, key) => {
  const firstValid = rows.map((d) => d[key]).find((v) => typeof v === 'number' && Number.isFinite(v));
  let carry = firstValid !== undefined ? firstValid : 0;
  return rows.map((d) => {
    const raw = d[key];
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      carry = raw;
      return raw;
    }
    return carry;
  });
};

// Mỗi biểu đồ là 1 component memo: chỉ vẽ lại khi dữ liệu của nó đổi
const LineCard = memo(function LineCard({ title, sub, icon, lib, unit, rgb, labels, datasets, legend, width }) {
  const Icon = lib === 'mci' ? MaterialCommunityIcons : Ionicons;
  const config = useMemo(
    () => ({
      ...CHART_CONFIG,
      color: (o = 1) => `rgba(${rgb}, ${o})`,
      propsForDots: { ...CHART_CONFIG.propsForDots, stroke: `rgb(${rgb})` },
    }),
    [rgb]
  );

  return (
    <View style={s.chartCard}>
      <View style={s.chartHead}>
        <Icon name={icon} size={18} color={`rgb(${rgb})`} />
        <View>
          <Text style={s.chartTitle}>{title}</Text>
          <Text style={s.chartSub}>{sub}</Text>
        </View>
      </View>
      <LineChart
        data={{ labels, datasets, legend }}
        width={width}
        height={180}
        chartConfig={config}
        bezier
        style={s.chartInner}
        withOuterLines={false}
        yAxisSuffix={unit ? ` ${unit}` : ''}
        fromZero={false}
      />
    </View>
  );
});

export default function SensorChartsScreen({ route }) {
  const { container } = route.params || {};
  const deviceId = container?.deviceId;
  const { width } = useWindowDimensions();
  const chartWidth = width - 64;
  const { latestByDevice } = useSocket();
  const live = latestByDevice[deviceId];

  const [historyData, setHistoryData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [limit, setLimit] = useState(20);
  const reqId = useRef(0);
  const lastRt = useRef(live?.receivedAt ?? 0); // mốc gói realtime đã thêm gần nhất

  const fetchHistory = useCallback(async () => {
    if (!deviceId) { setLoading(false); return; }
    const id = ++reqId.current;
    try {
      setError(null);
      const res = await deviceDataApi.getHistoryData(deviceId, limit);
      if (id !== reqId.current) return; // bỏ qua phản hồi cũ (bấm chip liên tục)
      const rows = Array.isArray(res.data) ? [...res.data] : [];
      rows.sort((a, b) => tsOf(a) - tsOf(b)); // cũ → mới
      setHistoryData(rows);
    } catch (e) {
      if (id === reqId.current) setError(e.message || 'Không tải được lịch sử cảm biến');
    } finally {
      if (id === reqId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [deviceId, limit]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  // Biểu đồ chạy liên tục: thêm điểm mới từ socket (tối đa mỗi LIVE_APPEND_MS)
  useEffect(() => {
    if (!live || live.receivedAt - lastRt.current < LIVE_APPEND_MS) return;
    lastRt.current = live.receivedAt;
    setHistoryData((prev) => (prev.length ? [...prev, live].slice(-limit) : prev));
  }, [live, limit]);

  const onRefresh = () => { setRefreshing(true); fetchHistory(); };

  const charts = useMemo(() => {
    if (historyData.length < 2) return []; // chart-kit lỗi NaN khi chỉ có 1 điểm
    const labels = buildLabels(historyData);
    return CHARTS.map((c) => {
      const datasets = c.fields.map((f) => ({
        data: series(historyData, f.key),
        color: (o = 1) => `rgba(${f.rgb}, ${o})`,
        strokeWidth: 2,
      }));
      if (c.threshold != null) {
        datasets.push({
          data: historyData.map(() => c.threshold),
          color: (o = 1) => `rgba(239, 68, 68, ${o * 0.6})`,
          strokeWidth: 1,
          withDots: false,
        });
      }
      // chart-kit lỗi NaN khi mọi giá trị bằng nhau → lệch nhẹ 1 điểm
      const all = datasets.flatMap((ds) => ds.data);
      if (Math.min(...all) === Math.max(...all)) datasets[0].data[0] += 0.01;

      return {
        id: c.id, title: c.title, sub: c.sub, icon: c.icon, lib: c.lib, unit: c.unit,
        rgb: c.fields[0].rgb, labels, datasets,
        legend: c.fields.length > 1 ? c.fields.map((f) => f.label) : undefined,
      };
    });
  }, [historyData]);

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#38bdf8" />
        <Text style={s.loadingText}>Đang tải lịch sử cảm biến...</Text>
      </View>
    );
  }

  if (error && historyData.length === 0) {
    return (
      <View style={s.center}>
        <Ionicons name="cloud-offline-outline" size={48} color="#475569" />
        <Text style={s.emptyTitle}>Không tải được dữ liệu</Text>
        <Text style={s.emptySub}>{error}</Text>
        <TouchableOpacity style={s.retryBtn} onPress={() => { setLoading(true); fetchHistory(); }}>
          <Ionicons name="refresh" size={16} color="#fff" />
          <Text style={s.retryText}> Thử lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView
      style={s.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#38bdf8" />}
    >
      {/* Header */}
      <View style={s.headerRow}>
        <Text style={s.deviceTag}>
          <Ionicons name="hardware-chip-outline" size={14} color={COLORS.accent} /> {deviceId || '---'}
        </Text>
        <Text style={s.recordCount}>{historyData.length} bản ghi</Text>
      </View>

      {/* Chip chọn số lượng mẫu */}
      <View style={s.chipRow}>
        {LIMITS.map((n) => (
          <TouchableOpacity
            key={n}
            style={[s.chip, limit === n && s.chipActive]}
            onPress={() => setLimit(n)}
            activeOpacity={0.7}
          >
            <Text style={[s.chipText, limit === n && s.chipTextActive]}>{n} mẫu</Text>
          </TouchableOpacity>
        ))}
      </View>

      {charts.length > 0 ? (
        charts.map((c) => <LineCard key={c.id} {...c} width={chartWidth} />)
      ) : (
        <View style={s.emptyContainer}>
          <Ionicons name="bar-chart-outline" size={48} color="#475569" />
          <Text style={s.emptyTitle}>Chưa đủ dữ liệu để vẽ biểu đồ</Text>
          <Text style={s.emptySub}>Cần ít nhất 2 bản ghi. ESP32 cần gửi dữ liệu cảm biến trước.</Text>
        </View>
      )}

      <View style={{ height: 30 }} />
    </ScrollView>
  );
}