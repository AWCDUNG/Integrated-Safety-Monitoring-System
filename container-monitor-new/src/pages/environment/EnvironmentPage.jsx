// src/pages/environment/EnvironmentPage.jsx
// Giám sát Môi trường trong thùng container — Nhiệt độ, Độ ẩm, Điểm sương & Nguy cơ ngưng tụ
import { useEffect, useMemo } from 'react';
import {
  CloudSun,
  Thermometer,
  Droplets,
  CloudRain,
  Eye,
  Gauge,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';
import StatCard from '../../components/ui/StatCard';
import SensorPage from '../../components/ui/SensorPage';
import Trend from '../../components/ui/Trend';
import TelemetryGauge from '../../components/ui/TelemetryGauge';
import {
  SafetyBanner,
  ChartCard,
  SessionStatsCard,
  EventLogCard,
} from '../../components/ui/MonitorWidgets';
import useSensorData from '../../hooks/useSensorData';
import useDeviceHistory from '../../hooks/useDeviceHistory';
import { usePersistentState, getPersistentValue, setPersistentValue } from '../../hooks/usePersistentState';
import { useThresholds, worse } from '../../lib/thresholds';
import { downloadCsvFile } from '../../lib/csv';

const MAX_POINTS = 120;

const mapEnvRecord = (d) => {
  const { temperatureIndoor: temp, humidity: hum, dewPoint: dew } = d;
  if (typeof temp !== 'number' || typeof hum !== 'number') return null;
  const ts = d.timestamp ? new Date(d.timestamp).getTime() : Date.now();
  return { t: Number.isFinite(ts) ? ts : Date.now(), temp, hum, dew };
};

const METRICS = {
  temp: { label: 'Nhiệt độ thùng', unit: '°C', color: '#ef4444', icon: Thermometer, field: 'temperatureIndoor' },
  hum: { label: 'Độ ẩm không khí', unit: '%', color: '#2563eb', icon: Droplets, field: 'humidity' },
  dew: { label: 'Điểm sương', unit: '°C', color: '#0d9488', icon: CloudRain, field: 'dewPoint' },
};

const CHART_TABS = [
  { id: 'temp', label: 'Nhiệt độ', series: ['temp'] },
  { id: 'hum', label: 'Độ ẩm', series: ['hum'] },
  { id: 'dew', label: 'Điểm sương', series: ['dew'] },
  { id: 'cmp', label: 'Tương quan Nhiệt độ & Điểm sương', series: ['temp', 'dew'] },
];

const timeStr = (t) => new Date(t).toLocaleTimeString('vi-VN');
const pctOf = (v, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, (v / max) * 100)) : null);
const makeCsvName = (dev) => `moi-truong-${dev || 'device'}-${Date.now()}.csv`;

const evalCondensation = (margin) => {
  if (margin == null) {
    return {
      level: 'Chờ dữ liệu',
      tone: 'text-slate-600',
      badge: 'bg-slate-100 text-slate-600 border-slate-200',
      bar: 'bg-slate-300',
      tip: 'Tự động tính toán rủi ro đọng sương ngay khi nhận mẫu nhiệt độ và điểm sương.',
    };
  }
  if (margin < 2) {
    return {
      level: 'Nguy cơ cao',
      tone: 'text-rose-600 dark:text-rose-400',
      badge: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200',
      bar: 'bg-rose-500',
      tip: 'Chênh lệch T − Td quá hẹp (< 2°C), hơi ẩm rất dễ ngưng tụ trên bề mặt kiện hàng.',
    };
  }
  if (margin < 5) {
    return {
      level: 'Cần theo dõi',
      tone: 'text-amber-600 dark:text-amber-400',
      badge: 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200',
      bar: 'bg-amber-500',
      tip: 'Biên độ an toàn trung bình (2–5°C). Nên kiểm tra hệ thống hút ẩm / thông gió thùng.',
    };
  }
  return {
    level: 'An toàn khô ráo',
    tone: 'text-emerald-600 dark:text-emerald-400',
    badge: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200',
    bar: 'bg-emerald-500',
    tip: 'Biên độ nhiệt cách xa điểm sương (≥ 5°C), không có nguy cơ đọng nước trong thùng.',
  };
};

const evalStorageClimate = (t, h) => {
  if (t == null || h == null) {
    return {
      label: 'Chờ dữ liệu',
      tone: 'text-slate-600',
      badge: 'bg-slate-100 text-slate-600 border-slate-200',
      tip: 'Đang chờ thông số nhiệt ẩm thực tế bên trong khoang hàng.',
    };
  }
  if (t > 35) {
    return {
      label: 'Nhiệt độ cao',
      tone: 'text-rose-600 dark:text-rose-400',
      badge: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200',
      tip: 'Khoang hàng nóng vượt ngưỡng khuyến nghị, cần kiểm tra làm mát đối với hóa chất bay hơi.',
    };
  }
  if (t < 15) {
    return {
      label: 'Nhiệt độ thấp',
      tone: 'text-blue-600 dark:text-blue-400',
      badge: 'bg-blue-50 text-blue-700 dark:text-blue-300 border-blue-200',
      tip: 'Khoang hàng đang ở dải nhiệt mát / lạnh.',
    };
  }
  if (h > 70) {
    return {
      label: 'Độ ẩm cao',
      tone: 'text-amber-600 dark:text-amber-400',
      badge: 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200',
      tip: 'Không khí ẩm (> 70%), lưu ý hàng hóa kỵ ẩm hoặc bao bì kim loại dễ oxy hóa.',
    };
  }
  return {
    label: 'Lý tưởng ổn định',
    tone: 'text-emerald-600 dark:text-emerald-400',
    badge: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200',
    tip: 'Nhiệt độ và độ ẩm nằm trọn trong dải bảo quản tiêu chuẩn.',
  };
};

const EnvironmentPage = () => {
  const sensor = useSensorData();
  const { data, selectedDevice } = sensor;
  const { values: thresholdValues, statusOf, hint } = useThresholds();
  const devKey = selectedDevice || 'none';
  const hasData = Boolean(data && (!selectedDevice || !data.deviceId || data.deviceId === selectedDevice));

  const { history, setHistory, paused, setPaused } = useDeviceHistory('env', selectedDevice, data, mapEnvRecord, MAX_POINTS);
  const [tab, setTab] = usePersistentState('env:tab', 'temp');
  const [events, setEvents] = usePersistentState(`env:events:${devKey}`, []);

  const stTemp = hasData ? statusOf('temperatureIndoor', data?.temperatureIndoor) : 'neutral';
  const stHum = hasData ? statusOf('humidity', data?.humidity) : 'neutral';
  const stDew = hasData ? statusOf('dewPoint', data?.dewPoint) : 'neutral';
  const overallStatus = hasData ? worse(worse(stTemp, stHum), stDew) : 'neutral';
  const statusKey = `${stTemp}|${stHum}|${stDew}`;

  useEffect(() => {
    if (!hasData || paused) return;
    const storeKey = `env:prevKey:${devKey}`;
    const prevKey = getPersistentValue(storeKey, null);
    if (prevKey !== null && prevKey !== statusKey) {
      const [pt, ph, pd] = prevKey.split('|');
      const rankMap = { danger: 2, warning: 1, ok: 0, neutral: 0 };
      const changes = [
        ['Nhiệt độ', pt, stTemp],
        ['Độ ẩm', ph, stHum],
        ['Điểm sương', pd, stDew],
      ].filter(([, a, b]) => a !== String(b));
      setEvents((e) =>
        [
          ...changes.map(([name, a, b]) => ({
            t: Date.now(),
            rank: rankMap[b] ?? 0,
            text: `${name}: ${a} → ${b}`,
          })),
          ...e,
        ].slice(0, 30)
      );
    }
    setPersistentValue(storeKey, statusKey);
  }, [statusKey, devKey, hasData, paused, stTemp, stHum, stDew, setEvents]);

  const prev = history.length >= 2 ? history[history.length - 2] : null;
  const last = history.length ? history[history.length - 1] : null;
  const temp = data?.temperatureIndoor;
  const hum = data?.humidity;
  const dew = data?.dewPoint;
  const margin = typeof temp === 'number' && typeof dew === 'number' ? temp - dew : null;
  const fog = evalCondensation(margin);
  const climate = evalStorageClimate(temp, hum);

  const stats = useMemo(() => {
    const out = {};
    Object.keys(METRICS).forEach((k) => {
      const arr = history.map((p) => p[k]).filter((v) => typeof v === 'number');
      out[k] = arr.length
        ? { min: Math.min(...arr), max: Math.max(...arr), avg: arr.reduce((a, b) => a + b, 0) / arr.length }
        : null;
    });
    return out;
  }, [history]);

  const exportCsv = () => {
    const rows = [
      'Thời gian,Nhiệt độ (°C),Độ ẩm (%),Điểm sương (°C)',
      ...history.map((p) => `${new Date(p.t).toISOString()},${p.temp ?? ''},${p.hum ?? ''},${p.dew ?? ''}`),
    ];
    downloadCsvFile(makeCsvName(selectedDevice), rows);
  };

  const activeTab = CHART_TABS.find((t) => t.id === tab) || CHART_TABS[0];

  const bannerIcon =
    overallStatus === 'danger' ? ShieldAlert : overallStatus === 'warning' ? AlertTriangle : ShieldCheck;
  const bannerTitle = !hasData
    ? 'Chế độ chờ dữ liệu vi khí hậu khoang hàng'
    : overallStatus === 'danger'
    ? 'Cảnh báo khẩn: Thông số vi khí hậu vượt ngưỡng nguy hiểm!'
    : overallStatus === 'warning'
    ? 'Chú ý: Nhiệt độ hoặc độ ẩm khoang hàng tiệm cận ngưỡng cảnh báo'
    : 'Vi khí hậu khoang hàng ổn định trong ngưỡng an toàn';

  return (
    <SensorPage
      {...sensor}
      icon={CloudSun}
      title="Giám sát Môi trường Khoang hàng"
      description="Theo dõi nhiệt độ trong thùng, độ ẩm tương đối, điểm sương và biên độ chống ngưng tụ hơi nước"
    >
      <div className="space-y-5">
        {/* Dải tổng hợp trạng thái môi trường */}
        <SafetyBanner
          icon={bannerIcon}
          status={overallStatus}
          title={bannerTitle}
          subtitle={climate.tip}
          badges={
            <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${climate.badge}`}>
              {climate.label}
            </span>
          }
        />

        {/* 3 Thẻ chỉ số chính */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard
            icon={Thermometer}
            label="Nhiệt độ trong thùng"
            value={typeof temp === 'number' ? temp.toFixed(1) : null}
            unit="°C"
            status={stTemp}
            progress={pctOf(temp, 60)}
            subtitle={hint('temperatureIndoor')}
            footerLabel="Biến thiên so với mẫu trước"
            footerRight={<Trend cur={last?.temp} prev={prev?.temp} unit="°C" upIsBad />}
          />

          <StatCard
            icon={Droplets}
            label="Độ ẩm tương đối"
            value={typeof hum === 'number' ? hum.toFixed(1) : null}
            unit="%"
            status={stHum}
            progress={pctOf(hum, 100)}
            subtitle={hint('humidity')}
            footerLabel="Biến thiên so với mẫu trước"
            footerRight={<Trend cur={last?.hum} prev={prev?.hum} unit="%" upIsBad />}
          />

          <StatCard
            icon={CloudRain}
            label="Điểm sương ngưng tụ (Td)"
            value={typeof dew === 'number' ? dew.toFixed(1) : null}
            unit="°C"
            status={stDew}
            progress={pctOf(dew, 45)}
            subtitle={hint('dewPoint')}
            footerLabel="Biến thiên so với mẫu trước"
            footerRight={<Trend cur={last?.dew} prev={prev?.dew} unit="°C" upIsBad />}
          />
        </div>

        {/* 3 Thẻ chẩn đoán chuyên sâu kèm đồng hồ đo trực quan ECharts */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Thermometer className="size-4 text-rose-500" />
                <span>Đồng hồ nhiệt độ thùng</span>
              </div>
              <span className="font-mono text-[11px] text-slate-400">0 – 60°C</span>
            </div>
            <TelemetryGauge
              value={typeof temp === 'number' ? temp : null}
              min={0}
              max={60}
              unit="°C"
              warnAt={thresholdValues.temperatureIndoor?.warning ?? 35}
              dangerAt={thresholdValues.temperatureIndoor?.danger ?? 40}
              status={stTemp}
              ariaLabel="Đồng hồ đo nhiệt độ trong thùng"
            />
            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              <span>{climate.label}</span>
              <span className="font-mono text-slate-400">
                Ngưỡng {thresholdValues.temperatureIndoor?.warning ?? 35}/{thresholdValues.temperatureIndoor?.danger ?? 40}°C
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Gauge className="size-4 text-teal-600 dark:text-teal-400" />
                <span>Biên độ chống đọng sương</span>
              </div>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${fog.badge}`}>
                {fog.level}
              </span>
            </div>
            <TelemetryGauge
              value={margin}
              min={0}
              max={15}
              unit="°C (T − Td)"
              warnAt={5}
              dangerAt={2}
              inverse
              status={margin == null ? 'neutral' : margin < 2 ? 'danger' : margin < 5 ? 'warning' : 'ok'}
              ariaLabel="Đồng hồ đo biên độ cách điểm sương"
            />
            <p className="border-t border-slate-100 pt-2.5 text-[11px] leading-relaxed text-slate-500">
              {fog.tip}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Sparkles className="size-4 text-indigo-600 dark:text-indigo-400" />
                <span>Độ ẩm & Bảo quản</span>
              </div>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${climate.badge}`}>
                Khoang kín
              </span>
            </div>
            <TelemetryGauge
              value={typeof hum === 'number' ? hum : null}
              min={0}
              max={100}
              unit="% RH"
              warnAt={thresholdValues.humidity?.warning ?? 65}
              dangerAt={thresholdValues.humidity?.danger ?? 80}
              status={stHum}
              ariaLabel="Đồng hồ đo độ ẩm không khí"
            />
            <p className="border-t border-slate-100 pt-2.5 text-[11px] leading-relaxed text-slate-500">
              <Eye className="mr-1 inline size-3 text-slate-400" />
              {climate.tip}
            </p>
          </div>
        </div>

        {/* Biểu đồ phân đoạn */}
        <ChartCard
          title="Đồ thị vi khí hậu theo thời gian"
          tabs={CHART_TABS}
          activeTabId={activeTab.id}
          onTabChange={setTab}
          points={history}
          maxPoints={MAX_POINTS}
          seriesKeys={activeTab.series}
          metrics={METRICS}
          timeStr={timeStr}
          paused={paused}
          onTogglePause={() => setPaused((p) => !p)}
          onExportCsv={exportCsv}
          onClear={() => {
            setHistory([]);
            setEvents([]);
          }}
        />

        {/* Bảng thống kê phiên + Nhật ký */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SessionStatsCard
            rows={Object.entries(METRICS).map(([k, m]) => ({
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
            title="Nhật ký chuyển mức ngưỡng"
            events={events}
            timeStr={timeStr}
            emptyText="Các chỉ số nhiệt độ, độ ẩm và điểm sương chưa có biến động đổi mức ngưỡng."
          />
        </div>
      </div>
    </SensorPage>
  );
};

export default EnvironmentPage;
