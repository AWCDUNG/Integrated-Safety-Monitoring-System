// src/pages/reports/ReportsPage.jsx
// Báo cáo thống kê vận hành đội xe, an toàn IoT, xuất CSV UTF-8 BOM & In PDF
import { useState, useEffect, useCallback, useMemo } from 'react';
import api, { getErrorMessage } from '../../services/api';
import PageHeader from '../../components/ui/PageHeader';
import SummaryCard from '../../components/ui/SummaryCard';
import ReportTrendChart from '../../components/ui/ReportTrendChart';
import { toLocalDateInput } from '../../lib/date';
import {
  FileBarChart, Download, Printer, ShieldCheck, AlertTriangle,
  Truck, Wrench, Clock, RotateCw, Activity,
} from 'lucide-react';
import toast from 'react-hot-toast';

const ALERT_TYPE_LABELS = {
  flame: 'Phát hiện lửa',
  gas_lpg: 'Khí LPG (MQ-2)',
  gas_co: 'Khí độc CO (MQ-7)',
  shock: 'Va đập (MPU6050)',
  light_leak: 'Rò sáng mở cửa',
  tilt: 'Góc nghiêng vượt ngưỡng',
  temperature: 'Nhiệt độ cao',
  speed: 'Vượt tốc độ',
};

const toDateInput = (d) => toLocalDateInput(d);
const getPresetDates = (days) => {
  const now = Date.now();
  return {
    from: toDateInput(now - (days - 1) * 86400000),
    to: toDateInput(now),
  };
};
const fmtCurrency = (v) => `${Number(v || 0).toLocaleString('vi-VN')} đ`;

export default function ReportsPage() {
  const [rangeDays, setRangeDays] = useState(14);
  const [from, setFrom] = useState(() => toDateInput(Date.now() - 13 * 86400000));
  const [to, setTo] = useState(() => toDateInput(Date.now()));
  const [deviceId, setDeviceId] = useState('all');

  const [containers, setContainers] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadReport = useCallback(async (q) => {
    const [rRes, cRes] = await Promise.all([
      api.get('/reports/overview', { params: q }),
      api.get('/containers'),
    ]);
    setReport(rRes.data.data || null);
    setContainers(cRes.data.data || []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .get('/reports/overview', { params: { from, to, deviceId } })
      .then((rRes) => {
        if (!cancelled) setReport(rRes.data.data || null);
      })
      .catch((err) => {
        if (!cancelled) toast.error(getErrorMessage(err, 'Không tải được báo cáo'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [from, to, deviceId]);

  useEffect(() => {
    let cancelled = false;
    api.get('/containers')
      .then((res) => { if (!cancelled) setContainers(res.data.data || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const applyPresetDays = (days) => {
    const next = getPresetDates(days);
    setRangeDays(days);
    setTo(next.to);
    setFrom(next.from);
  };

  const downloadCsv = async (section) => {
    setExporting(true);
    try {
      const res = await api.get('/reports/export', {
        params: { from, to, deviceId, section },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `bao-cao-${section}-${to}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Đã xuất file CSV (hỗ trợ Unicode Excel)');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Xuất CSV thất bại'));
    } finally {
      setExporting(false);
    }
  };

  const kpi = report?.kpi || {};
  const maxTypeCount = useMemo(
    () => Math.max(1, ...(report?.alertsByType || []).map((t) => t.count)),
    [report?.alertsByType]
  );

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          icon={<FileBarChart />}
          title="Báo cáo & Thống kê vận hành"
          description="Tổng hợp mức độ an toàn, sự cố cảm biến, hiệu suất chuyến hàng và chi phí bảo trì"
        >
          <button
            onClick={() => loadReport({ from, to, deviceId }).catch(() => {})}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 shadow-2xs"
          >
            <RotateCw className="size-3.5" /> Làm mới
          </button>
          <button
            disabled={exporting}
            onClick={() => downloadCsv('vehicles')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
          >
            <Download className="size-3.5" /> CSV Đội xe
          </button>
          <button
            disabled={exporting}
            onClick={() => downloadCsv('alerts')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-50"
          >
            <Download className="size-3.5" /> CSV Sự cố
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 shadow-sm"
          >
            <Printer className="size-3.5" /> In / Xuất PDF
          </button>
        </PageHeader>
      </div>

      {/* Header dành riêng khi in PDF */}
      <div className="hidden print-only mb-4 border-b border-slate-300 pb-3">
        <h1 className="text-xl font-bold text-slate-900">BÁO CÁO VẬN HÀNH & AN TOÀN CONTAINER</h1>
        <p className="text-xs text-slate-600">
          Kỳ báo cáo: {from} đến {to} · Thiết bị: {deviceId === 'all' ? 'Toàn bộ đội xe' : deviceId}
        </p>
      </div>

      {/* Thanh chọn kỳ báo cáo */}
      <div className="no-print flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
          {[7, 14, 30, 60].map((d) => (
            <button
              key={d}
              onClick={() => applyPresetDays(d)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                rangeDays === d
                  ? 'bg-white text-blue-600 dark:text-blue-400 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {d} ngày
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="text-slate-500 font-medium">Từ:</label>
          <input
            type="date"
            value={from}
            onChange={(e) => { setRangeDays(null); setFrom(e.target.value); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700 outline-none focus:border-blue-500"
          />
          <label className="text-slate-500 font-medium">Đến:</label>
          <input
            type="date"
            value={to}
            onChange={(e) => { setRangeDays(null); setTo(e.target.value); }}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700 outline-none focus:border-blue-500"
          />
          <select
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-slate-700 outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="all">Toàn bộ đội xe</option>
            {containers.map((c) => (
              <option key={c._id} value={c.deviceId}>{c.code} — {c.deviceId}</option>
            ))}
          </select>
        </div>
      </div>

      {loading && !report ? (
        <div className="p-12 text-center text-slate-400 animate-pulse">Đang tổng hợp dữ liệu báo cáo...</div>
      ) : (
        <>
          {/* 5 KPI chính đồng bộ SummaryCard */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <SummaryCard
              icon={ShieldCheck}
              tone="emerald"
              label="Điểm an toàn"
              value={kpi.safetyScore ?? 100}
              unit="/100"
              subtitle="Trung bình toàn đội xe"
            />
            <SummaryCard
              icon={AlertTriangle}
              tone={(kpi.criticalAlerts || 0) > 0 ? 'rose' : 'amber'}
              label="Tổng sự cố"
              value={kpi.totalAlerts || 0}
              unit={kpi.criticalAlerts ? `(${kpi.criticalAlerts} cao)` : undefined}
              subtitle={`Tỉ lệ xử lý: ${kpi.resolvedRate ?? 100}%`}
            />
            <SummaryCard
              icon={Clock}
              tone="blue"
              label="Phản hồi trung bình"
              value={kpi.avgResponseMinutes !== null && kpi.avgResponseMinutes !== undefined ? kpi.avgResponseMinutes : '—'}
              unit={kpi.avgResponseMinutes !== null && kpi.avgResponseMinutes !== undefined ? 'phút' : undefined}
              subtitle="Thời gian tiếp nhận sự cố"
            />
            <SummaryCard
              icon={Truck}
              tone="indigo"
              label="Vận chuyển hoàn tất"
              value={kpi.completedTrips || 0}
              unit={`/ ${kpi.totalTrips || 0}`}
              subtitle={`Quãng đường: ${kpi.totalDistanceKm || 0} km`}
            />
            <SummaryCard
              icon={Wrench}
              tone="amber"
              label="Chi phí bảo trì"
              value={fmtCurrency(kpi.maintenanceCost)}
              subtitle={`${kpi.maintenanceCount || 0} phiếu · ${(kpi.telemetrySamples || 0).toLocaleString('vi-VN')} gói IoT`}
            />
          </div>

          {/* Biểu đồ xu hướng ECharts 6 + Phân bố loại sự cố */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs lg:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Diễn biến cảnh báo & chuyến hàng theo ngày</h3>
                  <p className="text-xs text-slate-500">Cột chồng biểu thị sự cố, đường xanh biểu thị số chuyến trong ngày</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-xs bg-amber-500 inline-block" /> Cảnh báo</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-xs bg-rose-500 inline-block" /> Nguy hiểm</span>
                  <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-blue-600 inline-block" /> Chuyến xe</span>
                </div>
              </div>
              <ReportTrendChart series={report?.dailySeries || []} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">Phân loại sự cố cảm biến</h3>
              <p className="mb-4 text-xs text-slate-500">Thống kê tần suất vi phạm theo nhóm cảm biến</p>

              {(report?.alertsByType || []).length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  <Activity className="mx-auto mb-2 size-8 text-emerald-400" />
                  Không có vi phạm ngưỡng trong kỳ
                </div>
              ) : (
                <div className="space-y-3">
                  {report.alertsByType.map((row) => (
                    <div key={row.type}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{ALERT_TYPE_LABELS[row.type] || row.type}</span>
                        <span className="font-semibold text-slate-900">
                          {row.count}
                          {row.critical > 0 && <span className="ml-1 text-rose-600">({row.critical}!)</span>}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500 transition-all"
                          style={{ width: `${Math.round((row.count / maxTypeCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bảng hiệu suất & an toàn từng xe */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-bold text-slate-900">Bảng tổng hợp hiệu suất & an toàn theo Container</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Container</th>
                    <th className="px-4 py-3">Tài xế</th>
                    <th className="px-4 py-3 text-center">Sự cố (Nguy hiểm)</th>
                    <th className="px-4 py-3 text-center">Chuyến xong / Km</th>
                    <th className="px-4 py-3 text-right">Bảo trì</th>
                    <th className="px-4 py-3 text-center">Nhiệt độ TB / Vmax</th>
                    <th className="px-4 py-3 text-center">Điểm an toàn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(report?.vehicleRanking || []).map((v) => (
                    <tr key={v._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{v.code}</div>
                        <div className="text-xs text-slate-400 font-mono">{v.deviceId}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{v.driverName}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold text-slate-900">{v.totalAlerts}</span>
                        {v.criticalAlerts > 0 && (
                          <span className="ml-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200">
                            {v.criticalAlerts} cao
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center text-slate-700">
                        {v.completedTrips} chuyến · <strong>{v.distanceKm}</strong> km
                      </td>
                      <td className="px-4 py-3 text-right text-slate-700">
                        <div>{fmtCurrency(v.maintenanceCost)}</div>
                        <div className="text-[11px] text-slate-400">{v.maintenanceCount} phiếu</div>
                      </td>
                      <td className="px-4 py-3 text-center text-xs text-slate-600">
                        {v.avgTemp !== null ? `${v.avgTemp}°C` : '—'} / {v.maxSpeed !== null ? `${v.maxSpeed} km/h` : '—'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                            v.safetyScore >= 85
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : v.safetyScore >= 60
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {v.safetyScore}/100
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(!report?.vehicleRanking || report.vehicleRanking.length === 0) && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                        Chưa có container nào trong hệ thống.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
