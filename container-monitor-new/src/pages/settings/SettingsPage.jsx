// src/pages/settings/SettingsPage.jsx
// Cấu hình ngưỡng cảnh báo cảm biến cục bộ — công tắc trượt chuẩn SaaS & đồng bộ trực tiếp đồng hồ đo ECharts
import { useState } from 'react';
import toast from 'react-hot-toast';
import PageHeader from '../../components/ui/PageHeader';
import { Settings, RotateCcw, Save, Info } from 'lucide-react';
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
      const w = Number(warning);
      const d = Number(danger);
      if (warning === '' || danger === '' || !Number.isFinite(w) || !Number.isFinite(d)) next[key] = 'Nhập số hợp lệ';
      else if (w < 0 || d < 0 || w > 100000 || d > 100000) next[key] = 'Giá trị từ 0 đến 100000';
      else if (w >= d) next[key] = 'Mức cảnh báo phải nhỏ hơn mức nguy hiểm';
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = () => {
    if (!validate()) {
      toast.error('Vui lòng kiểm tra lại các ngưỡng');
      return;
    }
    const clean = Object.fromEntries(
      METRICS.map(({ key }) => [
        key,
        {
          enabled: values[key].enabled,
          warning: Number(values[key].warning),
          danger: Number(values[key].danger),
        },
      ])
    );
    saveThresholds(clean);
    toast.success('Đã lưu ngưỡng cảnh báo & cập nhật đồng hồ đo');
  };

  const handleReset = () => {
    resetThresholds();
    setValues(DEFAULTS);
    setErrors({});
    toast.success('Đã khôi phục ngưỡng mặc định');
  };

  const inputCls =
    'w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-semibold text-slate-800 tabular-nums outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15 disabled:opacity-45';

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Settings />}
        title="Ngưỡng cảnh báo cảm biến"
        description="Tùy chỉnh ngưỡng vàng (Cảnh báo) và đỏ (Nguy hiểm) — đồng bộ trực tiếp lên thẻ đo & đồng hồ ECharts"
      >
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
        >
          <RotateCcw className="size-3.5" /> Khôi phục mặc định
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 shadow-2xs transition-colors cursor-pointer"
        >
          <Save className="size-3.5" /> Lưu cấu hình
        </button>
      </PageHeader>

      <div className="flex items-start gap-2.5 rounded-2xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-xs sm:text-[13px] text-slate-600">
        <Info className="mt-0.5 size-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <span>
          Khi số liệu <strong className="text-amber-600 dark:text-amber-400">≥ mức cảnh báo</strong> thẻ chuyển vàng,{' '}
          <strong className="text-rose-600 dark:text-rose-400">≥ mức nguy hiểm</strong> thẻ chuyển đỏ. Vạch chia trên các đồng hồ đo và thanh cảm biến sẽ tự động cập nhật theo cấu hình này.
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        {groups.map((group) => (
          <section key={group} className="rounded-2xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-5 py-3">
              <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">{group}</h2>
              <span className="font-mono text-[11px] text-slate-400">
                {METRICS.filter((m) => m.group === group).length} chỉ số
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {METRICS.filter((m) => m.group === group).map((m) => {
                const v = values[m.key];
                return (
                  <div
                    key={m.key}
                    className="p-4 sm:px-5 grid grid-cols-1 sm:grid-cols-[1fr_120px_120px] gap-3 sm:items-center"
                  >
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(v.enabled)}
                        aria-label={`Bật ngưỡng ${m.label}`}
                        onClick={() => update(m.key, 'enabled', !v.enabled)}
                        className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          v.enabled ? 'bg-blue-600' : 'bg-slate-200'
                        }`}
                      >
                        <span
                          className={`inline-block size-4 rounded-full bg-white shadow-xs transition-transform ${
                            v.enabled ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>

                      <div className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-800 truncate">{m.label}</span>
                        <span className="block font-mono text-[11px] text-slate-400">
                          {m.unit ? `Đơn vị: ${m.unit}` : 'Không đơn vị'}
                        </span>
                        {errors[m.key] && (
                          <span className="block text-xs font-medium text-rose-600 mt-1">{errors[m.key]}</span>
                        )}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] text-amber-600 dark:text-amber-400 mb-1 font-semibold">
                        Cảnh báo
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        className={inputCls}
                        disabled={!v.enabled}
                        value={v.warning}
                        onChange={(e) => update(m.key, 'warning', e.target.value)}
                        aria-label={`Mức cảnh báo ${m.label}`}
                      />
                    </div>

                    <div>
                      <span className="block text-[11px] text-rose-600 dark:text-rose-400 mb-1 font-semibold">
                        Nguy hiểm
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        className={inputCls}
                        disabled={!v.enabled}
                        value={v.danger}
                        onChange={(e) => update(m.key, 'danger', e.target.value)}
                        aria-label={`Mức nguy hiểm ${m.label}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};

export default SettingsPage;
