import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { COLORS, SHADOWS } from '../config/theme';
import {
  AlarmBanner,
  MiniTrendChart,
  SectionCard,
  StatusPill,
  formatUptime,
} from '../components/CommonUI';

export default function HomeScreen({
  user,
  snapshot,
  refreshing,
  onRefresh,
  onMuteAlarm,
  onResetCounter,
  onGoControl,
}) {
  const sensors = snapshot?.sensors || {};
  const controls = snapshot?.controls || {};
  const status = snapshot?.status || {};
  const telemetry = snapshot?.telemetry || [];

  const tempVal = Number(sensors.temperature || 0);
  const tempThresh = Number(controls.tempThreshold || 30);
  const tempOver = tempVal > tempThresh;

  const gasVal = Number(sensors.gasLevel || 0);
  const gasThresh = Number(controls.gasThreshold || 2500);
  const gasPct = Math.min(100, Math.round((gasVal / 4095) * 100));
  const gasOver = gasVal > gasThresh;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
      }
    >
      {/* ── Top Greeting Banner ── */}
      <View style={styles.heroCard}>
        <View style={styles.heroTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroGreeting}>Xin chào, {user?.fullName || user?.username} 👋</Text>
            <Text style={styles.heroSub}>
              Smart Store PRO &bull; Uptime {formatUptime(sensors.uptimeSec)}
            </Text>
          </View>
          <StatusPill
            label={status.esp32Online ? '● ESP32 ONLINE' : '○ ESP32 OFFLINE'}
            tone={status.esp32Online ? 'success' : 'danger'}
          />
        </View>

        <View style={styles.heroStatsBar}>
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>Chế độ</Text>
            <Text style={styles.heroStatVal}>{sensors.autoMode ? 'Tự động' : 'Thủ công'}</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>An ninh</Text>
            <Text style={styles.heroStatVal}>
              {sensors.securityMode ? 'Đang bật 🛡️' : 'Tắt'}
            </Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>Nguồn dữ liệu</Text>
            <Text style={styles.heroStatVal}>
              {snapshot?.source === 'backend' ? 'Backend API' : 'Firebase'}
            </Text>
          </View>
        </View>
      </View>

      {/* ── Alarm Banner ── */}
      <AlarmBanner sensors={sensors} controls={controls} onMute={onMuteAlarm} />

      {/* ── 2x2 Sensor KPI Grid ── */}
      <View style={styles.grid}>
        <View style={styles.kpiCard}>
          <View style={styles.kpiHead}>
            <Text style={styles.kpiLabel}>Nhiệt độ</Text>
            <Text style={styles.kpiEmoji}>🌡️</Text>
          </View>
          <Text style={[styles.kpiVal, tempOver && { color: COLORS.warning }]}>
            {tempVal.toFixed(1)}°C
          </Text>
          <StatusPill
            label={tempOver ? `Vượt ${tempThresh}°C` : `Ngưỡng ${tempThresh}°C`}
            tone={tempOver ? 'warning' : 'success'}
          />
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiHead}>
            <Text style={styles.kpiLabel}>Độ ẩm</Text>
            <Text style={styles.kpiEmoji}>💧</Text>
          </View>
          <Text style={[styles.kpiVal, { color: COLORS.accent }]}>
            {Number(sensors.humidity || 0).toFixed(0)}%
          </Text>
          <StatusPill label="Cảm biến DHT22" tone="primary" />
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiHead}>
            <Text style={styles.kpiLabel}>Khí Gas</Text>
            <Text style={styles.kpiEmoji}>🔥</Text>
          </View>
          <Text style={[styles.kpiVal, gasOver && { color: COLORS.danger }]}>{gasVal}</Text>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${gasPct}%`,
                  backgroundColor: gasOver ? COLORS.danger : COLORS.success,
                },
              ]}
            />
          </View>
          <Text style={styles.kpiHint}>Ngưỡng cháy: {gasThresh}</Text>
        </View>

        <View style={styles.kpiCard}>
          <View style={styles.kpiHead}>
            <Text style={styles.kpiLabel}>Ánh sáng</Text>
            <Text style={styles.kpiEmoji}>☀️</Text>
          </View>
          <Text style={styles.kpiVal}>{sensors.lightPercent ?? 0}%</Text>
          <StatusPill
            label={Number(sensors.lightLevel || 0) > 2000 ? 'Trời tối' : 'Ban ngày'}
            tone={Number(sensors.lightLevel || 0) > 2000 ? 'warning' : 'success'}
          />
        </View>
      </View>

      {/* ── Customer Counter Card ── */}
      <SectionCard
        title="🚶 Lưu lượng khách ra vào"
        subtitle="Cảm biến PIR cửa ra vào (GPIO 13)"
        right={
          <TouchableOpacity style={styles.resetBtn} onPress={onResetCounter} activeOpacity={0.8}>
            <Text style={styles.resetBtnText}>Reset 0</Text>
          </TouchableOpacity>
        }
      >
        <View style={styles.customerRow}>
          <Text style={styles.customerNum}>{sensors.customerCount ?? 0}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.customerDesc}>Lượt khách ghi nhận từ đầu ca</Text>
            <Text style={styles.customerSub}>
              Chuông chào khách: {controls.welcomeChime ? 'Đang bật 🔔' : 'Đang tắt'}
            </Text>
          </View>
        </View>
      </SectionCard>

      {/* ── Actuator Status Summary ── */}
      <SectionCard
        title="⚙️ Trạng thái Thiết bị Thực tế"
        subtitle="Phản hồi trực tiếp từ phần cứng ESP32"
        right={
          <TouchableOpacity onPress={onGoControl}>
            <Text style={styles.linkAction}>Điều khiển →</Text>
          </TouchableOpacity>
        }
      >
        <View style={styles.deviceRow}>
          <View style={[styles.deviceBox, sensors.lightState && styles.deviceBoxOn]}>
            <Text style={styles.deviceIcon}>💡</Text>
            <Text style={styles.deviceName}>Đèn LED</Text>
            <Text style={[styles.deviceState, sensors.lightState && { color: COLORS.primary }]}>
              {sensors.lightState ? 'ĐANG BẬT' : 'TẮT'}
            </Text>
          </View>

          <View style={[styles.deviceBox, sensors.fanState && styles.deviceBoxOn]}>
            <Text style={styles.deviceIcon}>🌀</Text>
            <Text style={styles.deviceName}>Quạt gió</Text>
            <Text style={[styles.deviceState, sensors.fanState && { color: COLORS.primary }]}>
              {sensors.fanState ? 'ĐANG QUAY' : 'TẮT'}
            </Text>
          </View>

          <View style={[styles.deviceBox, sensors.doorOpen && styles.deviceBoxOn]}>
            <Text style={styles.deviceIcon}>🚪</Text>
            <Text style={styles.deviceName}>Cửa Servo</Text>
            <Text style={[styles.deviceState, sensors.doorOpen && { color: COLORS.primary }]}>
              {sensors.doorOpen ? 'MỞ 90°' : 'ĐÓNG 0°'}
            </Text>
          </View>
        </View>
      </SectionCard>

      {/* ── Live Trend Charts ── */}
      <SectionCard title="📈 Xu hướng Nhiệt độ (°C)" subtitle="Dữ liệu đồng bộ từ Backend">
        <MiniTrendChart
          samples={telemetry}
          valueKey="temperature"
          maxVal={60}
          color={COLORS.danger}
          unit="°C"
        />
      </SectionCard>

      <SectionCard title="🔥 Biến động Khí Gas (ADC)" subtitle="Theo dõi an toàn cháy nổ">
        <MiniTrendChart
          samples={telemetry}
          valueKey="gasLevel"
          maxVal={4095}
          color={COLORS.warning}
          unit=" ADC"
        />
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 28 },
  heroCard: {
    backgroundColor: COLORS.navy,
    borderRadius: 22,
    padding: 18,
    marginBottom: 14,
    ...SHADOWS.card,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroGreeting: { fontSize: 18, fontWeight: '800', color: COLORS.white },
  heroSub: { fontSize: 12.5, color: '#94A3B8', marginTop: 3 },
  heroStatsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  heroStatItem: { flex: 1, alignItems: 'center' },
  heroStatLabel: { fontSize: 11, color: '#94A3B8' },
  heroStatVal: { fontSize: 13, fontWeight: '700', color: COLORS.white, marginTop: 3 },
  heroDivider: { width: 1, height: 26, backgroundColor: 'rgba(255,255,255,0.12)' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginBottom: 14,
  },
  kpiCard: {
    width: '48%',
    backgroundColor: COLORS.white,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  kpiHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kpiLabel: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  kpiEmoji: { fontSize: 18 },
  kpiVal: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginVertical: 8,
  },
  progressTrack: {
    height: 6,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 99,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: { height: '100%', borderRadius: 99 },
  kpiHint: { fontSize: 11.5, color: COLORS.textMuted },
  resetBtn: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  resetBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 12.5 },
  customerRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  customerNum: { fontSize: 38, fontWeight: '900', color: COLORS.primary },
  customerDesc: { fontSize: 14, fontWeight: '600', color: COLORS.textPrimary },
  customerSub: { fontSize: 12.5, color: COLORS.textMuted, marginTop: 2 },
  linkAction: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  deviceRow: { flexDirection: 'row', gap: 10 },
  deviceBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  deviceBoxOn: {
    backgroundColor: COLORS.primarySoft,
    borderColor: '#93C5FD',
  },
  deviceIcon: { fontSize: 22, marginBottom: 4 },
  deviceName: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  deviceState: { fontSize: 11.5, fontWeight: '800', color: COLORS.textMuted, marginTop: 3 },
});
