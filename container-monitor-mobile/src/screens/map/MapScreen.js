// src/screens/map/MapScreen.js
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Text, View, TouchableOpacity, ActivityIndicator, ScrollView } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { deviceDataApi } from '../../api/containerApi';
import { useSocket } from '../../context/SocketContext';
import { mapStyles as s } from '../../styles/mapStyles';
import { COLORS } from '../../styles/common';

// Vị trí mặc định: TP.HCM
const DEFAULT_REGION = { latitude: 10.7769, longitude: 106.7009, latitudeDelta: 0.01, longitudeDelta: 0.01 };
const MAX_POINTS = 200;
const MIN_MOVE = 0.00003; // ~3 m: bỏ qua điểm gần như trùng vị trí cũ

const num = (v, d = 1) => (v == null || isNaN(Number(v)) ? '--' : Number(v).toFixed(d));
const tsOf = (d) => new Date(d.timestamp ?? d.receivedAt).getTime();
const clock = (ms) =>
  isNaN(ms) ? '--' : [new Date(ms).getHours(), new Date(ms).getMinutes(), new Date(ms).getSeconds()]
    .map((n) => String(n).padStart(2, '0')).join(':');

// GPS hợp lệ: bỏ qua (0,0) khi module chưa bắt được vệ tinh
const hasFix = (d) => {
  if (!d || d.isValid === false) return false;
  const la = Number(d.latitude);
  const lo = Number(d.longitude);
  return Number.isFinite(la) && Number.isFinite(lo) && (la !== 0 || lo !== 0);
};
const toPoint = (d) => ({
  latitude: Number(d.latitude),
  longitude: Number(d.longitude),
  speed: Number(d.speed) || 0,
  ts: tsOf(d),
});

// Marker tự tắt theo dõi thay đổi giao diện sau khi vẽ xong (đỡ tốn CPU)
function TruckMarker({ coordinate, title, description }) {
  const [track, setTrack] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setTrack(false), 800);
    return () => clearTimeout(t);
  }, []);
  return (
    <Marker coordinate={coordinate} title={title} description={description} tracksViewChanges={track} anchor={{ x: 0.5, y: 0.5 }}>
      <View style={s.markerPin}>
        <Ionicons name="cube" size={16} color="#fff" />
      </View>
    </Marker>
  );
}

export default function MapScreen({ route }) {
  const { container } = route.params || {};
  const deviceId = container?.deviceId;
  const { latestByDevice } = useSocket();
  const live = latestByDevice[deviceId];
  const mapRef = useRef(null);
  const lastRt = useRef(live?.receivedAt ?? 0);

  const [currentPos, setCurrentPos] = useState(null);
  const [routeCoords, setRouteCoords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showRoute, setShowRoute] = useState(true);
  const [following, setFollowing] = useState(true);

  // Lịch sử GPS để vẽ tuyến đường
  const fetchGPSHistory = useCallback(async () => {
    if (!deviceId) { setLoading(false); return; }
    try {
      setError(null);
      const res = await deviceDataApi.getHistoryData(deviceId, 100);
      const points = (Array.isArray(res.data) ? [...res.data] : [])
        .filter(hasFix)
        .sort((a, b) => tsOf(a) - tsOf(b))
        .map(toPoint);
      setRouteCoords(points);
      setCurrentPos(points.length ? points[points.length - 1] : null);
    } catch (e) {
      setError(e.message || 'Không tải được lịch sử GPS');
    } finally {
      setLoading(false);
    }
  }, [deviceId]);

  useEffect(() => { fetchGPSHistory(); }, [fetchGPSHistory]);

  // Vị trí realtime từ socket (đúng thiết bị này)
  useEffect(() => {
    if (!live || live.receivedAt === lastRt.current || !hasFix(live)) return;
    lastRt.current = live.receivedAt;
    const p = toPoint(live);
    setCurrentPos(p);
    setRouteCoords((prev) => {
      const last = prev[prev.length - 1];
      if (last && Math.abs(last.latitude - p.latitude) < MIN_MOVE && Math.abs(last.longitude - p.longitude) < MIN_MOVE) return prev;
      return [...prev, p].slice(-MAX_POINTS);
    });
    if (following) {
      mapRef.current?.animateToRegion(
        { latitude: p.latitude, longitude: p.longitude, latitudeDelta: 0.005, longitudeDelta: 0.005 },
        800
      );
    }
  }, [live, following]);

  // Về vị trí hiện tại và bật chế độ theo xe
  const centerOnCurrent = () => {
    if (!currentPos) return;
    setFollowing(true);
    mapRef.current?.animateToRegion(
      { latitude: currentPos.latitude, longitude: currentPos.longitude, latitudeDelta: 0.005, longitudeDelta: 0.005 },
      500
    );
  };

  // Thu phóng để thấy toàn bộ tuyến đường
  const fitRoute = () => {
    if (routeCoords.length < 2) return;
    setFollowing(false);
    mapRef.current?.fitToCoordinates(routeCoords, {
      edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
      animated: true,
    });
  };

  const initialRegion = currentPos
    ? { latitude: currentPos.latitude, longitude: currentPos.longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 }
    : DEFAULT_REGION;

  if (loading) {
    return (
      <View style={s.center}>
        <ActivityIndicator size="large" color="#38bdf8" />
        <Text style={s.loadingText}>Đang tải dữ liệu GPS...</Text>
      </View>
    );
  }

  return (
    <View style={s.container}>
      {/* Bản đồ */}
      <View style={s.mapWrap}>
        <MapView
          ref={mapRef}
          style={s.map}
          initialRegion={initialRegion}
          mapType="standard"
          showsUserLocation={false}
          showsCompass
          showsScale
          onPanDrag={() => following && setFollowing(false)} // kéo bản đồ → thôi theo xe
        >
          {currentPos && (
            <TruckMarker
              coordinate={currentPos}
              title={container?.code || 'Container'}
              description={`Tốc độ: ${num(currentPos.speed)} km/h`}
            />
          )}

          {routeCoords.length > 1 && (
            <Marker coordinate={routeCoords[0]} title="Điểm xuất phát" description={clock(routeCoords[0].ts)} pinColor="#34d399" />
          )}

          {showRoute && routeCoords.length > 1 && (
            <Polyline coordinates={routeCoords} strokeColor="#38bdf8" strokeWidth={3} />
          )}
        </MapView>

        {/* Nút nổi trên bản đồ */}
        <View style={s.fabCol}>
          <TouchableOpacity onPress={centerOnCurrent} style={[s.fab, following && s.fabActive]} activeOpacity={0.7}>
            <Ionicons name="locate" size={20} color="#38bdf8" />
          </TouchableOpacity>
          <TouchableOpacity onPress={fitRoute} style={s.fab} activeOpacity={0.7}>
            <Ionicons name="resize-outline" size={20} color="#38bdf8" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Panel thông tin GPS */}
      <ScrollView style={s.infoPanel}>
        <View style={s.dragHandle} />

        <View style={s.panelHeader}>
          <View>
            <Text style={s.panelTitle}>
              <Ionicons name="location" size={16} color={COLORS.accent} /> {container?.code || 'Container'}
            </Text>
            <Text style={s.panelSub}>
              Thiết bị: {deviceId || '--'}{currentPos ? `  •  Cập nhật ${clock(currentPos.ts)}` : ''}
            </Text>
          </View>
          <View style={[s.gpsBadge, currentPos ? s.gpsValid : s.gpsInvalid]}>
            <Ionicons name={currentPos ? 'navigate' : 'navigate-outline'} size={12} color="#fff" />
            <Text style={s.gpsBadgeText}>{currentPos ? 'GPS FIX' : 'NO GPS'}</Text>
          </View>
        </View>

        {!!error && (
          <TouchableOpacity style={s.errorBox} onPress={fetchGPSHistory} activeOpacity={0.7}>
            <Ionicons name="alert-circle" size={16} color="#fca5a5" />
            <Text style={s.errorText}>{error} — chạm để thử lại</Text>
          </TouchableOpacity>
        )}

        {/* Grid thông tin */}
        <View style={s.gpsGrid}>
          <View style={s.gpsItem}>
            <Text style={s.gpsLabel}><Ionicons name="location-outline" size={10} color="#64748b" /> Vĩ độ</Text>
            <Text style={s.gpsValue}>{currentPos ? num(currentPos.latitude, 6) : '--'}</Text>
          </View>
          <View style={s.gpsItem}>
            <Text style={s.gpsLabel}><Ionicons name="location-outline" size={10} color="#64748b" /> Kinh độ</Text>
            <Text style={s.gpsValue}>{currentPos ? num(currentPos.longitude, 6) : '--'}</Text>
          </View>
          <View style={s.gpsItem}>
            <Text style={s.gpsLabel}><Ionicons name="speedometer-outline" size={10} color="#64748b" /> Tốc độ</Text>
            <Text style={s.gpsValue}>{currentPos ? num(currentPos.speed) : '0'} km/h</Text>
          </View>
          <View style={s.gpsItem}>
            <Text style={s.gpsLabel}><Ionicons name="trail-sign-outline" size={10} color="#64748b" /> Điểm GPS</Text>
            <Text style={s.gpsValue}>{routeCoords.length}</Text>
          </View>
        </View>

        {/* Nút hành động */}
        <View style={s.actionRow}>
          <TouchableOpacity
            style={[s.actionBtn, showRoute && s.actionBtnPrimary]}
            onPress={() => setShowRoute((v) => !v)}
            activeOpacity={0.7}
          >
            <Ionicons name="git-branch-outline" size={16} color={showRoute ? COLORS.accent : '#94a3b8'} />
            <Text style={[s.actionBtnText, showRoute && s.actionBtnTextPrimary]}>{showRoute ? 'Ẩn tuyến' : 'Hiện tuyến'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[s.actionBtn, s.actionBtnPrimary]} onPress={centerOnCurrent} activeOpacity={0.7}>
            <Ionicons name="locate-outline" size={16} color={COLORS.accent} />
            <Text style={[s.actionBtnText, s.actionBtnTextPrimary]}>Về vị trí hiện tại</Text>
          </TouchableOpacity>
        </View>

        {!currentPos && (
          <View style={s.noGps}>
            <Ionicons name="navigate-outline" size={36} color="#475569" />
            <Text style={s.noGpsText}>
              Đang chờ tín hiệu GPS từ ESP32...{'\n'}Module GPS cần ra ngoài trời để bắt vệ tinh
            </Text>
          </View>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>
    </View>
  );
}