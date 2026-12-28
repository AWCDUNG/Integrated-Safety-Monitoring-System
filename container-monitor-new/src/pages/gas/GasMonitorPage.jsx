// src/pages/gas/GasMonitorPage.jsx
// Giám sát Rò rỉ Khí cháy LPG (MQ-2) & Khí độc CO (MQ-7) — Còi báo động, ngưỡng an toàn & đồ thị 6 chế độ
import { useEffect, useMemo } from 'react';
import {
  Flame,
  Wind,
  Gauge,
  Activity,
  ShieldCheck,
  AlertTriangle,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import StatCard from '../../components/ui/StatCard';
import SensorPage from '../../components/ui/SensorPage';
import Trend from '../../components/ui/Trend';
import {
  AlarmToggleButton,
  SafetyBanner,
  ChartCard,
  SessionStatsCard,
  EventLogCard,
} from '../../components/ui/MonitorWidgets';
import useSensorData from '../../hooks/useSensorData';
import useDeviceHistory from '../../hooks/useDeviceHistory';
import { usePersistentState, getPersistentValue, setPersistentValue } from '../../hooks/usePersistentState';
import { useThresholds, worse, fromDeviceAlert } from '../../lib/thresholds';
import { downloadCsvFile } from '../../lib/csv';
import { beep } from '../../lib/beep';

const MAX_POINTS = 120;

const mapGasRecord = (d) => {
  const ts = d.timestamp ? new Date(d.timestamp).getTime() : Date.now();
  const p = {
    t: Number.isFinite(ts) ? ts : Date.now(),
    lpg: d.lpgGas,
    mq2: d.mq2_ppm,
    co: d.coGas,
    mq7: d.mq7_ppm,
  };
  return [p.lpg, p.mq2, p.co, p.mq7].some((v) => typeof v === 'number') ? p : null;
};

const METRICS = {
  lpg: { label: 'Khí cháy LPG', unit: 'ppm', color: '#f97316', icon: Flame, field: 'lpgGas' },
  mq2: { label: 'Kênh đo MQ-2', unit: 'ppm', color: '#ef4444', icon: Gauge, field: 'mq2_ppm' },
  co: { label: 'Khí độc CO', unit: 'ppm', color: '#8b5cf6', icon: Wind, field: 'coGas' },
  mq7: { label: 'Kênh đo MQ-7', unit: 'ppm', color: '#475569', icon: Activity, field: 'mq7_ppm' },
};

const CHART_TABS = [
  { id: 'cmp', label: 'LPG vs CO', series: ['lpg', 'co'] },
  { id: 'all', label: 'Tất cả 4 kênh', series: ['lpg', 'mq2', 'co', 'mq7'] },
  { id: 'lpg', label: 'LPG', series: ['lpg'] },
  { id: 'mq2', label: 'MQ-2', series: ['mq2'] },
  { id: 'co', label: 'CO', series: ['co'] },
  { id: 'mq7', label: 'MQ-7', series: ['mq7'] },
];

const fmt = (v, d = 1) => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '—');
const timeStr = (t) => new Date(t).toLocaleTimeString('vi-VN');
const pctOf = (v, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, (v / max) * 100)) : null);
const makeCsvName = (dev) => `khi-gas-${dev || 'device'}-${Date.now()}.csv`;

const rankOf = (s) => {
  const v = String(s ?? '').toLowerCase();
  if (/danger|critical|alarm|nguy/.test(v)) return 2;
  if (/warn|caution|cảnh/.test(v)) return 1;
  return 0;
};

const LEVELS = [
  {
    status: 'ok',
    label: 'Nồng độ khí trong ngưỡng an toàn',
    tone: 'text-emerald-600 dark:text-emerald-400',
    badge: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200',
    bar: 'bg-emerald-500',
    tip: 'Không phát hiện rò rỉ khí dễ cháy LPG hay khí độc CO vượt mức cho phép.',
    Icon: ShieldCheck,
  },
  {
    status: 'warning',
    label: 'Cảnh báo: Nồng độ khí đang gia tăng',
    tone: 'text-amber-600 dark:text-amber-400',
    badge: 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200',
    bar: 'bg-amber-500',
    tip: 'Cần thông gió khoang chứa và kiểm tra van/bình áp suất tại điểm dừng an toàn gần nhất.',
    Icon: AlertTriangle,
  },
  {
    status: 'danger',
    label: 'Nguy hiểm khẩn cấp: Rò rỉ khí vượt ngưỡng!',
    tone: 'text-rose-600 dark:text-rose-400',
    badge: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200',
    bar: 'bg-rose-500',
    tip: 'Dừng xe nơi thoáng gió, ngắt nguồn lửa/công tắc phát tia lửa điện và sơ tán khỏi vùng nguy hiểm!',
    Icon: ShieldAlert,
  },
];

const GasMonitorPage = () => {
  const sensor = useSensorData();
  const { data, selectedDevice } = sensor;
  const { values: thresholdValues, statusOf, hint } = useThresholds();
  const devKey = selectedDevice || 'none';
  const hasData = Boolean(data && (!selectedDevice || !data.deviceId || data.deviceId === selectedDevice));

  const mq2 = hasData ? fromDeviceAlert(data?.mq2_alert) : 'neutral';
  const mq7 = hasData ? fromDeviceAlert(data?.mq7_danger) : 'neutral';

  const { history, setHistory, paused, setPaused } = useDeviceHistory('gas', selectedDevice, data, mapGasRecord, MAX_POINTS);
  const [tab, setTab] = usePersistentState('gas:tab', 'cmp');
  const [events, setEvents] = usePersistentState(`gas:events:${devKey}`, []);
  const [alarmOn, setAlarmOn] = usePersistentState('gas:alarmOn', false);

  const st = hasData
    ? {
        lpg: worse(mq2, statusOf('lpgGas', data?.lpgGas)),
        mq2: worse(mq2, statusOf('mq2_ppm', data?.mq2_ppm)),
        co: worse(mq7, statusOf('coGas', data?.coGas)),
        mq7: worse(mq7, statusOf('mq7_ppm', data?.mq7_ppm)),
      }
    : { lpg: 'neutral', mq2: 'neutral', co: 'neutral', mq7: 'neutral' };

  const ranks = Object.fromEntries(Object.entries(st).map(([k, v]) => [k, rankOf(v)]));
  const overall = hasData ? Math.max(0, ...Object.values(ranks), rankOf(mq2), rankOf(mq7)) : 0;
  const level = hasData
    ? LEVELS[overall]
    : {
        status: 'neutral',
        label: 'Chế độ chờ tín hiệu đầu dò khí MQ-2 & MQ-7',
        tone: 'text-slate-600',
        badge: 'bg-slate-100 text-slate-600 border-slate-200',
        bar: 'bg-slate-300',
        tip: 'Giao diện giám sát khí độc đã sẵn sàng — nồng độ ppm và còi báo động sẽ kích hoạt ngay khi có gói tin.',
        Icon: Flame,
      };

  const lpgRank = Math.max(ranks.lpg, ranks.mq2);
  const coRank = Math.max(ranks.co, ranks.mq7);

  useEffect(() => {
    if (!hasData || paused) return;
    const shortLabels = ['An toàn', 'Cảnh báo', 'Nguy hiểm'];
    const cur = {
      LPG: shortLabels[ranks.lpg],
      MQ2: shortLabels[ranks.mq2],
      CO: shortLabels[ranks.co],
      MQ7: shortLabels[ranks.mq7],
    };
    const prevKey = `gas:prev:${devKey}`;
    const prev = getPersistentValue(prevKey, null);
    if (prev) {
      const changes = Object.keys(cur)
        .filter((k) => prev[k] !== cur[k])
        .map((k) => ({
          t: Date.now(),
          text: `${k}: ${prev[k]} → ${cur[k]}`,
          rank: shortLabels.indexOf(cur[k]),
        }));
      if (changes.length) setEvents((e) => [...changes, ...e].slice(0, 40));
    }
    setPersistentValue(prevKey, cur);
  }, [devKey, hasData, paused, ranks.lpg, ranks.mq2, ranks.co, ranks.mq7, setEvents]);

  useEffect(() => {
    if (!hasData) return;
    const overallKey = `gas:prevOverall:${devKey}`;
    const prevO = getPersistentValue(overallKey, 0);
    if (alarmOn && !paused && overall === 2 && prevO < 2) beep();
    setPersistentValue(overallKey, overall);
  }, [devKey, hasData, overall, alarmOn, paused]);

  const prev = history.length >= 2 ? history[history.length - 2] : null;
  const last = history.length ? history[history.length - 1] : null;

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
      'Thời gian,LPG (ppm),MQ2 (ppm),CO (ppm),MQ7 (ppm)',
      ...history.map((p) => `${new Date(p.t).toISOString()},${p.lpg ?? ''},${p.mq2 ?? ''},${p.co ?? ''},${p.mq7 ?? ''}`),
    ];
    downloadCsvFile(makeCsvName(selectedDevice), rows);
  };

  const activeTab = CHART_TABS.find((t) => t.id === tab) || CHART_TABS[0];

  return (
    <SensorPage
      {...sensor}
      icon={Flame}
      title="Giám sát Khí cháy & Khí độc"
      description="Đo lường liên tục nồng độ khí gas hóa lỏng LPG (cảm biến MQ-2) và khí Carbon Monoxide CO (cảm biến MQ-7)"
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
        {/* Dải tổng hợp an toàn khí */}
        <SafetyBanner
          icon={level.Icon}
          status={level.status}
          title={level.label}
          subtitle={level.tip}
          badges={
            <>
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
                MQ-2: {data?.mq2_alert || 'CHỜ MẪU'}
              </span>
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
                MQ-7: {data?.mq7_danger || 'CHỜ MẪU'}
              </span>
            </>
          }
        />

        {/* 4 Thẻ chỉ số cảm biến khí */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={Flame}
            label="Khí dễ cháy LPG"
            value={typeof data?.lpgGas === 'number' ? data.lpgGas.toFixed(1) : null}
            unit="ppm"
            status={st.lpg}
            progress={pctOf(data?.lpgGas, 1200)}
            warnAt={pctOf(thresholdValues.lpgGas?.warning, 1200)}
            dangerAt={pctOf(thresholdValues.lpgGas?.danger, 1200)}
            subtitle={hint('lpgGas')}
            footerLabel="So với mẫu trước"
            footerRight={<Trend cur={last?.lpg} prev={prev?.lpg} unit="ppm" upIsBad />}
          />

          <StatCard
            icon={Gauge}
            label="Đầu dò bán dẫn MQ-2"
            value={typeof data?.mq2_ppm === 'number' ? data.mq2_ppm.toFixed(1) : null}
            unit="ppm"
            status={st.mq2}
            progress={pctOf(data?.mq2_ppm, 1200)}
            warnAt={pctOf(thresholdValues.mq2_ppm?.warning, 1200)}
            dangerAt={pctOf(thresholdValues.mq2_ppm?.danger, 1200)}
            subtitle={`Trạng thái mạch: ${data?.mq2_alert || '—'}`}
            footerLabel="So với mẫu trước"
            footerRight={<Trend cur={last?.mq2} prev={prev?.mq2} unit="ppm" upIsBad />}
          />

          <StatCard
            icon={Wind}
            label="Khí độc Carbon Monoxide (CO)"
            value={typeof data?.coGas === 'number' ? data.coGas.toFixed(1) : null}
            unit="ppm"
            status={st.co}
            progress={pctOf(data?.coGas, 150)}
            warnAt={pctOf(thresholdValues.coGas?.warning, 150)}
            dangerAt={pctOf(thresholdValues.coGas?.danger, 150)}
            subtitle={hint('coGas')}
            footerLabel="So với mẫu trước"
            footerRight={<Trend cur={last?.co} prev={prev?.co} unit="ppm" upIsBad />}
          />

          <StatCard
            icon={Activity}
            label="Đầu dò bán dẫn MQ-7"
            value={typeof data?.mq7_ppm === 'number' ? data.mq7_ppm.toFixed(1) : null}
            unit="ppm"
            status={st.mq7}
            progress={pctOf(data?.mq7_ppm, 150)}
            warnAt={pctOf(thresholdValues.mq7_ppm?.warning, 150)}
            dangerAt={pctOf(thresholdValues.mq7_ppm?.danger, 150)}
            subtitle={`Trạng thái mạch: ${data?.mq7_danger || '—'}`}
            footerLabel="So với mẫu trước"
            footerRight={<Trend cur={last?.mq7} prev={prev?.mq7} unit="ppm" upIsBad />}
          />
        </div>

        {/* 3 Thẻ phân tích mức bão hòa & đỉnh nồng độ */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Flame className="size-4 text-orange-500" />
                Kênh khí cháy (LPG / MQ-2)
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  hasData ? LEVELS[lpgRank].badge : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {hasData ? ['An toàn', 'Cảnh báo', 'Nguy hiểm'][lpgRank] : 'Chờ mẫu'}
              </span>
            </div>
            <div className={`mt-3 text-lg font-bold ${hasData ? LEVELS[lpgRank].tone : 'text-slate-500'}`}>
              {hasData ? ['Dưới ngưỡng cháy nổ', 'Phát hiện hơi gas nhẹ', 'Nồng độ nguy hiểm!'][lpgRank] : 'Chờ dữ liệu'}
            </div>
            <div className="mt-3">
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    hasData ? LEVELS[lpgRank].bar : 'bg-slate-300'
                  }`}
                  style={{ width: `${pctOf(data?.lpgGas, 1000) ?? 0}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                <span>0 ppm</span>
                <span>Cảnh báo {thresholdValues.lpgGas?.warning ?? 300}</span>
                <span>Nguy hiểm {thresholdValues.lpgGas?.danger ?? 1000}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Wind className="size-4 text-violet-500" />
                Kênh khí độc (CO / MQ-7)
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                  hasData ? LEVELS[coRank].badge : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {hasData ? ['An toàn', 'Cảnh báo', 'Nguy hiểm'][coRank] : 'Chờ mẫu'}
              </span>
            </div>
            <div className={`mt-3 text-lg font-bold ${hasData ? LEVELS[coRank].tone : 'text-slate-500'}`}>
              {hasData ? ['Không khí sạch an toàn', 'Tích tụ khí CO nhẹ', 'Ngộ độc CO nguy hiểm!'][coRank] : 'Chờ dữ liệu'}
            </div>
            <div className="mt-3">
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    hasData ? LEVELS[coRank].bar : 'bg-slate-300'
                  }`}
                  style={{ width: `${pctOf(data?.coGas, 100) ?? 0}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400">
                <span>0 ppm</span>
                <span>Cảnh báo {thresholdValues.coGas?.warning ?? 35}</span>
                <span>Nguy hiểm {thresholdValues.coGas?.danger ?? 100}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <TrendingUp className="size-4 text-blue-600 dark:text-blue-400" />
                Đỉnh nồng độ trong phiên
              </span>
              <span className="font-mono text-[11px] text-slate-400">Peak ppm</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5">
                <div className="text-[11px] font-medium text-slate-500">Đỉnh LPG</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {fmt(stats.lpg?.max, 0)} <span className="text-[10px] font-normal text-slate-400">ppm</span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">TB: {fmt(stats.lpg?.avg, 1)}</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-2.5">
                <div className="text-[11px] font-medium text-slate-500">Đỉnh CO</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {fmt(stats.co?.max, 0)} <span className="text-[10px] font-normal text-slate-400">ppm</span>
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-slate-400">TB: {fmt(stats.co?.avg, 1)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Biểu đồ 6 chế độ */}
        <ChartCard
          title="Đồ thị nồng độ khí theo thời gian"
          tabs={CHART_TABS}
          activeTabId={activeTab.id}
          onTabChange={setTab}
          points={history}
          maxPoints={MAX_POINTS}
          seriesKeys={activeTab.series}
          metrics={METRICS}
          timeStr={timeStr}
          clampMin
          paused={paused}
          onTogglePause={() => setPaused((p) => !p)}
          onExportCsv={exportCsv}
          onClear={() => {
            setHistory([]);
            setEvents([]);
          }}
        />

        {/* Bảng thống kê + Nhật ký */}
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
            title="Nhật ký cảnh báo rò rỉ khí"
            events={events}
            timeStr={timeStr}
            emptyText="Nồng độ LPG và CO duy trì ổn định, chưa phát sinh cảnh báo chuyển mức."
          />
        </div>
      </div>
    </SensorPage>
  );
};

export default GasMonitorPage;
