import React, { useState } from 'react';
import { Text, TextInput, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS } from '../config/theme';
import { SectionCard } from '../components/CommonUI';
import { getSession, setServerUrl, pingServer } from '../services/api';

export default function ManagementScreen({ user, onLogout }) {
  const [server, setServer] = useState(getSession().serverUrl);
  const [result, setResult] = useState('');
  const testServer = async () => {
    setServerUrl(server);
    setResult('Đang kiểm tra...');
    try { const response = await pingServer(); setResult('Kết nối thành công (' + response.latencyMs + ' ms)'); }
    catch (error) { setResult('Chưa kết nối: ' + error.message); }
  };
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SectionCard title="Phiên đăng nhập">
        <Text>{user?.fullName || user?.username}</Text>
        <Text style={styles.hint}>UNO nối USB với máy tính; app kết nối cùng Wi-Fi với máy tính.</Text>
      </SectionCard>
      <SectionCard title="Kết nối máy chủ">
        <TextInput accessibilityLabel="Địa chỉ máy chủ" style={styles.input} value={server}
          onChangeText={setServer} autoCapitalize="none" keyboardType="url" />
        <TouchableOpacity style={styles.button} onPress={testServer}><Text style={styles.buttonText}>Lưu và kiểm tra</Text></TouchableOpacity>
        <Text style={styles.hint}>{result}</Text>
      </SectionCard>
      <TouchableOpacity style={styles.button} onPress={onLogout}><Text style={styles.buttonText}>Đăng xuất</Text></TouchableOpacity>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: { padding: 16 }, hint: { color: COLORS.textSecondary, marginVertical: 10 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 12 },
  button: { backgroundColor: COLORS.primary, padding: 13, borderRadius: 10, marginTop: 10 },
  buttonText: { color: COLORS.white, textAlign: 'center', fontWeight: '700' },
});
