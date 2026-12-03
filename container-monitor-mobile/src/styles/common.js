// src/styles/common.js
// ==========================================
// Styles dùng chung cho toàn bộ app
// ==========================================
import { StyleSheet } from 'react-native';

export const COLORS = {
  // Nền: 3 lớp rõ ràng (nền → thẻ → ô nhập)
  bgPrimary: '#0a0f1c',    // Nền chính (gần đen, ngả xanh)
  bgCard: '#131b2e',       // Thẻ nổi lên so với nền
  bgInput: '#0d1424',      // Ô nhập liệu
  border: '#243049',       // Viền dịu

  // Chữ
  textPrimary: '#f1f5f9',
  textSecondary: '#a3b1c6',
  textMuted: '#6b7a93',
  textDark: '#d5deea',

  // Màu nhấn (xanh cyan-sky)
  accent: '#4cc3ff',
  accentDark: '#0b8fe0',
  accentDarker: '#0a6fb3',

  // Trạng thái
  success: '#3ddc97',
  successBg: '#0b4a36',
  warning: '#ffc247',
  warningBg: '#6b3a0c',
  danger: '#ff5a5f',
  dangerBg: '#7a1d24',
  dangerDark: '#9b1f28',
  dangerLight: '#ffb3b6',
  dangerBorder: '#c42d36',
  warningLight: '#ffe29a',
  warningBorder: '#e08a1a',
  infoBg: '#131b2e',
  infoText: '#9cc8ff',
  infoBorder: '#3b82f6',
};

export const commonStyles = StyleSheet.create({
  // Layout
  screenContainer: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    padding: 16,
  },
  centerContainer: {
    flex: 1,
    backgroundColor: COLORS.bgPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Card
  card: {
    backgroundColor: COLORS.bgCard,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  // Text
  loadingText: {
    color: COLORS.textSecondary,
    marginTop: 12,
    fontSize: 13,
  },

  // Divider
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 12,
  },

  // Empty state
  emptyContainer: {
    alignItems: 'center',
    marginTop: 60,
  },
  emptyEmoji: {
    fontSize: 44,
    marginBottom: 12,
  },
  emptyTitle: {
    color: COLORS.textDark,
    fontSize: 16,
    fontWeight: 'bold',
  },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 30,
  },
});