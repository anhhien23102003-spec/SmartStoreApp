import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { COLORS } from '../config/theme';
import { AlarmBanner, MiniTrendChart, SectionCard, StatusPill } from '../components/CommonUI';
import { gasStatus } from '../config/storeProfile';

export default function HomeScreen({ user, snapshot, refreshing, onRefresh, onMuteAlarm, onGoControl }) {
  const sensors = snapshot?.sensors || {};
  const controls = snapshot?.controls || {};
  const status = snapshot?.status || {};
  const available = status.deviceOnline && status.firmwareCompatible;
  const environmentReady = available && sensors.environmentValid;
  return (
    <ScrollView contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <SectionCard title="Quầy ăn tự phục vụ" subtitle={'Xin chào, ' + (user?.fullName || user?.username || '')}
        right={<StatusPill label={available ? 'UNO ONLINE' : 'CHỜ UNO'} tone={available ? 'success' : 'warning'} />}>
        <Text style={styles.text}>Cửa: {controls.autoMode ? 'Quét thẻ' : 'Thủ công'} • Khóa cửa: {controls.securityMode ? 'Bật' : 'Tắt'}</Text>
      </SectionCard>
      {!available ? (
        <SectionCard title="Chưa có dữ liệu thiết bị hiện tại"
          subtitle={status.lastError || (status.firmwareCompatible === false ? 'Nạp firmware UNO, nối USB và chọn cổng COM trên máy tính.' : 'Kiểm tra dây USB, cổng COM và máy tính chạy backend.')} />
      ) : (
        <AlarmBanner sensors={sensors} controls={controls} onMute={onMuteAlarm} />
      )}
      {available && !sensors.environmentValid && (
        <SectionCard title="Chưa đọc được DHT11" subtitle="Kiểm tra dây tín hiệu D2 và nguồn cảm biến." />
      )}
      <View style={styles.grid}>
        <SectionCard style={styles.half} title="🌡️ Nhiệt độ bếp">
          <Text style={styles.value}>{environmentReady ? sensors.temperature + ' °C' : '--'}</Text>
          <Text style={styles.text}>Ngưỡng: {controls.tempThreshold ?? 35} °C</Text>
        </SectionCard>
        <SectionCard style={styles.half} title="💧 Độ ẩm">
          <Text style={styles.value}>{environmentReady ? sensors.humidity + ' %' : '--'}</Text>
          <Text style={styles.text}>Khoảng: {controls.humidityMin ?? 40}–{controls.humidityMax ?? 75}%</Text>
        </SectionCard>
      </View>
      <SectionCard title="Khí gas / khói">
        <Text style={styles.text}>{gasStatus(sensors, controls, available)}</Text>
        <Text style={styles.text}>Ngưỡng chỉnh trên module. Cần kiểm tra cảm biến và dây trước khi bật.</Text>
      </SectionCard>
      <SectionCard title="Thẻ mở cửa">
        <Text style={styles.text}>{!available ? 'Chờ UNO kết nối.' : !sensors.rfidReady ? 'Chưa kết nối được RC522.' : sensors.learningCard ? 'Đang chờ quét thẻ để lưu (10 giây).' : sensors.cardEnrolled ? 'Đã đăng ký thẻ mở cửa.' : 'Giữ nút tại mô hình 3 giây rồi quét thẻ để đăng ký.'}</Text>
        {!!sensors.lastCardUid && <Text style={styles.text}>Thẻ vừa quét: {sensors.lastCardUid}</Text>}
      </SectionCard>
      <SectionCard title="Trạng thái thiết bị">
        <Text style={styles.text}>🚪 Cửa: {available ? (sensors.doorOpen ? 'Đang mở' : 'Đang đóng') : 'Chưa xác nhận'}</Text>
        <Text style={styles.text}>💡 Đèn: {available ? (sensors.lightState ? 'Đang bật' : 'Đang tắt') : 'Chưa xác nhận'}</Text>
        <Text style={styles.text}>🌡️ Giám sát môi trường: {controls.alertsEnabled === false ? 'Tắt' : 'Bật'}</Text>
        <TouchableOpacity style={styles.button} onPress={onGoControl}>
          <Text style={styles.buttonText}>Điều khiển cửa, đèn và cảnh báo</Text>
        </TouchableOpacity>
      </SectionCard>
      <SectionCard title="Xu hướng nhiệt độ">
        <MiniTrendChart samples={snapshot?.telemetry || []} valueKey="temperature" maxVal={60} unit="°C" />
      </SectionCard>
      <SectionCard title="Xu hướng độ ẩm">
        <MiniTrendChart samples={snapshot?.telemetry || []} valueKey="humidity" maxVal={100} unit="%" color={COLORS.accent} />
      </SectionCard>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 28, backgroundColor: COLORS.background },
  grid: { flexDirection: 'row', gap: 10 }, half: { flex: 1 },
  value: { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 8 },
  text: { fontSize: 13, color: COLORS.textSecondary, marginBottom: 8 },
  button: { backgroundColor: COLORS.primary, padding: 12, borderRadius: 10, marginTop: 8 },
  buttonText: { color: COLORS.white, textAlign: 'center', fontWeight: '700' },
});
