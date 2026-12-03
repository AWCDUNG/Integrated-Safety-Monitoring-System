// src/styles/dashboardStyles.js
import { StyleSheet } from 'react-native';
import { COLORS } from './common';

export const dashboardStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    padding: 16,
  },

  // Header
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    marginTop: 8,
  },
  greeting: { color: COLORS.textSecondary, fontSize: 13 },
  userName: { color: COLORS.textPrimary, fontSize: 18, fontWeight: 'bold' },
  userRole: { color: COLORS.accent, fontSize: 12, fontWeight: '600', marginTop: 2 },

  // Badge trạng thái kết nối
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  badgeOnline: { backgroundColor: COLORS.successBg },
  badgeOffline: { backgroundColor: COLORS.dangerBg },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 6 },
  dotOnline: { backgroundColor: COLORS.success },
  dotOffline: { backgroundColor: COLORS.danger },
  dotStale: { backgroundColor: '#64748b' },
  dotCaution: { backgroundColor: '#fbbf24' },
  badgeText: { fontSize: 11, fontWeight: 'bold', color: COLORS.textPrimary },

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

  // Thẻ thống kê
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  statCard: {
    flex: 1,
    backgroundColor: COLORS.bgCard,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  statNumber: { color: COLORS.accent, fontSize: 22, fontWeight: 'bold', marginTop: 4 },
  textOnline: { color: COLORS.success },
  textOffline: { color: COLORS.danger },
  statLabel: { color: COLORS.textSecondary, fontSize: 11, marginTop: 4, textAlign: 'center' },

  // Section
  section: { marginBottom: 20 },
  sectionTitle: { color: COLORS.textDark, fontSize: 13, fontWeight: 'bold', letterSpacing: 0.5, marginBottom: 10 },
  seeAll: { color: COLORS.accent, fontSize: 12, fontWeight: '600', textAlign: 'center', paddingVertical: 8 },

  // Telemetry card (viền đổi màu theo mức độ)
  telemetryCard: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  cardOk: { borderColor: COLORS.accent },
  cardWarning: { borderColor: '#fbbf24' },
  cardDanger: { borderColor: '#ef4444' },
  telemetryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 8,
  },
  telemetryTitle: { color: COLORS.textPrimary, fontSize: 15, fontWeight: 'bold' },
  containerTag: { color: COLORS.accent, fontWeight: 'bold', fontSize: 12, marginTop: 2 },
  agoRow: { flexDirection: 'row', alignItems: 'center' },
  telemetryTime: { color: COLORS.textMuted, fontSize: 11 },

  // Grid cảm biến
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricItem: { width: '47%', flexGrow: 1, backgroundColor: COLORS.bgPrimary, padding: 10, borderRadius: 8 },
  metricLabel: { color: COLORS.textSecondary, fontSize: 11 },
  metricValue: { color: COLORS.textPrimary, fontSize: 15, fontWeight: 'bold', marginTop: 2 },
  textWarning: { color: COLORS.danger },
  valCaution: { color: '#fbbf24' },

  // Alert badges
  alertRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  alertBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.dangerBg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  alertBadgeText: { color: COLORS.dangerLight, fontSize: 11, fontWeight: 'bold' },
  safeBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.successBg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  safeBadgeText: { color: COLORS.success, fontSize: 11, fontWeight: 'bold' },

  // Chờ dữ liệu / mất tín hiệu (bên trong thẻ)
  waitBox: { alignItems: 'center', paddingVertical: 12, gap: 6 },

  // Empty state
  emptyCard: {
    backgroundColor: COLORS.bgCard,
    padding: 24,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: { color: COLORS.textSecondary, fontSize: 13, textAlign: 'center' },
  emptyHint: { color: '#475569', fontSize: 11, marginTop: 6 },
});