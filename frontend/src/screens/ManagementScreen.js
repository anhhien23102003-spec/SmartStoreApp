import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  Modal,
  ActivityIndicator,
} from 'react-native';
import { COLORS, SHADOWS } from '../config/theme';
import { SectionCard, StatusPill } from '../components/CommonUI';
import {
  getSession,
  setServerUrl,
  pingServer,
  fetchUsers,
  createUser,
  updateUserRole,
  deleteUser,
} from '../services/api';

export default function ManagementScreen({ user, loginMode, onLogout }) {
  const [serverInput, setServerInput] = useState(getSession().serverUrl);
  const [pingStatus, setPingStatus] = useState('');
  const [users, setUsers] = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Add user modal
  const [addModal, setAddModal] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('staff');

  const isAdmin = user?.role === 'admin' && loginMode === 'backend';

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingUsers(true);
    try {
      const list = await fetchUsers();
      setUsers(list);
    } catch {
      // ignore if offline
    } finally {
      setLoadingUsers(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleTestServer = async () => {
    setServerUrl(serverInput);
    setPingStatus('Đang kiểm tra...');
    try {
      const res = await pingServer(serverInput);
      setPingStatus(`✅ Online (${res.latencyMs}ms) • Firebase: ${res.firebaseConnected ? 'OK' : 'ERR'}`);
    } catch (err) {
      setPingStatus(`❌ Không kết nối được (${err.message})`);
    }
  };

  const handleCreateUser = async () => {
    if (!newUsername.trim() || !newPassword.trim()) {
      Alert.alert('Thiếu thông tin', 'Nhập tên đăng nhập và mật khẩu.');
      return;
    }
    try {
      await createUser({
        username: newUsername.trim(),
        fullName: newFullName.trim() || newUsername.trim(),
        phone: newPhone.trim(),
        password: newPassword,
        role: newRole,
      });
      setAddModal(false);
      setNewUsername('');
      setNewFullName('');
      setNewPhone('');
      setNewPassword('');
      Alert.alert('Thành công', 'Đã thêm tài khoản mới.');
      loadUsers();
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    }
  };

  const handleCycleRole = async (item) => {
    const order = ['staff', 'driver', 'admin'];
    const nextRole = order[(order.indexOf(item.role) + 1) % order.length];
    try {
      await updateUserRole(item.id, nextRole);
      loadUsers();
    } catch (err) {
      Alert.alert('Lỗi phân quyền', err.message);
    }
  };

  const handleDeleteUser = (item) => {
    Alert.alert('Xác nhận xóa', `Bạn muốn xóa tài khoản "${item.username}"?`, [
      { text: 'Hủy', style: 'cancel' },
      {
        text: 'Xóa',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteUser(item.id);
            loadUsers();
          } catch (err) {
            Alert.alert('Không thể xóa', err.message);
          }
        },
      },
    ]);
  };

  const confirmLogout = () => {
    Alert.alert('Đăng xuất', 'Bạn muốn đăng xuất khỏi Smart Store PRO?', [
      { text: 'Ở lại', style: 'cancel' },
      { text: 'Đăng xuất', style: 'destructive', onPress: onLogout },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Profile Card ── */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{(user?.username || 'A')[0].toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.profileName}>{user?.fullName || user?.username}</Text>
          <Text style={styles.profileMeta}>
            @{user?.username} {user?.phone ? `• ${user.phone}` : ''}
          </Text>
          <View style={styles.badgeRow}>
            <StatusPill label={(user?.role || 'staff').toUpperCase()} tone="primary" />
            <StatusPill
              label={loginMode === 'backend' ? 'Backend JWT' : 'Firebase Direct'}
              tone={loginMode === 'backend' ? 'success' : 'warning'}
            />
          </View>
        </View>
      </View>

      {/* ── Admin User Management ── */}
      {user?.role === 'admin' && (
        <SectionCard
          title="👥 Quản lý Nhân sự & Tài khoản"
          subtitle={
            loginMode === 'backend'
              ? 'Danh sách tài khoản từ SmartStoreServer'
              : 'Cần kết nối Backend LAN để quản lý tài khoản'
          }
          right={
            isAdmin ? (
              <TouchableOpacity style={styles.addBtn} onPress={() => setAddModal(true)}>
                <Text style={styles.addBtnText}>+ Thêm</Text>
              </TouchableOpacity>
            ) : null
          }
        >
          {loadingUsers ? (
            <ActivityIndicator color={COLORS.primary} />
          ) : users.length === 0 ? (
            <Text style={styles.emptyText}>Chưa tải được danh sách tài khoản.</Text>
          ) : (
            users.map((u) => (
              <View key={u.id} style={styles.userRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userTitle}>
                    {u.fullName} <Text style={styles.userHandle}>(@{u.username})</Text>
                  </Text>
                  <Text style={styles.userSub}>
                    {u.phone || 'Chưa có SĐT'} • Quyền: {u.role}
                  </Text>
                </View>
                {u.username !== 'admin' ? (
                  <View style={styles.userActions}>
                    <TouchableOpacity onPress={() => handleCycleRole(u)} style={styles.roleSwitchBtn}>
                      <Text style={styles.roleSwitchText}>{u.role}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDeleteUser(u)}>
                      <Text style={styles.deleteText}>Xóa</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <StatusPill label="Gốc" tone="success" />
                )}
              </View>
            ))
          )}
        </SectionCard>
      )}

      {/* ── Server Configuration ── */}
      <SectionCard
        title="🌐 Kết nối SmartStoreServer"
        subtitle="Đồng bộ REST API & Firebase Realtime Database"
      >
        <TextInput
          style={styles.input}
          value={serverInput}
          onChangeText={setServerInput}
          autoCapitalize="none"
          placeholder="http://192.168.1.5:5000"
        />
        {pingStatus ? <Text style={styles.pingText}>{pingStatus}</Text> : null}
        <TouchableOpacity style={styles.testBtn} onPress={handleTestServer} activeOpacity={0.85}>
          <Text style={styles.testBtnText}>Lưu &amp; Kiểm tra kết nối Server</Text>
        </TouchableOpacity>
      </SectionCard>

      {/* ── Logout ── */}
      <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout} activeOpacity={0.85}>
        <Text style={styles.logoutText}>🚪 Đăng xuất tài khoản</Text>
      </TouchableOpacity>

      <Text style={styles.versionText}>Smart Store PRO v2.0 • React Native (Expo Go)</Text>

      {/* ── Modal Thêm User ── */}
      <Modal visible={addModal} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Thêm tài khoản mới</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Tên đăng nhập (ID)"
              autoCapitalize="none"
              value={newUsername}
              onChangeText={setNewUsername}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Họ và tên"
              value={newFullName}
              onChangeText={setNewFullName}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Số điện thoại"
              keyboardType="phone-pad"
              value={newPhone}
              onChangeText={setNewPhone}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Mật khẩu"
              secureTextEntry
              value={newPassword}
              onChangeText={setNewPassword}
            />
            <View style={styles.roleRow}>
              {['staff', 'driver', 'admin'].map((r) => (
                <TouchableOpacity
                  key={r}
                  style={[styles.roleChip, newRole === r && styles.roleChipActive]}
                  onPress={() => setNewRole(r)}
                >
                  <Text style={[styles.roleChipText, newRole === r && { color: COLORS.white }]}>
                    {r.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setAddModal(false)} style={styles.modalCancel}>
                <Text style={{ color: COLORS.textSecondary, fontWeight: '600' }}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreateUser} style={styles.modalSave}>
                <Text style={{ color: COLORS.white, fontWeight: '700' }}>Tạo tài khoản</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 32 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: COLORS.white, fontSize: 24, fontWeight: '800' },
  profileName: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  profileMeta: { fontSize: 12.5, color: COLORS.textMuted, marginTop: 2 },
  badgeRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  addBtn: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  addBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 12.5 },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  userTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  userHandle: { fontWeight: '500', color: COLORS.textMuted },
  userSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  userActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  roleSwitchBtn: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  roleSwitchText: { color: COLORS.primary, fontWeight: '700', fontSize: 11.5, textTransform: 'uppercase' },
  deleteText: { color: COLORS.danger, fontWeight: '700', fontSize: 13 },
  emptyText: { fontSize: 13, color: COLORS.textMuted },
  input: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    fontSize: 14,
    backgroundColor: COLORS.surfaceAlt,
  },
  pingText: { marginTop: 8, fontSize: 12.5, color: COLORS.textPrimary },
  testBtn: {
    marginTop: 12,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  testBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 13.5 },
  logoutBtn: {
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 16,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  logoutText: { color: '#B91C1C', fontWeight: '800', fontSize: 14.5 },
  versionText: {
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 20, padding: 20, gap: 10 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  modalInput: {
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: COLORS.surfaceAlt,
  },
  roleRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  roleChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  roleChipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  roleChipText: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 10 },
  modalCancel: { paddingHorizontal: 14, paddingVertical: 10 },
  modalSave: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
});
