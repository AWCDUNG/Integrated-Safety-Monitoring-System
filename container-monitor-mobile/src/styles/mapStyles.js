// ==========================================
// Styles cho: screens/map/MapScreen.js
// ==========================================
// src/styles/mapStyles.js
import { StyleSheet } from 'react-native';
import { COLORS } from './common';

export const mapStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary },
  center: { flex: 1, backgroundColor: COLORS.bgPrimary, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: COLORS.textSecondary, marginTop: 12, fontSize: 13 },

  // Bản đồ chiếm 55% chiều cao, tự co theo màn hình
  mapWrap: { height: '55%' },
  map: { flex: 1 },

  // Nút nổi
  fabCol: { position: 'absolute', right: 12, top: 12, gap: 8 },
  fab: {
    backgroundColor: '#1e293b',
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#334155',
    elevation: 4,
  },
  fabActive: { borderColor: COLORS.accent, backgroundColor: 'rgba(2, 132, 199, 0.35)' },

  // Marker xe
  markerPin: {
    backgroundColor: '#0284c7',
    borderRadius: 20,
    padding: 8,
    borderWidth: 3,
    borderColor: '#fff',
    elevation: 5,
  },

  // Panel thông tin phía dưới
  infoPanel: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: -20,
    padding: 20,
    paddingTop: 16,
  },
  dragHandle: { width: 40, height: 4, backgroundColor: '#475569', borderRadius: 2, alignSelf: 'center', marginBottom: 14 },
  panelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  panelTitle: { color: COLORS.textPrimary, fontSize: 16, fontWeight: 'bold' },
  panelSub: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },

  // Badge trạng thái GPS
  gpsBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16, gap: 4 },
  gpsValid: { backgroundColor: COLORS.successBg },
  gpsInvalid: { backgroundColor: COLORS.dangerBg },
  gpsBadgeText: { color: COLORS.textPrimary, fontSize: 10, fontWeight: 'bold' },

  // Lỗi tải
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
    marginBottom: 12,
  },
  errorText: { flex: 1, color: '#fca5a5', fontSize: 12 },

  // Grid thông tin GPS
  gpsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gpsItem: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: COLORS.bgCard,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  gpsLabel: { color: COLORS.textMuted, fontSize: 10 },
  gpsValue: { color: COLORS.accent, fontSize: 15, fontWeight: 'bold', marginTop: 2 },

  // Nút hành động
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.bgCard,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  actionBtnPrimary: { backgroundColor: 'rgba(2, 132, 199, 0.15)', borderColor: COLORS.accent },
  actionBtnText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  actionBtnTextPrimary: { color: COLORS.accent },

  // Chưa có GPS
  noGps: { alignItems: 'center', marginTop: 20 },
  noGpsText: { color: COLORS.textSecondary, fontSize: 13, marginTop: 8, textAlign: 'center' },
});