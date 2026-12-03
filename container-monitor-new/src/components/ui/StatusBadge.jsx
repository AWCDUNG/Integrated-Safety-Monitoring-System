// src/components/ui/StatusBadge.jsx
// Badge hiển thị trạng thái — Tươi sáng, mềm mại, hiện đại theo chuẩn Tailwind
import React from 'react';

const VARIANTS = {
  // Sensor status
  'BINH_THUONG': { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Bình thường' },
  'AN_TOAN':     { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'An toàn' },
  'ON_DINH':     { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Ổn định' },
  'CANH_BAO':    { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Cảnh báo' },
  'RUNG_NHE':    { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Rung nhẹ' },
  'NGUY_HIEM':   { cls: 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse', label: 'Nguy hiểm' },
  'VA_DAP':      { cls: 'bg-rose-50 text-rose-700 border-rose-200 animate-pulse', label: 'Va đập' },

  // Fire risk
  'THAP':  { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Thấp' },
  'CAO':   { cls: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Cao' },

  // Container status
  'active':      { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Hoạt động' },
  'inactive':    { cls: 'bg-slate-100 text-slate-600 border-slate-200', label: 'Ngưng' },
  'maintenance': { cls: 'bg-amber-50 text-amber-700 border-amber-200', label: 'Bảo trì' },

  // Motion / Boolean
  'true':       { cls: 'bg-rose-50 text-rose-700 border-rose-200', label: 'Có' },
  'false':      { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Không' },
  'Di chuyen':  { cls: 'bg-blue-50 text-blue-700 border-blue-200', label: 'Di chuyển' },
  'Di chuyển':  { cls: 'bg-blue-50 text-blue-700 border-blue-200', label: 'Di chuyển' },
  'Đang dừng':  { cls: 'bg-slate-100 text-slate-700 border-slate-200', label: 'Đang dừng' },
  'Dung':       { cls: 'bg-slate-100 text-slate-700 border-slate-200', label: 'Đang dừng' },
  'Dừng':       { cls: 'bg-slate-100 text-slate-700 border-slate-200', label: 'Đang dừng' },
};

const StatusBadge = ({ value, customLabel }) => {
  const key = String(value);
  const variant = VARIANTS[key] || { cls: 'bg-slate-100 text-slate-600 border-slate-200', label: key };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${variant.cls}`}>
      {customLabel || variant.label}
    </span>
  );
};

export default StatusBadge;
