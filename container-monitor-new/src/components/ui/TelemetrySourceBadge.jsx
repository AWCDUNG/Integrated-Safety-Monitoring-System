// src/components/ui/TelemetrySourceBadge.jsx
// Phân biệt trực quan nguồn dữ liệu thực tế từ ESP32 với dữ liệu mẫu trên RAM
import React from 'react';
import { Radio, Sparkles } from 'lucide-react';
import { isSampleTelemetry } from '@/lib/telemetry';

export default function TelemetrySourceBadge({ data, compact = false }) {
  if (!data) return null;
  const sample = isSampleTelemetry(data);

  if (sample) {
    return (
      <span
        title="Dữ liệu mẫu theo từng xe tính trên RAM — không ghi vào cơ sở dữ liệu"
        className={`inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 font-semibold text-indigo-700 ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
        }`}
      >
        <Sparkles className={compact ? 'size-2.5' : 'size-3'} />
        {compact ? 'Mẫu' : 'Dữ liệu mẫu'}
      </span>
    );
  }

  return (
    <span
      title="Dữ liệu thực tế từ thiết bị phần cứng"
      className={`inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 font-semibold text-emerald-700 ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      }`}
    >
      <Radio className={compact ? 'size-2.5' : 'size-3'} />
      {compact ? 'Thực tế' : 'Mạch ESP32 thật'}
    </span>
  );
}
