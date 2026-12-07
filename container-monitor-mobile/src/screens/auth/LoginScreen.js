// src/screens/auth/LoginScreen.js
import React, { useRef, useState } from 'react';
import {
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  Modal,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/authApi';
import { CONFIG } from '../../config';
import { loginStyles as styles } from '../../styles/loginStyles';

export default function LoginScreen() {
  const { login, loginAsGuest } = useAuth();
  const passRef = useRef(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState(null); // 'email' | 'password' | null
  const [error, setError] = useState('');

  // Quên mật khẩu OTP
  const [fpOpen, setFpOpen] = useState(false);
  const [fpStep, setFpStep] = useState(1);
  const [fpEmail, setFpEmail] = useState('');
  const [fpOtp, setFpOtp] = useState('');
  const [fpPassword, setFpPassword] = useState('');
  const [fpBusy, setFpBusy] = useState(false);

  const openForgot = () => {
    setFpEmail(email || '');
    setFpOtp('');
    setFpPassword('');
    setFpStep(1);
    setFpOpen(true);
  };

  const requestResetOtp = async () => {
    const clean = fpEmail.trim().toLowerCase();
    if (!clean) return Alert.alert('Thiếu email', 'Vui lòng nhập email tài khoản.');
    setFpBusy(true);
    try {
      const res = await authApi.forgotPassword(clean);
      if (res?.otp) setFpOtp(res.otp);
      setFpStep(2);
      Alert.alert('Đã gửi OTP', res?.otp ? `${res.message}\n(OTP dev: ${res.otp})` : res?.message || 'Kiểm tra hộp thư của bạn.');
    } catch (e) {
      Alert.alert('Lỗi', e.message || 'Không gửi được OTP');
    } finally {
      setFpBusy(false);
    }
  };

  const confirmResetPw = async () => {
    if (!fpOtp.trim() || fpPassword.length < 8) {
      return Alert.alert('Chưa hợp lệ', 'Nhập đủ OTP và mật khẩu mới tối thiểu 8 ký tự.');
    }
    setFpBusy(true);
    try {
      const clean = fpEmail.trim().toLowerCase();
      const res = await authApi.resetPassword({ email: clean, otp: fpOtp.trim(), newPassword: fpPassword });
      setEmail(clean);
      setPassword('');
      setFpOpen(false);
      Alert.alert('Thành công', res?.message || 'Đã đặt lại mật khẩu! Vui lòng đăng nhập lại.');
    } catch (e) {
      Alert.alert('Lỗi', e.message || 'Đặt lại mật khẩu thất bại');
    } finally {
      setFpBusy(false);
    }
  };

  const handleLogin = async () => {
    if (loading) return;
    if (!email.trim() || !password) {
      setError('Vui lòng nhập đầy đủ Email và Mật khẩu');
      return;
    }
    try {
      setError('');
      setLoading(true);
      await login(email.trim().toLowerCase(), password);
      // Thành công: Navigator tự chuyển màn hình, không cần setLoading(false)
    } catch (e) {
      setError(e.message || 'Kiểm tra lại tài khoản hoặc kết nối máy chủ');
      setLoading(false);
    }
  };

  const handleGuest = async () => {
    if (loading) return;
    try {
      setError('');
      setLoading(true);
      await loginAsGuest();
    } catch (e) {
      setError(e.message || 'Không thể vào chế độ Khách lúc này');
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <LinearGradient
        colors={['#0c1220', '#0f172a', '#1a1a3e', '#0f172a']}
        style={styles.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            {/* Logo & Title */}
            <View style={styles.header}>
              <View style={styles.logoContainer}>
                <Ionicons name="cube" size={32} color="#38bdf8" />
              </View>
              <Text style={styles.title}>CONTAINER MONITOR</Text>
              <Text style={styles.subtitle}>Hệ thống giám sát vận tải IoT</Text>
            </View>

            {/* Form */}
            <View style={styles.form}>
              {!!error && (
                <View style={styles.errorBox} accessibilityRole="alert">
                  <Ionicons name="alert-circle" size={16} color="#fca5a5" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Email tài khoản</Text>
                <View style={[styles.inputWrapper, focused === 'email' && styles.inputFocused]}>
                  <Ionicons name="mail-outline" size={18} color="#64748b" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="nhap.email@example.com"
                    placeholderTextColor="#475569"
                    value={email}
                    onChangeText={(t) => { setEmail(t); if (error) setError(''); }}
                    onFocus={() => setFocused('email')}
                    onBlur={() => setFocused(null)}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="next"
                    blurOnSubmit={false}
                    onSubmitEditing={() => passRef.current?.focus()}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.label}>Mật khẩu</Text>
                  <TouchableOpacity onPress={openForgot} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={{ color: '#38bdf8', fontSize: 12, fontWeight: '600', marginBottom: 6 }}>Quên mật khẩu?</Text>
                  </TouchableOpacity>
                </View>
                <View style={[styles.inputWrapper, focused === 'password' && styles.inputFocused]}>
                  <Ionicons name="lock-closed-outline" size={18} color="#64748b" style={styles.inputIcon} />
                  <TextInput
                    ref={passRef}
                    style={styles.input}
                    placeholder="••••••••"
                    placeholderTextColor="#475569"
                    value={password}
                    onChangeText={(t) => { setPassword(t); if (error) setError(''); }}
                    onFocus={() => setFocused('password')}
                    onBlur={() => setFocused(null)}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="password"
                    textContentType="password"
                    returnKeyType="go"
                    onSubmitEditing={handleLogin}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword((v) => !v)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  >
                    <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color="#64748b" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Button */}
              <TouchableOpacity
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.8}
                style={[styles.button, loading && styles.buttonDisabled]}
                accessibilityRole="button"
                accessibilityLabel="Đăng nhập"
              >
                <LinearGradient
                  colors={['#0284c7', '#0369a1']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.buttonGradient}
                >
                  {loading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.buttonText}>ĐĂNG NHẬP</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleGuest}
                disabled={loading}
                activeOpacity={0.8}
                style={{
                  marginTop: 12,
                  paddingVertical: 12,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: 'rgba(56, 189, 248, 0.35)',
                  backgroundColor: 'rgba(56, 189, 248, 0.08)',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Ionicons name="eye-outline" size={16} color="#38bdf8" />
                <Text style={{ color: '#7dd3fc', fontSize: 13, fontWeight: '600' }}>
                  Vào xem nhanh với tư cách Khách
                </Text>
              </TouchableOpacity>
            </View>

            {/* Footer */}
            <View style={styles.footer}>
              {__DEV__ && (
                <Text style={styles.serverInfo}>
                  <Ionicons name="server-outline" size={10} color="#64748b" /> {CONFIG.BASE_URL}
                </Text>
              )}
              <Text style={styles.versionText}>v1.0.0 • Expo React Native</Text>
            </View>
          </View>
        </ScrollView>

        <Modal visible={fpOpen} transparent animationType="fade" onRequestClose={() => setFpOpen(false)}>
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 }}>
            <View style={{ backgroundColor: '#1e293b', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#334155' }}>
              <Text style={{ color: '#f8fafc', fontSize: 17, fontWeight: 'bold', marginBottom: 6 }}>
                Quên mật khẩu
              </Text>
              <Text style={{ color: '#94a3b8', fontSize: 12, marginBottom: 14 }}>
                {fpStep === 1
                  ? 'Nhập email tài khoản để nhận mã OTP khôi phục.'
                  : 'Nhập mã OTP vừa nhận và mật khẩu mới (tối thiểu 8 ký tự).'}
              </Text>

              {fpStep === 1 ? (
                <TextInput
                  placeholder="nhap.email@example.com"
                  placeholderTextColor="#64748b"
                  value={fpEmail}
                  onChangeText={setFpEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 16, borderWidth: 1, borderColor: '#334155' }}
                />
              ) : (
                <>
                  <TextInput
                    placeholder="Mã OTP"
                    placeholderTextColor="#64748b"
                    value={fpOtp}
                    onChangeText={(t) => setFpOtp(t.toUpperCase())}
                    autoCapitalize="characters"
                    style={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10, borderWidth: 1, borderColor: '#334155' }}
                  />
                  <TextInput
                    placeholder="Mật khẩu mới (8–72 ký tự)"
                    placeholderTextColor="#64748b"
                    secureTextEntry
                    value={fpPassword}
                    onChangeText={setFpPassword}
                    style={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 16, borderWidth: 1, borderColor: '#334155' }}
                  />
                </>
              )}

              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <TouchableOpacity
                  onPress={() => (fpStep === 2 ? setFpStep(1) : setFpOpen(false))}
                  style={{ paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: '#334155' }}
                >
                  <Text style={{ color: '#cbd5e1', fontWeight: '600' }}>{fpStep === 2 ? 'Quay lại' : 'Đóng'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={fpBusy}
                  onPress={fpStep === 1 ? requestResetOtp : confirmResetPw}
                  style={{ backgroundColor: '#0284c7', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10 }}
                >
                  {fpBusy ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                      {fpStep === 1 ? 'Gửi OTP' : 'Đổi mật khẩu'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}