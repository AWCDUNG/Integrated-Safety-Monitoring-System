// src/components/map/ReportHazardModal.jsx
// Hộp thoại ghim báo cáo sự cố giao thông trực tiếp lên bản đồ (Admin & Tài xế)
import { useEffect, useState } from 'react';
import { AlertTriangle, Clock, MapPin, ShieldAlert, X } from 'lucide-react';
import { ROAD_HAZARD_CATEGORIES } from '../../lib/roadHazardMeta';

const RADIUS_OPTIONS = [
  { value: 0.3, label: '300m (Cục bộ)' },
  { value: 0.6, label: '600m (Ngã tư)' },
  { value: 1.2, label: '1.2 km (Tuyến dài)' },
];

const DURATION_OPTIONS = [
  { value: 1, label: '1 giờ' },
  { value: 3, label: '3 giờ' },
  { value: 6, label: '6 giờ' },
  { value: 12, label: '12 giờ' },
];

export default function ReportHazardModal({ coord, onClose, onSubmit }) {
  const [category, setCategory] = useState('congestion');
  const [severity, setSeverity] = useState('warning');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [radiusKm, setRadiusKm] = useState(0.6);
  const [durationHours, setDurationHours] = useState(3);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!coord) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [coord, onClose]);

  if (!coord) return null;

  const selectedMeta =
    ROAD_HAZARD_CATEGORIES.find((c) => c.key === category) || ROAD_HAZARD_CATEGORIES[0];

  const handleSelectCategory = (key) => {
    setCategory(key);
    if (key === 'accident' || key === 'flood') {
      setSeverity('danger');
    } else if (key === 'congestion') {
      setSeverity('warning');
    }
    if (key === 'construction' || key === 'flood') {
      setDurationHours(6);
    } else {
      setDurationHours(3);
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({
        category,
        severity,
        title: title.trim() || selectedMeta.label,
        note: note.trim(),
        latitude: coord.lat,
        longitude: coord.lng,
        radiusKm,
        durationHours,
      });
      setTitle('');
      setNote('');
      onClose?.();
    } catch {
      // Lỗi đã được toast bên useRoadHazards
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden animate-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="grid size-8 place-items-center rounded-lg bg-orange-50 text-orange-600 border border-orange-200">
              <AlertTriangle className="size-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Báo sự cố / kẹt xe trên đường</h3>
              <p className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                <MapPin className="size-3 text-orange-500" />
                {coord.lat.toFixed(5)}, {coord.lng.toFixed(5)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="p-5 space-y-4">
          {/* Chọn loại sự cố */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Loại sự cố
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ROAD_HAZARD_CATEGORIES.map((cat) => {
                const active = category === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => handleSelectCategory(cat.key)}
                    className={`rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                    style={
                      active
                        ? { backgroundColor: cat.color, borderColor: cat.color }
                        : undefined
                    }
                  >
                    {cat.short}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">{selectedMeta.tip}</p>
          </div>

          {/* Mức độ ảnh hưởng tới định tuyến A -> B */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Mức độ ưu tiên tránh đường
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSeverity('warning')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  severity === 'warning'
                    ? 'border-amber-500 bg-amber-50 text-amber-800 ring-1 ring-amber-500/30'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <AlertTriangle className="size-3.5 text-amber-600" />
                <span>Chú ý (-10 điểm)</span>
              </button>
              <button
                type="button"
                onClick={() => setSeverity('danger')}
                className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  severity === 'danger'
                    ? 'border-rose-600 bg-rose-50 text-rose-800 ring-1 ring-rose-500/30'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <ShieldAlert className="size-3.5 text-rose-600" />
                <span>Nghiêm trọng (-22 điểm)</span>
              </button>
            </div>
          </div>

          {/* Mô tả ngắn */}
          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Tiêu đề hiển thị trên bản đồ
              </label>
              <input
                type="text"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`VD: ${selectedMeta.label} tại nút giao...`}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ghi chú chi tiết (tùy chọn)
              </label>
              <textarea
                rows={2}
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="VD: Xe chết máy chiếm làn phải, hàng container nên đi đường vòng..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none resize-none"
              />
            </div>
          </div>

          {/* Bán kính & Thời hạn tự xóa */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Phạm vi cảnh báo
              </label>
              <div className="flex flex-wrap gap-1">
                {RADIUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRadiusKm(opt.value)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      radiusKm === opt.value
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                <Clock className="size-3" />
                Tự gỡ sau
              </label>
              <div className="flex flex-wrap gap-1">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDurationHours(opt.value)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      durationHours === opt.value
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-orange-600 hover:bg-orange-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Đang gửi...' : 'Ghim lên bản đồ'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
