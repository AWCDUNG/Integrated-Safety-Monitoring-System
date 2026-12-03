// src/styles/chartStyles.js
import { StyleSheet } from 'react-native';
import { COLORS } from './common';

export const chartStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, padding: 16 },
  center: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },

  // Card chứa biểu đồ
  chartCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chartHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  chartTitle: { color: COLORS.textPrimary, fontSize: 14, fontWeight: 'bold' },
  chartSub: { color: COLORS.textMuted, fontSize: 11 },
  chartInner: { borderRadius: 12, marginLeft: -8 },

  // Chip chọn số mẫu
  chipRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.bgPrimary,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: 'rgba(2, 132, 199, 0.2)',
    borderColor: COLORS.accent,
  },
  chipText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: COLORS.accent },

  // Header thông tin
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 4,
  },
  deviceTag: { color: COLORS.accent, fontSize: 14, fontWeight: 'bold' },
  recordCount: { color: COLORS.textMuted, fontSize: 11 },

  // Loading / error / empty
  loadingText: { color: COLORS.textSecondary, marginTop: 12, fontSize: 13 },
  emptyContainer: { alignItems: 'center', marginTop: 60 },
  emptyTitle: { color: COLORS.textDark, fontSize: 15, fontWeight: 'bold', marginTop: 12 },
  emptySub: { color: COLORS.textMuted, fontSize: 12, marginTop: 4, textAlign: 'center', paddingHorizontal: 40 },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0284c7',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 20,
  },
  retryText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
});

// Cấu hình chung cho biểu đồ
export const CHART_CONFIG = {
  backgroundColor: 'transparent',
  backgroundGradientFrom: '#1e293b',
  backgroundGradientTo: '#1e293b',
  decimalCount: 1,
  color: (opacity = 1) => `rgba(56, 189, 248, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(148, 163, 184, ${opacity})`,
  propsForDots: {
    r: '3',
    strokeWidth: '1',
    stroke: '#0284c7',
  },
  propsForBackgroundLines: {
    strokeDasharray: '',
    stroke: 'rgba(51, 65, 85, 0.5)',
    strokeWidth: 1,
  },
  style: {
    borderRadius: 12,
  },
};