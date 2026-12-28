// src/pages/security/SecurityPage.jsx
// Giám sát An ninh & Phòng cháy — Phát hiện tia lửa, mức nguy cơ cháy & rò sáng niêm phong cửa thùng
import { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Flame,
  Sun,
  DoorOpen,
  Activity,
} from 'lucide-react';
import StatCard from '../../components/ui/StatCard';
import SensorPage from '../../components/ui/SensorPage';
import Trend from '../../components/ui/Trend';
import TelemetryGauge from '../../components/ui/TelemetryGauge';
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

const mapSecRecord = (d) => {
  const ts = d.timestamp ? new Date(d.timestamp).getTime() : Date.now();
  return {
    t: Number.isFinite(ts) ? ts : Date.now(),
    flame: d.flameIntensity,
    light: d.lightIntensity,
    flameDet: Boolean(d.flameDetected),
    leak: Boolean(d.lightLeakDetected),
    risk: d.fireRisk,
  };
};

const SERIES = {
  flame: { label: 'Cường độ bức xạ lửa', unit: '%', color: '#ef4444', icon: Flame },
  light: { label: 'Cường độ ánh sáng', unit: 'lux', color: '#f59e0b', icon: Sun },
};

const CHART_TABS = [
  { id: 'flame', label: 'Bức xạ lửa', series: ['flame'] },
  { id: 'light', label: 'Ánh sáng thùng', series: ['light'] },
  { id: 'both', label: 'Tương quan Lửa & Sáng', series: ['flame', 'light'] },
];

const LEVELS = [
  {
    status: 'ok',
    label: 'Khoang hàng kín sáng & an toàn phòng cháy',
    tip: 'Không ghi nhận tia lửa hồng ngoại hay dấu hiệu rò sáng mở cửa thùng.',
    Icon: ShieldCheck,
  },
  {
    status: 'warning',
    label: 'Cảnh báo an ninh: Phát hiện ánh sáng lọt vào thùng hoặc bức xạ tăng',
    tip: 'Kiểm tra chốt niêm phong cửa container và đối chiếu lịch trình dừng đỗ của phương tiện.',
    Icon: AlertTriangle,
  },
  {
    status: 'danger',
    label: 'Báo động khẩn cấp: Phát hiện tia lửa / Nguy cơ cháy nổ cao!',
    tip: 'Dừng xe khẩn cấp ở khu vực cách ly, ngắt điện, sử dụng bình chữa cháy chuyên dụng và gọi 114!',
    Icon: ShieldAlert,
  },
];

const rankOf = (s) => {
  const v = String(s ?? '').toLowerCase();
  if (/danger|critical|alarm|nguy/.test(v)) return 2;
  if (/warn|caution|cảnh/.test(v)) return 1;
  return 0;
};

const timeStr = (t) => new Date(t).toLocaleTimeString('vi-VN');
const pctOf = (v, max) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, (v / max) * 100)) : null);
const makeCsvName = (dev) => `an-ninh-${dev || 'device'}-${Date.now()}.csv`;

const agoStr = (t, now) => {
  if (!t) return 'Chưa phát sinh';
  const s = Math.max(0, Math.floor((now - t) / 1000));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  return `${Math.floor(s / 3600)} giờ trước`;
};

const SecurityPage = () => {
  const sensor = useSensorData();
  const { data, selectedDevice } = sensor;
  const { values: thresholdValues, statusOf, hint } = useThresholds();
  const devKey = selectedDevice || 'none';

  const hasData = Boolean(data && (!selectedDevice || !data.deviceId || data.deviceId === selectedDevice));
  const flameDet = Boolean(data?.flameDetected);
  const leak = Boolean(data?.lightLeakDetected);
  const fireHigh = flameDet || data?.fireRisk === 'CAO';
  const fireStatus = hasData ? (fireHigh ? 'danger' : 'ok') : 'neutral';
  const flameStatus = hasData ? worse(fireStatus, statusOf('flameIntensity', data?.flameIntensity)) : 'neutral';
  const lightStatus = hasData ? worse(leak ? 'warning' : 'ok', statusOf('lightIntensity', data?.lightIntensity)) : 'neutral';

  const overall = hasData ? Math.max(rankOf(flameStatus), rankOf(lightStatus), rankOf(fireStatus)) : 0;
  const level = hasData
    ? LEVELS[overall]
    : {
        status: 'neutral',
        label: 'Chế độ chờ tín hiệu đầu dò lửa & cảm biến quang cửa thùng',
        tip: 'Giao diện an ninh sẵn sàng — trạng thái niêm phong và phòng cháy sẽ cập nhật tức thì khi có gói tin.',
        Icon: ShieldCheck,
      };

  const { history, setHistory, paused, setPaused } = useDeviceHistory('sec', selectedDevice, data, mapSecRecord, MAX_POINTS);
  const [tab, setTab] = usePersistentState('sec:tab', 'flame');
  const [events, setEvents] = usePersistentState(`sec:events:${devKey}`, []);
  const [alarmOn, setAlarmOn] = usePersistentState('sec:alarmOn', false);
  const [now, setNow] = useState(() => Date.now());
  const [counts, setCounts] = usePersistentState(`sec:counts:${devKey}`, {
    flame: 0,
    leak: 0,
    lastFlame: null,
    lastLeak: null,
  });

  const hasActiveTimers = Boolean(counts.lastFlame || counts.lastLeak);
  useEffect(() => {
    if (!hasActiveTimers) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasActiveTimers]);

  const fireRiskVal = data?.fireRisk ?? '—';

  useEffect(() => {
    if (!hasData || paused) return;
    const cur = { flameDet, leak, risk: fireRiskVal };
    const prevKey = `sec:prev:${devKey}`;
    const prev = getPersistentValue(prevKey, null);
    if (prev) {
      const t = Date.now();
      const add = [];
      if (prev.flameDet !== cur.flameDet) {
        add.push({ t, rank: cur.flameDet ? 2 : 0, text: cur.flameDet ? 'Phát hiện tia lửa!' : 'Đã hết tín hiệu lửa' });
        if (cur.flameDet) setCounts((c) => ({ ...c, flame: c.flame + 1, lastFlame: t }));
      }
      if (prev.leak !== cur.leak) {
        add.push({ t, rank: cur.leak ? 1 : 0, text: cur.leak ? 'Cảnh báo rò sáng cửa thùng' : 'Khoang hàng kín sáng trở lại' });
        if (cur.leak) setCounts((c) => ({ ...c, leak: c.leak + 1, lastLeak: t }));
      }
      if (prev.risk !== cur.risk) {
        add.push({ t, rank: cur.risk === 'CAO' ? 2 : 0, text: `Mức nguy cơ cháy: ${prev.risk} → ${cur.risk}` });
      }
      if (add.length) setEvents((e) => [...add, ...e].slice(0, 40));
    } else {
      const t = Date.now();
      if (cur.flameDet) setCounts((c) => ({ ...c, flame: c.flame + 1, lastFlame: t }));
      if (cur.leak) setCounts((c) => ({ ...c, leak: c.leak + 1, lastLeak: t }));
    }
    setPersistentValue(prevKey, cur);
  }, [devKey, flameDet, leak, fireRiskVal, hasData, paused, setCounts, setEvents]);

  useEffect(() => {
    if (!hasData) return;
    const overallKey = `sec:prevOverall:${devKey}`;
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
    out.flameSamples = history.filter((p) => p.flameDet).length;
    out.leakSamples = history.filter((p) => p.leak).length;
    return out;
  }, [history]);

  const exportCsv = () => {
    const rows = [
      'Thời gian,Cường độ lửa (%),Phát hiện lửa,Nguy cơ cháy,Ánh sáng (lux),Rò sáng',
      ...history.map(
        (p) =>
          `${new Date(p.t).toISOString()},${p.flame ?? ''},${p.flameDet ? 1 : 0},${p.risk ?? ''},${p.light ?? ''},${
            p.leak ? 1 : 0
          }`
      ),
    ];
    downloadCsvFile(makeCsvName(selectedDevice), rows);
  };

  const activeTab = CHART_TABS.find((t) => t.id === tab) || CHART_TABS[0];

  return (
    <SensorPage
      {...sensor}
      icon={ShieldCheck}
      title="Giám sát An ninh & Phòng cháy"
      description="Theo dõi đầu dò tia lửa hồng ngoại, phân loại nguy cơ hỏa hoạn và cảm biến ánh sáng giám sát mở cửa thùng"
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
        {/* Dải tổng hợp an ninh */}
        <SafetyBanner
          icon={level.Icon}
          status={level.status}
          title={level.label}
          subtitle={level.tip}
          badges={
            <>
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
                Lửa: {!hasData ? 'CHỜ MẪU' : flameDet ? 'PHÁT HIỆN!' : 'AN TOÀN'}
              </span>
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700">
                Cửa: {!hasData ? 'CHỜ MẪU' : leak ? 'RÒ SÁNG!' : 'KÍN SÁNG'}
              </span>
            </>
          }
        />

        {/* 4 Thẻ chỉ số đồng bộ chiều cao */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            icon={Flame}
            label="Cường độ bức xạ lửa"
            value={typeof data?.flameIntensity === 'number' ? data.flameIntensity.toFixed(1) : null}
            unit="%"
            status={flameStatus}
            progress={pctOf(data?.flameIntensity, 100)}
            warnAt={pctOf(thresholdValues.flameIntensity?.warning, 100)}
            dangerAt={pctOf(thresholdValues.flameIntensity?.danger, 100)}
            subtitle={hint('flameIntensity')}
            footerLabel="So với mẫu trước"
            footerRight={<Trend cur={last?.flame} prev={prev?.flame} unit="%" upIsBad />}
          />

          <StatCard
            icon={ShieldAlert}
            label="Đầu dò tia lửa"
            value={!hasData ? null : flameDet ? 'CÓ LỬA' : 'AN TOÀN'}
            status={fireStatus}
            progress={!hasData ? null : flameDet ? 100 : 0}
            subtitle={flameDet ? 'Cảnh báo hỏa hoạn khẩn cấp!' : 'Không có tia hồng ngoại lửa'}
            footerLabel="Sự cố lửa phiên này"
            footerRight={<span className="font-mono text-[11px] font-bold text-slate-700">{counts.flame} lần</span>}
          />

          <StatCard
            icon={AlertTriangle}
            label="Cấp độ nguy cơ cháy"
            value={hasData ? data?.fireRisk || 'THẤP' : null}
            status={fireStatus}
            progress={!hasData ? null : fireHigh ? 100 : 12}
            subtitle="Tổng hợp nhiệt + khí cháy + tia lửa"
            footerLabel="Còi báo động khẩn"
            footerRight={
              <span className={`font-mono text-[11px] font-bold ${alarmOn ? 'text-blue-600' : 'text-slate-400'}`}>
                {alarmOn ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </span>
            }
          />

          <StatCard
            icon={Sun}
            label="Niêm phong ánh sáng cửa"
            value={!hasData ? null : leak ? 'RÒ SÁNG' : typeof data?.lightIntensity === 'number' ? data.lightIntensity.toFixed(0) : '0'}
            unit={!hasData || leak ? '' : 'lux'}
            status={lightStatus}
            progress={pctOf(data?.lightIntensity, 250)}
            warnAt={pctOf(thresholdValues.lightIntensity?.warning, 250)}
            dangerAt={pctOf(thresholdValues.lightIntensity?.danger, 250)}
            subtitle={hint('lightIntensity')}
            footerLabel="Biến thiên ánh sáng"
            footerRight={<Trend cur={last?.light} prev={prev?.light} unit="lux" upIsBad />}
          />
        </div>

        {/* 3 Thẻ khí cụ đo bức xạ lửa, ánh sáng cửa & tổng hợp sự cố phiên */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Flame className="size-4 text-rose-500" />
                Đồng hồ bức xạ lửa
              </span>
              <span className="font-mono text-[11px] text-slate-400">{counts.flame} sự cố</span>
            </div>
            <TelemetryGauge
              value={typeof data?.flameIntensity === 'number' ? data.flameIntensity : null}
              min={0}
              max={100}
              unit="% bức xạ"
              warnAt={thresholdValues.flameIntensity?.warning ?? 30}
              dangerAt={thresholdValues.flameIntensity?.danger ?? 60}
              status={flameStatus}
              ariaLabel="Đồng hồ đo cường độ bức xạ lửa"
            />
            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              <span>Gần nhất: {agoStr(counts.lastFlame, now)}</span>
              <span className="font-mono text-slate-400">
                {thresholdValues.flameIntensity?.warning ?? 30}/{thresholdValues.flameIntensity?.danger ?? 60}%
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <DoorOpen className="size-4 text-amber-500" />
                Ánh sáng niêm phong cửa
              </span>
              <span className="font-mono text-[11px] text-slate-400">{counts.leak} rò sáng</span>
            </div>
            <TelemetryGauge
              value={typeof data?.lightIntensity === 'number' ? data.lightIntensity : null}
              min={0}
              max={250}
              decimals={0}
              unit="lux"
              warnAt={thresholdValues.lightIntensity?.warning ?? 50}
              dangerAt={thresholdValues.lightIntensity?.danger ?? 200}
              status={lightStatus}
              ariaLabel="Đồng hồ đo ánh sáng trong thùng container"
            />
            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              <span>Gần nhất: {agoStr(counts.lastLeak, now)}</span>
              <span className="font-mono text-slate-400">
                {thresholdValues.lightIntensity?.warning ?? 50}/{thresholdValues.lightIntensity?.danger ?? 200} lux
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                <Activity className="size-4 text-indigo-600 dark:text-indigo-400" />
                Tổng hợp mẫu an ninh
              </span>
              <span className="font-mono text-[11px] text-slate-400">{history.length} mẫu</span>
            </div>

            <div className="my-auto grid grid-cols-2 gap-3 py-3">
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
                <div className="text-[11px] font-medium text-slate-500">Mẫu có lửa</div>
                <div className={`mt-1 font-mono text-xl font-bold tabular-nums ${stats.flameSamples ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900'}`}>
                  {stats.flameSamples}
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-400">{counts.flame} đợt báo động</div>
              </div>
              <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
                <div className="text-[11px] font-medium text-slate-500">Mẫu rò sáng</div>
                <div className={`mt-1 font-mono text-xl font-bold tabular-nums ${stats.leakSamples ? 'text-amber-600 dark:text-amber-400' : 'text-slate-900'}`}>
                  {stats.leakSamples}
                </div>
                <div className="mt-1 font-mono text-[10px] text-slate-400">{counts.leak} lần mở cửa</div>
              </div>
            </div>

            <div className="border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              Cảnh báo tích lũy: <strong className="font-mono text-slate-800">{stats.flameSamples + stats.leakSamples}</strong> / {history.length * 2} lượt kiểm tra.
            </div>
          </div>
        </div>

        {/* Biểu đồ + Dải timeline sự kiện */}
        <ChartCard
          title="Đồ thị cường độ lửa & ánh sáng trong thùng"
          tabs={CHART_TABS}
          activeTabId={activeTab.id}
          onTabChange={setTab}
          points={history}
          maxPoints={MAX_POINTS}
          seriesKeys={activeTab.series}
          metrics={SERIES}
          timeStr={timeStr}
          clampMin
          paused={paused}
          onTogglePause={() => setPaused((p) => !p)}
          onExportCsv={exportCsv}
          onClear={() => {
            setHistory([]);
            setEvents([]);
            setCounts({ flame: 0, leak: 0, lastFlame: null, lastLeak: null });
          }}
        >
          <div className="border-t border-slate-100 pt-3.5 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
               Băng ghi sự kiện nhị phân theo mẫu
            </div>
            <EventStripTimeline points={history} field="flameDet" color="#ef4444" label="Phát hiện lửa" />
            <EventStripTimeline points={history} field="leak" color="#f59e0b" label="Rò sáng cửa" />
          </div>
        </ChartCard>

        {/* Bảng thống kê + Nhật ký sự cố */}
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
            title="Nhật ký an ninh & phòng cháy"
            events={events}
            timeStr={timeStr}
            emptyText="Khoang hàng được niêm phong an toàn, chưa phát sinh sự cố lửa hay rò sáng."
          />
        </div>
      </div>
    </SensorPage>
  );
};

export default SecurityPage;
