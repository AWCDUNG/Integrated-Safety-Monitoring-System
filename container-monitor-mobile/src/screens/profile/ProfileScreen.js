// src/screens/profile/ProfileScreen.js
import React, { useState, useCallback } from 'react';
import {
  Text,
  View,
  TouchableOpacity,
  Alert,
  ScrollView,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';
import { authApi } from '../../api/authApi';
import { CONFIG } from '../../config';
import { profileStyles as styles } from '../../styles/profileStyles';
import { COLORS } from '../../styles/common';

const ROLE_LABEL = { Admin: 'Admin cao nhất', Driver: 'Tài xế', Guest: 'Khách (Chỉ xem)' };
const APP_VERSION = Constants.expoConfig?.version || '1.0.0';
const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('vi-VN') : '—');

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const { isConnected } = useSocket();
  const [meDetail, setMeDetail] = useState(null);

  // Modal đổi mật khẩu
  const [pwModal, setPwModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      authApi
        .getMe()
        .then((res) => {
          if (!cancelled && res?.data) setMeDetail(res.data);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const handleLogout = () => {
    Alert.alert('Xác nhận đăng xuất', 'Bạn có chắc chắn muốn đăng xuất khỏi ứng dụng?', [
      { text: 'Hủy', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: () => logout() },
    ]);
  };

  const submitChangePw = async () => {
    if (!currentPassword || !newPassword) {
      return Alert.alert('Thiếu thông tin', 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.');
    }
    if (newPassword.length < 8) {
      return Alert.alert('Chưa hợp lệ', 'Mật khẩu mới phải từ 8 đến 72 ký tự.');
    }
    if (newPassword !== confirmPassword) {
      return Alert.alert('Chưa khớp', 'Mật khẩu xác nhận không khớp.');
    }
    setPwBusy(true);
    try {
      const res = await authApi.changePassword({ currentPassword, newPassword });
      setPwModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Thành công', res?.message || 'Đã cập nhật mật khẩu thành công!');
    } catch (e) {
      Alert.alert('Lỗi', e.message || 'Đổi mật khẩu thất bại');
    } finally {
      setPwBusy(false);
    }
  };

  const role = meDetail?.role || user?.role;
  const dp = meDetail?.driverProfile || {};
  const assigned = meDetail?.assignedContainer || null;

  return (
    <ScrollView style={styles.container}>
      {/* Avatar & Profile */}
      <View style={styles.card}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(meDetail?.name || user?.name || 'U').charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.name}>{meDetail?.name || user?.name || 'Người dùng'}</Text>
        <Text style={styles.email}>{meDetail?.email || user?.email || ''}</Text>
        <View style={styles.roleBadge}>
          <Ionicons name="shield-checkmark-outline" size={12} color="#e0f2fe" />
          <Text style={styles.roleText}> {ROLE_LABEL[role] || role || '—'}</Text>
        </View>
      </View>

      {/* Thông tin xe phụ trách & GPLX của Tài xế */}
      {role === 'Driver' && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            <Ionicons name="car-sport-outline" size={12} color="#94a3b8" /> HỒ SƠ TÀI XẾ & PHƯƠNG TIỆN
          </Text>
          <View style={styles.row}>
            <Text style={styles.label}>Container phụ trách</Text>
            <Text style={styles.val}>
              {assigned ? `${assigned.code} (${assigned.deviceId})` : 'Chưa phân công'}
            </Text>
          </View>
          {!!assigned?.licensePlate && (
            <View style={styles.row}>
              <Text style={styles.label}>Biển số xe</Text>
              <Text style={styles.val}>{assigned.licensePlate}</Text>
            </View>
          )}
          <View style={styles.row}>
            <Text style={styles.label}>Số điện thoại</Text>
            <Text style={styles.val}>{dp.phone || '—'}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Giấy phép lái xe</Text>
            <Text style={styles.val}>
              {dp.licenseNumber ? `${dp.licenseNumber}${dp.licenseClass ? ` (${dp.licenseClass})` : ''}` : '—'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Hạn GPLX</Text>
            <Text style={styles.val}>{fmtDate(dp.licenseExpiry)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Chứng chỉ hàng nguy hiểm</Text>
            <Text style={styles.val}>{fmtDate(dp.hazmatCertExpiry)}</Text>
          </View>
        </View>
      )}

      {/* Connection Status */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          <Ionicons name="settings-outline" size={12} color="#94a3b8" /> TRẠNG THÁI KẾT NỐI
        </Text>
        {__DEV__ && (
          <View style={styles.row}>
            <Text style={styles.label}><Ionicons name="server-outline" size={13} color="#94a3b8" /> Máy chủ</Text>
            <Text style={styles.val}>{CONFIG.BASE_URL}</Text>
          </View>
        )}
        <View style={styles.row}>
          <Text style={styles.label}><Ionicons name="wifi-outline" size={13} color="#94a3b8" /> WebSocket</Text>
          <View style={[styles.connBadge, isConnected ? styles.connOnline : styles.connOffline]}>
            <Ionicons name={isConnected ? 'checkmark-circle' : 'close-circle'} size={12} color="#f8fafc" />
            <Text style={styles.connText}> {isConnected ? 'Đã kết nối' : 'Mất kết nối'}</Text>
          </View>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}><Ionicons name="information-circle-outline" size={13} color="#94a3b8" /> Phiên bản</Text>
          <Text style={styles.val}>v{APP_VERSION}</Text>
        </View>
      </View>

      {/* Đổi mật khẩu */}
      <TouchableOpacity
        style={[styles.logoutBtn, { backgroundColor: '#0284c7', marginBottom: 10 }]}
        onPress={() => setPwModal(true)}
        activeOpacity={0.7}
      >
        <Ionicons name="key-outline" size={18} color="#fff" />
        <Text style={styles.logoutText}> ĐỔI MẬT KHẨU</Text>
      </TouchableOpacity>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.7}>
        <Ionicons name="log-out-outline" size={18} color="#fff" />
        <Text style={styles.logoutText}> ĐĂNG XUẤT</Text>
      </TouchableOpacity>
      <View style={{ height: 30 }} />

      {/* Modal Đổi mật khẩu */}
      <Modal visible={pwModal} transparent animationType="fade" onRequestClose={() => setPwModal(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: COLORS.bgCard, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: COLORS.border }}>
            <Text style={{ color: '#fff', fontSize: 16, fontWeight: 'bold', marginBottom: 14 }}>
              Đổi mật khẩu tài khoản
            </Text>

            <TextInput
              placeholder="Mật khẩu hiện tại"
              placeholderTextColor="#64748b"
              secureTextEntry
              value={currentPassword}
              onChangeText={setCurrentPassword}
              style={{ backgroundColor: COLORS.bgPrimary, color: '#fff', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border }}
            />
            <TextInput
              placeholder="Mật khẩu mới (8–72 ký tự)"
              placeholderTextColor="#64748b"
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
              style={{ backgroundColor: COLORS.bgPrimary, color: '#fff', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10, borderWidth: 1, borderColor: COLORS.border }}
            />
            <TextInput
              placeholder="Nhập lại mật khẩu mới"
              placeholderTextColor="#64748b"
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              style={{ backgroundColor: COLORS.bgPrimary, color: '#fff', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 16, borderWidth: 1, borderColor: COLORS.border }}
            />

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setPwModal(false)}
                style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border }}
              >
                <Text style={{ color: '#cbd5e1', fontWeight: '600' }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={pwBusy}
                onPress={submitChangePw}
                style={{ backgroundColor: '#0284c7', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 }}
              >
                {pwBusy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={{ color: '#fff', fontWeight: 'bold' }}>Lưu</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}
