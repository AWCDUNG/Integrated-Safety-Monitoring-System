// Tiện ích nhận diện nguồn dữ liệu mẫu trên RAM vs thiết bị thật
export function isSampleTelemetry(data) {
  return Boolean(data && (data.isSimulated || data.source === 'sample'));
}
