// src/styles/containerDetailStyles.js
import { StyleSheet } from 'react-native';
import { COLORS } from './common';

export const containerDetailStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, padding: 16 },

  // Lỗi tải dữ liệu
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  errorText: { flex: 1, color: '#fca5a5', fontSize: 12 },

  // Thẻ thông tin
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  headLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 20, fontWeight: 'bold', color: COLORS.textPrimary },
  subTitle: { fontSize: 13, color: COLORS.accent, marginTop: 4 },
  levelBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  levelText: { fontSize: 11, fontWeight: 'bold' },
  agoText: { color: COLORS.textMuted, fontSize: 11, marginTop: 8 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  label: { color: COLORS.textSecondary, fontSize: 13 },
  value: { color: '#f1f5f9', fontWeight: '600', fontSize: 13 },
  statusVal: { color: COLORS.success, textTransform: 'uppercase' },

  // Section header
  sectionHeader: { color: COLORS.textSecondary, fontSize: 12, fontWeight: 'bold', letterSpacing: 0.5, marginBottom: 14 },

  // Grid cảm biến
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  box: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: COLORS.bgPrimary,
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.bgCard,
  },
  boxLabel: { color: COLORS.textMuted, fontSize: 10, textAlign: 'center', marginTop: 4 },
  boxVal: { color: COLORS.accent, fontSize: 15, fontWeight: 'bold', marginTop: 2, textAlign: 'center' },
  textDanger: { color: COLORS.danger },
  textCaution: { color: '#fbbf24' },

  // Chưa có dữ liệu
  emptyBox: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  emptyText: { color: COLORS.textMuted, fontSize: 13, textAlign: 'center' },

  // Panel trạng thái cảnh báo
  statusGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statusItem: { width: '47%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: 8, gap: 8 },
  statusDanger: { backgroundColor: COLORS.dangerBg },
  statusWarning: { backgroundColor: COLORS.warningBg },
  statusSafe: { backgroundColor: COLORS.bgPrimary },
  statusLabel: { color: '#e2e8f0', fontSize: 11, flex: 1 },

  // Motion
  motionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  motionLabel: { color: COLORS.textSecondary, fontSize: 12 },
  motionVal: { color: COLORS.accent, fontSize: 12, fontWeight: 'bold' },

  // Nút hành động
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    paddingVertical: 14,
    gap: 6,
  },
  actionBlue: { backgroundColor: '#0284c7' },
  actionGreen: { backgroundColor: '#059669' },
  actionText: { color: '#fff', fontSize: 13, fontWeight: 'bold' },
});