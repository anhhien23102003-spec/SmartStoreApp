import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  SafeAreaView,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  StatusBar,
  Animated,
  Modal,
} from 'react-native';
import { COLORS, SHADOWS } from '../config/theme';
import { login, register, getSession, setServerUrl, pingServer } from '../services/api';

const CheckBox = ({ checked, onPress, label }) => (
  <TouchableOpacity style={styles.checkboxRow} onPress={onPress} activeOpacity={0.8}>
    <View style={[styles.checkboxBox, checked && styles.checkboxChecked]}>
      {checked ? <Text style={styles.checkboxTick}>✓</Text> : null}
    </View>
    <Text style={styles.checkboxLabel}>{label}</Text>
  </TouchableOpacity>
);

export default function LoginScreen({ onLoginSuccess, savedUsername = '' }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [username, setUsername] = useState(savedUsername || 'admin');
  const [password, setPassword] = useState('admin123');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [secureText, setSecureText] = useState(true);
  const [saveId, setSaveId] = useState(true);
  const [autoLogin, setAutoLogin] = useState(false);
  const [loading, setLoading] = useState(false);

  // Server Config Modal
  const [serverModal, setServerModal] = useState(false);
  const [serverInput, setServerInput] = useState(getSession().serverUrl);
  const [pingResult, setPingResult] = useState('');

  const slideAnim = useRef(new Animated.Value(30)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: 0, duration: 450, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 450, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  const handleLogin = async () => {
    if (!username.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập Tài khoản (ID / SĐT).');
      return;
    }
    if (!password.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập Mật khẩu.');
      return;
    }

    setLoading(true);
    try {
      const res = await login(username.trim(), password);
      onLoginSuccess?.({
        user: res.user,
        token: res.token,
        mode: res.mode,
        saveId,
        autoLogin,
      });
    } catch (err) {
      Alert.alert('Đăng nhập thất bại', err.message || 'Vui lòng kiểm tra tài khoản hoặc Server URL.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    if (!username.trim() || !fullName.trim() || !password.trim()) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập Tên đăng nhập, Họ tên và Mật khẩu.');
      return;
    }
    setLoading(true);
    try {
      await register({
        username: username.trim(),
        fullName: fullName.trim(),
        phone: phone.trim(),
        password,
        role: 'staff',
      });
      Alert.alert('Đăng ký thành công', 'Tài khoản đã được tạo. Bạn có thể đăng nhập ngay.');
      setMode('login');
    } catch (err) {
      Alert.alert('Không thể đăng ký', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveServer = async () => {
    setServerUrl(serverInput);
    setPingResult('Đang kiểm tra kết nối...');
    try {
      const health = await pingServer(serverInput);
      setPingResult(`✅ Kết nối thành công (${health.latencyMs}ms)`);
    } catch (err) {
      setPingResult(`⚠️ Không nối được LAN (${err.message}). App vẫn có thể chạy Firebase Mode.`);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.primary} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerBg}>
            <View style={styles.decorCircle1} />
            <View style={styles.decorCircle2} />
          </View>

          <Animated.View
            style={[
              styles.headerWrap,
              { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
            ]}
          >
            <View style={styles.logoOuter}>
              <View style={styles.logoInner}>
                <Text style={styles.logoText}>SS</Text>
              </View>
            </View>
            <Text style={styles.title}>Smart Store PRO</Text>
            <Text style={styles.subtitle}>Hệ thống quản lý cửa hàng thông minh</Text>
          </Animated.View>

          <Animated.View
            style={[
              styles.card,
              { opacity: fadeAnim, transform: [{ translateY: slideAnim }] },
            ]}
          >
            <View style={styles.tabSwitch}>
              <TouchableOpacity
                style={[styles.tabBtn, mode === 'login' && styles.tabBtnActive]}
                onPress={() => setMode('login')}
              >
                <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>
                  Đăng nhập
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, mode === 'register' && styles.tabBtnActive]}
                onPress={() => setMode('register')}
              >
                <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>
                  Đăng ký
                </Text>
              </TouchableOpacity>
            </View>

            {mode === 'register' && (
              <>
                <View style={styles.inputWrap}>
                  <Text style={styles.inputIcon}>🪪</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Họ và tên"
                    placeholderTextColor={COLORS.textMuted}
                    value={fullName}
                    onChangeText={setFullName}
                  />
                </View>
                <View style={styles.inputWrap}>
                  <Text style={styles.inputIcon}>📱</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Số điện thoại"
                    placeholderTextColor={COLORS.textMuted}
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                  />
                </View>
              </>
            )}

            <View style={styles.inputWrap}>
              <Text style={styles.inputIcon}>👤</Text>
              <TextInput
                style={styles.input}
                placeholder="Tài khoản (ID / SĐT)"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                value={username}
                onChangeText={setUsername}
              />
            </View>

            <View style={styles.inputWrap}>
              <Text style={styles.inputIcon}>🔒</Text>
              <TextInput
                style={styles.input}
                placeholder="Mật khẩu"
                placeholderTextColor={COLORS.textMuted}
                secureTextEntry={secureText}
                value={password}
                onChangeText={setPassword}
              />
              <TouchableOpacity onPress={() => setSecureText(!secureText)} style={styles.eyeBtn}>
                <Text style={styles.eyeText}>{secureText ? 'Hiện' : 'Ẩn'}</Text>
              </TouchableOpacity>
            </View>

            {mode === 'login' && (
              <View style={styles.checkboxRowGroup}>
                <CheckBox checked={saveId} onPress={() => setSaveId(!saveId)} label="Lưu ID" />
                <CheckBox
                  checked={autoLogin}
                  onPress={() => setAutoLogin(!autoLogin)}
                  label="Tự động đăng nhập"
                />
              </View>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, loading && { opacity: 0.7 }]}
              onPress={mode === 'login' ? handleLogin : handleRegister}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === 'login' ? 'ĐĂNG NHẬP' : 'TẠO TÀI KHOẢN'}
                </Text>
              )}
            </TouchableOpacity>

            {mode === 'login' && (
              <View style={styles.demoHint}>
                <Text style={styles.demoHintText}>
                  Tài khoản mẫu: <Text style={{ fontWeight: '700' }}>admin / admin123</Text> hoặc{' '}
                  <Text style={{ fontWeight: '700' }}>staff01 / 123456</Text>
                </Text>
              </View>
            )}

            <View style={styles.linksRow}>
              <TouchableOpacity
                onPress={() =>
                  Alert.alert('Quên ID?', 'Liên hệ Quản trị viên hoặc kiểm tra SĐT đã đăng ký.')
                }
              >
                <Text style={styles.linkText}>Quên ID?</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  Alert.alert('Quên mật khẩu?', 'Liên hệ Admin để cấp lại mật khẩu mặc định.')
                }
              >
                <Text style={styles.linkText}>Quên mật khẩu?</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setServerModal(true)}>
                <Text style={styles.linkText}>⚙️ Server</Text>
              </TouchableOpacity>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Modal cấu hình Backend URL */}
      <Modal visible={serverModal} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>⚙️ Cấu hình Backend Server</Text>
            <Text style={styles.modalSub}>
              Nhập địa chỉ IP LAN của máy tính chạy SmartStoreServer (mặc định cổng 5000):
            </Text>
            <TextInput
              style={styles.modalInput}
              value={serverInput}
              onChangeText={setServerInput}
              autoCapitalize="none"
              placeholder="http://192.168.1.5:5000"
            />
            {pingResult ? <Text style={styles.pingText}>{pingResult}</Text> : null}
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnGhost} onPress={() => setServerModal(false)}>
                <Text style={{ color: COLORS.textSecondary, fontWeight: '600' }}>Đóng</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnPrimary} onPress={handleSaveServer}>
                <Text style={{ color: COLORS.white, fontWeight: '700' }}>Lưu &amp; Kiểm tra</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.primary },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: COLORS.background,
    paddingBottom: 28,
  },
  headerBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 255,
    backgroundColor: COLORS.primary,
    borderBottomLeftRadius: 34,
    borderBottomRightRadius: 34,
    overflow: 'hidden',
  },
  decorCircle1: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: 'rgba(255,255,255,0.08)',
    top: -55,
    right: -40,
  },
  decorCircle2: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.06)',
    bottom: 20,
    left: -30,
  },
  headerWrap: {
    alignItems: 'center',
    paddingTop: Platform.OS === 'ios' ? 32 : 42,
    paddingBottom: 22,
  },
  logoOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  logoInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { fontSize: 25, fontWeight: '900', color: COLORS.primary },
  title: { fontSize: 26, fontWeight: '800', color: COLORS.white },
  subtitle: { fontSize: 13, color: 'rgba(255,255,255,0.82)', marginTop: 4 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 24,
    marginHorizontal: 20,
    padding: 22,
    ...SHADOWS.card,
  },
  tabSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.white,
    ...SHADOWS.card,
  },
  tabText: { fontSize: 13.5, fontWeight: '600', color: COLORS.textMuted },
  tabTextActive: { color: COLORS.primary, fontWeight: '700' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    marginBottom: 13,
    backgroundColor: COLORS.surfaceAlt,
  },
  inputIcon: { fontSize: 17, marginRight: 8 },
  input: {
    flex: 1,
    height: 48,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  eyeBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  eyeText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  checkboxRowGroup: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
    marginTop: 2,
  },
  checkboxRow: { flexDirection: 'row', alignItems: 'center' },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  checkboxChecked: { backgroundColor: COLORS.primary },
  checkboxTick: { color: COLORS.white, fontSize: 12, fontWeight: '800' },
  checkboxLabel: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '500' },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.elevated,
  },
  primaryBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1,
  },
  demoHint: {
    marginTop: 14,
    backgroundColor: COLORS.primarySoft,
    padding: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  demoHintText: { fontSize: 12, color: COLORS.primaryDark, textAlign: 'center' },
  linksRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  linkText: { color: COLORS.primary, fontSize: 13, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 22,
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  modalSub: { fontSize: 13, color: COLORS.textSecondary, marginTop: 6, marginBottom: 12 },
  modalInput: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    fontSize: 14,
    backgroundColor: COLORS.surfaceAlt,
  },
  pingText: { marginTop: 10, fontSize: 12.5, color: COLORS.textPrimary },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 18,
  },
  modalBtnGhost: { paddingHorizontal: 14, paddingVertical: 10 },
  modalBtnPrimary: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
});
