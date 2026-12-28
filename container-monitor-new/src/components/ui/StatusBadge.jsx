// src/components/ui/StatusBadge.jsx
// Badge trạng thái chuẩn công nghiệp — chấm màu tinh tế, rõ ràng ở cả Light & Dark Mode
import React from 'react';

const VARIANTS = {
  // Sensor status
  BINH_THUONG: { cls: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80', dot: 'bg-emerald-500', label: 'Bình thường' },
  AN_TOAN:     { cls: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80', dot: 'bg-emerald-500', label: 'An toàn' },
  ON_DINH:     { cls: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80', dot: 'bg-emerald-500', label: 'Ổn định' },
  CANH_BAO:    { cls: 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200/80', dot: 'bg-amber-500', label: 'Cảnh báo' },
  RUNG_NHE:    { cls: 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200/80', dot: 'bg-amber-500', label: 'Rung nhẹ' },
  NGUY_HIEM:   { cls: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200/80', dot: 'bg-rose-500 animate-pulse', label: 'Nguy hiểm' },
  VA_DAP:      { cls: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200/80', dot: 'bg-rose-500 animate-pulse', label: 'Va đập' },

  // Fire risk
  THAP: { cls: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80', dot: 'bg-emerald-500', label: 'Thấp' },
  CAO:  { cls: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200/80', dot: 'bg-rose-500 animate-pulse', label: 'Cao' },

  // Container & User status
  active:      { cls: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80', dot: 'bg-emerald-500', label: 'Hoạt động' },
  inactive:    { cls: 'bg-slate-100 text-slate-600 border-slate-200/80', dot: 'bg-slate-400', label: 'Ngưng' },
  maintenance: { cls: 'bg-amber-50 text-amber-700 dark:text-amber-300 border-amber-200/80', dot: 'bg-amber-500', label: 'Bảo trì' },

  // Motion / Boolean
  true:        { cls: 'bg-rose-50 text-rose-700 dark:text-rose-300 border-rose-200/80', dot: 'bg-rose-500', label: 'Có' },
  false:       { cls: 'bg-emerald-50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80', dot: 'bg-emerald-500', label: 'Không' },
  'Di chuyen': { cls: 'bg-blue-50 text-blue-700 dark:text-blue-300 border-blue-200/80', dot: 'bg-blue-500', label: 'Di chuyển' },
  'Di chuyển': { cls: 'bg-blue-50 text-blue-700 dark:text-blue-300 border-blue-200/80', dot: 'bg-blue-500', label: 'Di chuyển' },
  'Đang dừng': { cls: 'bg-slate-100 text-slate-700 border-slate-200/80', dot: 'bg-slate-400', label: 'Đang dừng' },
  Dung:        { cls: 'bg-slate-100 text-slate-700 border-slate-200/80', dot: 'bg-slate-400', label: 'Đang dừng' },
  'Dừng':      { cls: 'bg-slate-100 text-slate-700 border-slate-200/80', dot: 'bg-slate-400', label: 'Đang dừng' },
};

const StatusBadge = ({ value, customLabel }) => {
  const key = String(value);
  const variant = VARIANTS[key] || {
    cls: 'bg-slate-100 text-slate-600 border-slate-200/80',
    dot: 'bg-slate-400',
    label: key,
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${variant.cls}`}>
      <span className={`size-1.5 rounded-full shrink-0 ${variant.dot}`} />
      {customLabel || variant.label}
    </span>
  );
};

export default StatusBadge;
