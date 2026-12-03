// src/pages/settings/SettingsPage.jsx
import { useState } from 'react';
import toast from 'react-hot-toast';
import PageHeader from '../../components/ui/PageHeader';
import { Settings } from 'lucide-react';
import { METRICS, loadThresholds, saveThresholds, resetThresholds, DEFAULTS } from '../../lib/thresholds';

const groups = [...new Set(METRICS.map((m) => m.group))];

const SettingsPage = () => {
  const [values, setValues] = useState(() => loadThresholds());
  const [errors, setErrors] = useState({});

  const update = (key, field, raw) => {
    setValues((prev) => ({ ...prev, [key]: { ...prev[key], [field]: raw } }));
  };

  const validate = () => {
    const next = {};
    METRICS.forEach(({ key }) => {
      const { warning, danger, enabled } = values[key];
      if (!enabled) return;
      const w = Number(warning), d = Number(danger);
      if (warning === '' || danger === '' || !Number.isFinite(w) || !Number.isFinite(d)) next[key] = 'Nhập số hợp lệ';
      else if (w < 0 || d < 0 || w > 100000 || d > 100000) next[key] = 'Giá trị từ 0 đến 100000';
      else if (w >= d) next[key] = 'Mức cảnh báo phải nhỏ hơn mức nguy hiểm';
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = () => {
    if (!validate()) { toast.error('Vui lòng kiểm tra lại các ngưỡng'); return; }
    const clean = Object.fromEntries(METRICS.map(({ key }) => [key, {
      enabled: values[key].enabled, warning: Number(values[key].warning), danger: Number(values[key].danger),
    }]));
    saveThresholds(clean);
    toast.success('Đã lưu ngưỡng cảnh báo');
  };

  const handleReset = () => {
    resetThresholds();
    setValues(DEFAULTS);
    setErrors({});
    toast.success('Đã khôi phục ngưỡng mặc định');
  };

  const inputCls = 'w-full bg-white border border-slate-200 text-slate-800 text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 disabled:opacity-50 shadow-sm';

  return (
    <div className="space-y-5">
      <PageHeader icon={<Settings />} title="Ngưỡng cảnh báo" description="Đặt mức cảnh báo và nguy hiểm riêng cho từng chỉ số cảm biến" />

      <div className="rounded-xl border border-slate-200 bg-blue-50/50 p-4 text-sm text-slate-600">
        Khi số liệu <span className="text-amber-600 font-semibold">≥ mức cảnh báo</span> thẻ chuyển vàng,
        <span className="text-rose-600 font-semibold"> ≥ mức nguy hiểm</span> thẻ chuyển đỏ. Ngưỡng được lưu trên trình duyệt này.
      </div>

      {groups.map((group) => (
        <section key={group} className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <h2 className="px-4 py-3 border-b border-slate-200 text-sm font-semibold text-slate-800 uppercase tracking-wider bg-slate-50/60">{group}</h2>
          <div className="divide-y divide-slate-100">
            {METRICS.filter((m) => m.group === group).map((m) => {
              const v = values[m.key];
              return (
                <div key={m.key} className="p-4 grid grid-cols-1 sm:grid-cols-[1fr_140px_140px] gap-3 sm:items-center">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={v.enabled} onChange={(e) => update(m.key, 'enabled', e.target.checked)}
                      className="h-4 w-4 accent-primary" aria-label={`Bật ngưỡng ${m.label}`} />
                    <span>
                      <span className="block font-medium text-slate-800">{m.label}</span>
                      <span className="block text-xs text-slate-400">{m.unit ? `Đơn vị: ${m.unit}` : 'Không đơn vị'}</span>
                      {errors[m.key] && <span className="block text-xs text-rose-600 mt-1">{errors[m.key]}</span>}
                    </span>
                  </label>
                  <div>
                    <span className="block text-[11px] text-amber-600 mb-1 font-medium">Cảnh báo từ</span>
                    <input type="number" min="0" step="any" className={inputCls} disabled={!v.enabled}
                      value={v.warning} onChange={(e) => update(m.key, 'warning', e.target.value)} aria-label={`Mức cảnh báo ${m.label}`} />
                  </div>
                  <div>
                    <span className="block text-[11px] text-rose-600 mb-1 font-medium">Nguy hiểm từ</span>
                    <input type="number" min="0" step="any" className={inputCls} disabled={!v.enabled}
                      value={v.danger} onChange={(e) => update(m.key, 'danger', e.target.value)} aria-label={`Mức nguy hiểm ${m.label}`} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sticky bottom-0 bg-slate-50/90 backdrop-blur py-3">
        <button onClick={handleReset} className="px-4 py-2 rounded-lg border border-slate-200 text-sm text-slate-700 hover:bg-slate-100 transition-colors shadow-sm">Khôi phục mặc định</button>
        <button onClick={handleSave} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 shadow-sm transition-colors">Lưu ngưỡng</button>
      </div>
    </div>
  );
};

export default SettingsPage;
