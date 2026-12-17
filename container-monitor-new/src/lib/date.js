// Tiện ích định dạng ngày giờ theo múi giờ địa phương (tránh lệch ngày UTC 00:00–06:59 GMT+7)
export function toLocalDateInput(value = new Date()) {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
