// ==========================================
// Styles cho: screens/alerts/AlertListScreen.js
// ==========================================
// src/styles/alertStyles.js
import { StyleSheet } from 'react-native';
import { COLORS } from './common';

export const alertStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  center: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: { color: COLORS.textSecondary, marginTop: 12, fontSize: 13 },
  list: { padding: 16, paddingTop: 8, gap: 12, flexGrow: 1 },

  // Bộ lọc
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: COLORS.bgCard,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: 'rgba(56, 189, 248, 0.16)', borderColor: '#38bdf8' },
  filterText: { color: COLORS.textMuted, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: '#7dd3fc' },
  bulkRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  bulkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0284c7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  bulkBtnText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },

  // Card cảnh báo
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  badgeText: { fontSize: 10, fontWeight: 'bold' },
  timeText: { color: COLORS.textMuted, fontSize: 11 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  alertTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: 'bold', flex: 1 },
  alertMsg: { color: COLORS.textDark, fontSize: 13, lineHeight: 18 },

  // Footer
  footer: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  deviceTag: { color: COLORS.textSecondary, fontSize: 11, flexShrink: 1 },
  actionRow: { flexDirection: 'row', gap: 6 },
  ackBtn: {
    backgroundColor: 'rgba(56, 189, 248, 0.16)',
    borderWidth: 1,
    borderColor: '#0284c7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  ackBtnText: { color: '#7dd3fc', fontSize: 11, fontWeight: 'bold' },
  resolveBtn: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderWidth: 1,
    borderColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  resolveBtnText: { color: '#6ee7b7', fontSize: 11, fontWeight: 'bold' },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  statusPillText: { fontSize: 10, fontWeight: 'bold' },

  // Empty / error state
  emptyContainer: { alignItems: 'center', marginTop: 60 },
  emptyTitle: { color: COLORS.success, fontSize: 16, fontWeight: 'bold', marginTop: 12 },
  errorTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: 'bold', marginTop: 12 },
  emptySub: { color: COLORS.textMuted, fontSize: 13, marginTop: 4, textAlign: 'center', paddingHorizontal: 30 },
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