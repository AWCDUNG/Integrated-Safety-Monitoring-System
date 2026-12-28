// src/pages/motion/MotionPage.jsx
// Giám sát Động học & Chấn động — Thước thủy điện tử 2 trục (Roll/Pitch), góc nghiêng, rung lắc & xung va đập
import { useEffect, useMemo, useState } from 'react';
import {
  Vibrate,
  Compass,
  Gauge,
  Zap,
  Activity,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  MoveHorizontal,
  MoveVertical,
} from 'lucide-react';
import StatCard from '../../components/ui/StatCard';
import SensorPage from '../../components/ui/SensorPage';
import Trend from '../../components/ui/Trend';
import {
  AlarmToggleButton,
  SafetyBanner,
  ChartCard,
  EventStripTimeline,
  SessionStatsCard,
  EventLogCard,
} from '../../components/ui/MonitorWidgets';
import useSensorData from '../../hooks/useSensorData';
import useDeviceHistory from '../../hooks/useDeviceHistory';
import { usePersistentState, getPersistentValue, setPersistentValue } from '../../hooks/usePersistentState';
import { useThresholds, worse } from '../../lib/thresholds';
import { downloadCsvFile } from '../../lib/csv';
import { beep } from '../../lib/beep';

const MAX_POINTS = 120;
const LEVEL_RANGE = 30; // ±30° trên thước thủy điện tử

const mapMotionRecord = (d) => {
  const ts = d.timestamp ? new Date(d.timestamp).getTime() : Date.now();
  return {
    t: Number.isFinite(ts) ? ts : Date.now(),
    tilt: d.tiltAngle,
    speed: d.speed,
    roll: d.roll,
    pitch: d.pitch,
    shock: Boolean(d.shockDetected),
    vib: Boolean(d.vibration),
    status: d.motionStatus,
  };
};

const SERIES = {
  tilt: { label: 'Góc nghiêng tổng', unit: '°', color: '#8b5cf6', icon: Compass },
  speed: { label: 'Tốc độ hành trình', unit: 'km/h', color: '#2563eb', icon: Gauge },
  roll: { label: 'Nghiêng ngang (Roll)', unit: '°', color: '#f97316', icon: MoveHorizontal },
  pitch: { label: 'Nghiêng dọc (Pitch)', unit: '°', color: '#0d9488', icon: MoveVertical },
};

const CHART_TABS = [
  { id: 'tilt', label: 'Góc nghiêng tổng', series: ['tilt'] },
  { id: 'rp', label: 'Trục Roll & Pitch', series: ['roll', 'pitch'] },
  { id: 'speed', label: 'Tốc độ di chuyển', series: ['speed'] },
];

const LEVELS = [
  {
    status: 'ok',
    label: 'Khung gầm & thùng container cân bằng ổn định',
    tip: 'Độ nghiêng và rung động nằm trong giới hạn vận hành bình thường.',
    Icon: ShieldCheck,
  },
  {
    status: 'warning',
    label: 'Cảnh báo: Ghi nhận rung lắc mạnh hoặc độ nghiêng vượt mức chú ý',
    tip: 'Giảm tốc độ khi vào cua / đường xấu để tránh xô lệch các kiện hàng nguy hiểm.',
    Icon: AlertTriangle,
  },
  {
    status: 'danger',
    label: 'Nguy hiểm khẩn cấp: Phát hiện xung va đập mạnh hoặc nguy cơ lật xe!',
    tip: 'Liên hệ tài xế kiểm tra ngay kết cấu thùng hàng và tình trạng rò rỉ sau chấn động!',
    Icon: ShieldAlert,
  },
];

const rankOf = (s) => {
  const v = String(s ?? '').toLowerCase();
  if (/danger|critical|alarm|nguy/.test(v)) return 2;
  if (/warn|caution|cảnh/.test(v)) return 1;
  return 0;
};

const fmt = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '—');
const timeStr = (t) => new Date(t).toLocaleTimeString('vi-VN');
const pctOf = (v, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, (Math.abs(v) / max) * 100)) : null);
const makeCsvName = (dev) => `chuyen-dong-${dev || 'device'}-${Date.now()}.csv`;

const agoStr = (t, now) => {
  if (!t) return 'Chưa phát sinh';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  return `${Math.floor(s / 3600)} giờ trước`;
};

/**
 * Thước thủy điện tử 2 trục (Electronic Bullseye Clinometer)
 */
const LevelGauge = ({ roll, pitch, trail = [] }) => {
  const S = 210;
  const C = S / 2;
  const R = 86;
  const clamp = (v) => Math.max(-LEVEL_RANGE, Math.min(LEVEL_RANGE, v));
  const px = (r) => C + (clamp(r) / LEVEL_RANGE) * R;
  const py = (p) => C + (clamp(p) / LEVEL_RANGE) * R;
  const has = typeof roll === 'number' && typeof pitch === 'number';
  const isDanger = has && (Math.abs(roll) > 25 || Math.abs(pitch) > 25);
  const isWarn = has && !isDanger && (Math.abs(roll) > 15 || Math.abs(pitch) > 15);
  const dotColor = isDanger ? '#ef4444' : isWarn ? '#f59e0b' : '#10b981';

  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="w-44 h-44 mx-auto select-none">
      {/* Vòng ngoài ±30° */}
      <circle cx={C} cy={C} r={R} className="fill-slate-50 dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1.5" />
      {/* Vòng cảnh báo ±15° */}
      <circle cx={C} cy={C} r={R * 0.5} fill="none" stroke="#f59e0b" strokeOpacity="0.45" strokeDasharray="4 3" />
      {/* Vòng tâm ±5° */}
      <circle cx={C} cy={C} r={R * 0.18} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth="1" />

      {/* Trục tọa độ */}
      <line x1={C - R} x2={C + R} y1={C} y2={C} stroke="#e2e8f0" strokeWidth="1" />
      <line x1={C} x2={C} y1={C - R} y2={C + R} stroke="#e2e8f0" strokeWidth="1" />

      {/* Quỹ đạo 30 mẫu gần nhất */}
      {trail.map((p, i) =>
        typeof p.roll === 'number' && typeof p.pitch === 'number' ? (
          <circle
            key={i}
            cx={px(p.roll)}
            cy={py(p.pitch)}
            r="2.2"
            fill="#6366f1"
            opacity={0.1 + (i / Math.max(trail.length, 1)) * 0.35}
          />
        ) : null
      )}

      {/* Bọt thủy hiện tại hoặc vòng tâm chờ */}
      {has ? (
        <g>
          <circle cx={px(roll)} cy={py(pitch)} r="13" fill={dotColor} opacity="0.18" />
          <circle cx={px(roll)} cy={py(pitch)} r="7.5" fill={dotColor} stroke="#ffffff" strokeWidth="2" />
        </g>
      ) : (
        <circle cx={C} cy={C} r="7" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="3 2" />
      )}

      {/* Nhãn trục */}
      <text x={C} y={13} textAnchor="middle" fontSize="9" fontFamily="Space Mono, monospace" fill="#94a3b8">
        +30° PITCH
      </text>
      <text x={C} y={S - 5} textAnchor="middle" fontSize="9" fontFamily="Space Mono, monospace" fill="#94a3b8">
        -30°
      </text>
      <text x={S - 4} y={C - 4} textAnchor="end" fontSize="9" fontFamily="Space Mono, monospace" fill="#94a3b8">
        +30°
      </text>
      <text x={4} y={C - 4} textAnchor="start" fontSize="9" fontFamily="Space Mono, monospace" fill="#94a3b8">
        -30°
      </text>
    </svg>
  );
};

const MotionPage = () => {
  const sensor = useSensorData();
  const { data, selectedDevice } = sensor;
  const { values: thresholdValues, statusOf, hint } = useThresholds();
  const devKey = selectedDevice || 'none';

  const hasData = Boolean(data && (!selectedDevice || !data.deviceId || data.deviceId === selectedDevice));
  const shock = Boolean(data?.shockDetected);
  const vib = Boolean(data?.vibration);
  const deviceStatus = hasData ? (shock ? 'danger' : data?.motionStatus === 'RUNG_NHE' ? 'warning' : 'ok') : 'neutral';
  const tiltStatus = hasData ? worse(deviceStatus, statusOf('tiltAngle', data?.tiltAngle)) : 'neutral';
  const speedStatus = hasData ? statusOf('speed', data?.speed) : 'neutral';

  const overall = hasData ? Math.max(rankOf(deviceStatus), rankOf(tiltStatus), rankOf(speedStatus), vib ? 1 : 0) : 0;
  const level = hasData
    ? LEVELS[overall]
    : {
        status: 'neutral',
        label: 'Chế độ chờ tín hiệu cảm biến gia tốc & con quay hồi chuyển',
        tip: 'Thước thủy Roll/Pitch, đồng hồ tốc độ và bộ đếm va đập sẽ hoạt động ngay khi thiết bị gửi mẫu.',
        Icon: Compass,
      };

  const { history, setHistory, paused, setPaused } = useDeviceHistory('motion', selectedDevice, data, mapMotionRecord, MAX_POINTS);
  const [tab, setTab] = usePersistentState('motion:tab', 'tilt');
  const [events, setEvents] = usePersistentState(`motion:events:${devKey}`, []);
  const [alarmOn, setAlarmOn] = usePersistentState('motion:alarmOn', false);
  const [now, setNow] = useState(() => Date.now());
  const [counts, setCounts] = usePersistentState(`motion:counts:${devKey}`, {
    shock: 0,
    vib: 0,
    lastShock: null,
    lastVib: null,
  });

  const hasActiveTimers = Boolean(counts.lastShock || counts.lastVib);
  useEffect(() => {
    if (!hasActiveTimers) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasActiveTimers]);

  const motionStatusVal = data?.motionStatus ?? '—';

  useEffect(() => {
    if (!hasData || paused) return;
    const cur = { shock, vib, status: motionStatusVal };
    const prevKey = `motion:prev:${devKey}`;
    const prev = getPersistentValue(prevKey, null);
    const t = Date.now();
    if (prev) {
      const add = [];
      if (prev.shock !== cur.shock) {
        add.push({ t, rank: cur.shock ? 2 : 0, text: cur.shock ? 'Ghi nhận xung va đập mạnh!' : 'Đã ổn định sau va đập' });
        if (cur.shock) setCounts((c) => ({ ...c, shock: c.shock + 1, lastShock: t }));
      }
      if (prev.vib !== cur.vib) {
        add.push({ t, rank: cur.vib ? 1 : 0, text: cur.vib ? 'Bắt đầu dao động rung' : 'Hết rung lắc' });
        if (cur.vib) setCounts((c) => ({ ...c, vib: c.vib + 1, lastVib: t }));
      }
      if (prev.status !== cur.status) {
        add.push({
          t,
          rank: rankOf(cur.status === 'RUNG_NHE' ? 'warning' : 'ok'),
          text: `Trạng thái động học: ${prev.status} → ${cur.status}`,
        });
      }
      if (add.length) setEvents((e) => [...add, ...e].slice(0, 40));
    } else {
      if (cur.shock) setCounts((c) => ({ ...c, shock: c.shock + 1, lastShock: t }));
      if (cur.vib) setCounts((c) => ({ ...c, vib: c.vib + 1, lastVib: t }));
    }
    setPersistentValue(prevKey, cur);
  }, [devKey, shock, vib, motionStatusVal, hasData, paused, setCounts, setEvents]);

  useEffect(() => {
    if (!hasData) return;
    const overallKey = `motion:prevOverall:${devKey}`;
    const prevO = getPersistentValue(overallKey, 0);
    if (alarmOn && !paused && overall === 2 && prevO < 2) beep();
    setPersistentValue(overallKey, overall);
  }, [devKey, hasData, overall, alarmOn, paused]);

  const prev = history.length >= 2 ? history[history.length - 2] : null;
  const last = history.length ? history[history.length - 1] : null;

  const stats = useMemo(() => {
    const out = {};
    Object.keys(SERIES).forEach((k) => {
      const arr = history.map((p) => p[k]).filter((v) => typeof v === 'number');
      out[k] = arr.length
        ? { min: Math.min(...arr), max: Math.max(...arr), avg: arr.reduce((a, b) => a + b, 0) / arr.length }
        : null;
    });
    out.shockSamples = history.filter((p) => p.shock).length;
    out.vibSamples = history.filter((p) => p.vib).length;
    return out;
  }, [history]);

  const speedMax = Math.max(120, stats.speed?.max ?? 0);
  const speedPct = typeof data?.speed === 'number' ? Math.min(100, Math.max(0, (data.speed / speedMax) * 100)) : 0;

  const exportCsv = () => {
    const rows = [
      'Thời gian,Góc nghiêng (°),Tốc độ (km/h),Roll (°),Pitch (°),Va đập,Rung,Trạng thái',
      ...history.map(
        (p) =>
          `${new Date(p.t).toISOString()},${p.tilt ?? ''},${p.speed ?? ''},${p.roll ?? ''},${p.pitch ?? ''},${
            p.shock ? 1 : 0
          },${p.vib ? 1 : 0},${p.status ?? ''}`
      ),
    ];
    downloadCsvFile(makeCsvName(selectedDevice), rows);
  };

  const activeTab = CHART_TABS.find((t) => t.id === tab) || CHART_TABS[0];

  return (
    <SensorPage
      {...sensor}
      icon={Vibrate}
      title="Giám sát Động học & Chấn động"
      description="Theo dõi góc nghiêng 2 trục Roll/Pitch, vận tốc hành trình, rung động mặt đường và xung va đập cơ học"
      actions={
        <AlarmToggleButton
          alarmOn={alarmOn}
          onToggle={() =>
            setAlarmOn((a) => {
              if (!a) beep();
              return !a;
            })
          }
        />
      }
    >
      <div className="space-y-5">
        {/* Dải tổng hợp trạng thái chuyển động */}
        <SafetyBanner
          icon={level.Icon}
          status={level.status}
          title={level.label}
          subtitle={level.tip}
          badges={
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
              Roll {fmt(data?.roll)}° · Pitch {fmt(data?.pitch)}°
            </span>
          }
        />

        {/* 4 Thẻ chỉ số chính đồng bộ chiều cao */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={Compass}
            label="Góc nghiêng tổng hợp"
            value={typeof data?.tiltAngle === 'number' ? data.tiltAngle.toFixed(1) : null}
            unit="°"
            status={tiltStatus}
            progress={pctOf(data?.tiltAngle, 45)}
            warnAt={pctOf(thresholdValues.tiltAngle?.warning, 45)}
            dangerAt={pctOf(thresholdValues.tiltAngle?.danger, 45)}
            subtitle={hint('tiltAngle')}
            footerLabel="So với mẫu trước"
            footerRight={<Trend cur={last?.tilt} prev={prev?.tilt} unit="°" upIsBad />}
          />

          <StatCard
            icon={Gauge}
            label="Tốc độ hành trình"
            value={typeof data?.speed === 'number' ? data.speed.toFixed(1) : null}
            unit="km/h"
            status={speedStatus}
            progress={pctOf(data?.speed, 120)}
            warnAt={pctOf(thresholdValues.speed?.warning, 120)}
            dangerAt={pctOf(thresholdValues.speed?.danger, 120)}
            subtitle={hint('speed')}
            footerLabel="So với mẫu trước"
            footerRight={<Trend cur={last?.speed} prev={prev?.speed} unit="km/h" upIsBad />}
          />

          <StatCard
            icon={Zap}
            label="Cảm biến xung va đập"
            value={!hasData ? null : shock ? 'VA ĐẬP!' : 'ỔN ĐỊNH'}
            status={!hasData ? 'neutral' : shock ? 'danger' : 'ok'}
            progress={!hasData ? null : shock ? 100 : 0}
            subtitle={shock ? 'Phát hiện xung chấn động lớn!' : 'Không có xung va chạm bất thường'}
            footerLabel="Tổng va đập phiên"
            footerRight={<span className="font-mono text-[11px] font-bold text-slate-700">{counts.shock} lần</span>}
          />

          <StatCard
            icon={Activity}
            label="Trạng thái rung động"
            value={hasData ? data?.motionStatus || 'Ổn định' : null}
            status={deviceStatus}
            progress={!hasData ? null : vib ? 65 : 10}
            subtitle={!hasData ? 'Đang chờ tín hiệu gia tốc' : vib ? 'Đang ghi nhận rung lắc nhẹ' : 'Khung xe êm ổn định'}
            footerLabel="Tổng đợt rung phiên"
            footerRight={<span className="font-mono text-[11px] font-bold text-slate-700">{counts.vib} lần</span>}
          />
        </div>

        {/* 3 Khung khí cụ chuyên dụng: Thước thủy 2D + Thanh tốc độ + Bộ đếm chấn động */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 1. Thước thủy điện tử */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Compass className="size-4 text-indigo-600 dark:text-indigo-400" />
                Thước thủy 2 trục
              </span>
              <span className="font-mono text-[10px] text-slate-400">±{LEVEL_RANGE}°</span>
            </div>

            <div className="my-2">
              <LevelGauge roll={data?.roll} pitch={data?.pitch} trail={history.slice(-30)} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Roll (Ngang)</div>
                <div className="font-mono text-sm font-bold text-slate-800 tabular-nums">{fmt(data?.roll)}°</div>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-center">
                <div className="text-[10px] font-semibold uppercase text-slate-400">Pitch (Dọc)</div>
                <div className="font-mono text-sm font-bold text-slate-800 tabular-nums">{fmt(data?.pitch)}°</div>
              </div>
            </div>
          </div>

          {/* 2. Phân tích tốc độ phiên */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <Gauge className="size-4 text-blue-600 dark:text-blue-400" />
                  Phân tích tốc độ phiên
                </span>
                <span className="font-mono text-[11px] text-slate-400">Max {speedMax.toFixed(0)} km/h</span>
              </div>

              <div className="mt-4 flex items-baseline gap-2">
                <span className="font-mono text-4xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {fmt(data?.speed)}
                </span>
                <span className="text-sm font-semibold text-slate-400">km/h</span>
              </div>

              <div className="mt-4">
                <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      data?.speed >= (thresholdValues.speed?.danger ?? 80)
                        ? 'bg-rose-500'
                        : data?.speed >= (thresholdValues.speed?.warning ?? 60)
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                    }`}
                    style={{ width: `${speedPct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-400">
                  <span>0</span>
                  <span>Cảnh báo {thresholdValues.speed?.warning ?? 60}</span>
                  <span>Nguy hiểm {thresholdValues.speed?.danger ?? 80}</span>
                  <span>{speedMax.toFixed(0)}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Vận tốc trung bình</div>
                <div className="mt-0.5 font-mono text-base font-bold text-slate-800 tabular-nums">
                  {fmt(stats.speed?.avg)} <span className="text-[10px] font-normal text-slate-400">km/h</span>
                </div>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Vận tốc cực đại</div>
                <div className="mt-0.5 font-mono text-base font-bold text-slate-800 tabular-nums">
                  {fmt(stats.speed?.max)} <span className="text-[10px] font-normal text-slate-400">km/h</span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Bộ đếm chấn động trong phiên */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Zap className="size-4 text-amber-500" />
                Tổng kết chấn động phiên
              </span>
              <span className="font-mono text-[11px] text-slate-400">{history.length} mẫu</span>
            </div>

            <div className="my-3 space-y-2.5">
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`grid size-8 place-items-center rounded-lg border ${
                      counts.shock
                        ? 'border-rose-200 bg-rose-50 text-rose-600'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    <Zap className="size-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800">Xung va đập mạnh</div>
                    <div className="text-[11px] text-slate-400">{agoStr(counts.lastShock, now)}</div>
                  </div>
                </div>
                <span
                  className={`font-mono text-lg font-bold tabular-nums ${
                    counts.shock ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {counts.shock}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`grid size-8 place-items-center rounded-lg border ${
                      counts.vib
                        ? 'border-amber-200 bg-amber-50 text-amber-600'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    <Vibrate className="size-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-800">Đợt rung lắc</div>
                    <div className="text-[11px] text-slate-400">{agoStr(counts.lastVib, now)}</div>
                  </div>
                </div>
                <span
                  className={`font-mono text-lg font-bold tabular-nums ${
                    counts.vib ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {counts.vib}
                </span>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-2.5 flex justify-between text-[11px] text-slate-400 font-mono">
              <span>Mẫu va đập: {stats.shockSamples}</span>
              <span>Mẫu rung: {stats.vibSamples}</span>
            </div>
          </div>
        </div>

        {/* Biểu đồ + Băng sự kiện */}
        <ChartCard
          title="Đồ thị động học theo thời gian"
          tabs={CHART_TABS}
          activeTabId={activeTab.id}
          onTabChange={setTab}
          points={history}
          maxPoints={MAX_POINTS}
          seriesKeys={activeTab.series}
          metrics={SERIES}
          timeStr={timeStr}
          paused={paused}
          onTogglePause={() => setPaused((p) => !p)}
          onExportCsv={exportCsv}
          onClear={() => {
            setHistory([]);
            setEvents([]);
            setCounts({ shock: 0, vib: 0, lastShock: null, lastVib: null });
          }}
        >
          <div className="border-t border-slate-100 pt-3.5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
              Băng ghi chấn động nhị phân theo mẫu
            </div>
            <EventStripTimeline points={history} field="shock" color="#ef4444" label="Xung va đập" />
            <EventStripTimeline points={history} field="vib" color="#f59e0b" label="Rung lắc" />
          </div>
        </ChartCard>

        {/* Bảng thống kê + Nhật ký */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SessionStatsCard
            rows={Object.entries(SERIES).map(([k, m]) => ({
              key: k,
              label: m.label,
              unit: m.unit,
              color: m.color,
              icon: m.icon,
              stat: stats[k],
            }))}
            sampleCount={history.length}
          />

          <EventLogCard
            title="Nhật ký chấn động & nghiêng thùng"
            events={events}
            timeStr={timeStr}
            emptyText="Phương tiện di chuyển cân bằng, chưa ghi nhận xung va đập hay biến động trạng thái."
          />
        </div>
      </div>
    </SensorPage>
  );
};

export default MotionPage;
