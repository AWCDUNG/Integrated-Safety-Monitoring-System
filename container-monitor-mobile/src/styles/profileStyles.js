// ==========================================
// Styles cho: screens/profile/ProfileScreen.js
// ==========================================
import { StyleSheet } from 'react-native';
import { COLORS } from './common';

export const profileStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bgPrimary, padding: 16 },

  // Card thông tin cá nhân
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 14,
    padding: 20,
    marginBottom: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.accentDark,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: { color: '#ffffff', fontSize: 26, fontWeight: 'bold' },
  name: { color: COLORS.textPrimary, fontSize: 18, fontWeight: 'bold' },
  email: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.accentDarker,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    marginTop: 10,
  },
  roleText: { color: '#e0f2fe', fontSize: 11, fontWeight: 'bold' },

  // Section title
  sectionTitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: 'bold',
    letterSpacing: 0.5,
    marginBottom: 12,
    alignSelf: 'flex-start',
  },

  // Info rows
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.bgPrimary,
  },
  label: { color: COLORS.textSecondary, fontSize: 13 },
  val: { color: '#e2e8f0', fontSize: 13, fontWeight: '600' },

  // Badge kết nối
  connBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  connOnline: { backgroundColor: COLORS.successBg },
  connOffline: { backgroundColor: COLORS.dangerBg },
  connText: { color: COLORS.textPrimary, fontSize: 11, fontWeight: 'bold' },

  // Nút đăng xuất
  logoutBtn: {
    flexDirection: 'row',
    backgroundColor: COLORS.dangerDark,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  logoutText: { color: '#ffffff', fontWeight: 'bold', fontSize: 14, letterSpacing: 0.5 },
});
