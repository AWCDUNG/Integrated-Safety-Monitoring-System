// src/styles/containerListStyles.js
import { StyleSheet } from 'react-native';
import { COLORS } from './common';

export const containerListStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  center: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  loadingText: { color: COLORS.textSecondary, marginTop: 12, fontSize: 13 },
  list: { padding: 16, gap: 12, flexGrow: 1 },

  // Card container
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardWarning: { borderColor: '#fbbf24' },
  cardDanger: { borderColor: '#ef4444' },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 10,
    marginBottom: 10,
  },
  cardTitleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  codeText: { color: COLORS.textPrimary, fontSize: 16, fontWeight: 'bold' },
  typeText: { color: COLORS.textMuted, fontSize: 12, marginTop: 2 },

  // Status badge
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  statusText: { fontSize: 11, fontWeight: 'bold' },

  // Info rows
  cardBody: { gap: 6 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between' },
  infoLabel: { color: COLORS.textSecondary, fontSize: 13 },
  infoVal: { color: '#e2e8f0', fontWeight: '600', fontSize: 13 },

  // Dữ liệu realtime thu gọn
  liveRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  liveChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  liveText: { color: COLORS.textPrimary, fontSize: 12, fontWeight: '600' },

  // Empty / error state
  emptyContainer: { alignItems: 'center', marginTop: 60 },
  emptyEmoji: { fontSize: 40, marginBottom: 12 },
  emptyTitle: { color: COLORS.textDark, fontSize: 16, fontWeight: 'bold', marginTop: 12 },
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