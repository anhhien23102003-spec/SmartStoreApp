import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { COLORS, SHADOWS } from '../config/theme';
import { activeAlarms, ALERT_LABELS } from '../config/storeProfile';

export function formatUptime(sec = 0) {
  const s = Math.max(0, Number(sec) || 0);
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const r = String(s % 60).padStart(2, '0');
  return `${h}:${m}:${r}`;
}

export function StatusPill({ label, tone = 'neutral' }) {
  const palette = {
    success: { bg: COLORS.successSoft, fg: '#047857' },
    warning: { bg: COLORS.warningSoft, fg: '#B45309' },
    danger: { bg: COLORS.dangerSoft, fg: '#B91C1C' },
    primary: { bg: COLORS.primarySoft, fg: COLORS.primaryDark },
    neutral: { bg: COLORS.surfaceAlt, fg: COLORS.textSecondary },
  }[tone] || { bg: COLORS.surfaceAlt, fg: COLORS.textSecondary };

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function SectionCard({ title, subtitle, right, children, style }) {
  return (
    <View style={[styles.card, style]}>
      {(title || right) && (
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            {title ? <Text style={styles.cardTitle}>{title}</Text> : null}
            {subtitle ? <Text style={styles.cardSub}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function AlarmBanner({ sensors, controls, onMute }) {
  const alarms = activeAlarms(sensors);
  const muted = Boolean(sensors?.alarmMuted);
  const active = alarms.length > 0;
  const details = [
    sensors?.gasAlert && 'Tín hiệu khí gas / khói vượt ngưỡng của module.',
    sensors?.heatAlert && `Nhiệt độ ${sensors.temperature}°C vượt ${controls?.tempThreshold}°C.`,
    sensors?.humidityAlert && `Độ ẩm ${sensors.humidity}% ngoài khoảng ${controls?.humidityMin}–${controls?.humidityMax}%.`,
    sensors?.accessDenied && 'Thẻ chưa đăng ký hoặc cửa đang khóa. Quét thẻ hợp lệ khi mở khóa để kết thúc cảnh báo.',
  ].filter(Boolean).join(' ');
  return (
    <View style={[styles.banner, { backgroundColor: active ? COLORS.warningSoft : COLORS.successSoft, borderColor: active ? COLORS.warning : COLORS.success }]}>
      <Text style={styles.bannerTitle}>{active ? alarms.map((key) => ALERT_LABELS[key]).join(' • ') : 'Không có cảnh báo đang kích hoạt'}</Text>
      <Text style={styles.bannerDesc}>{active ? details : (controls?.alertsEnabled === false ? 'Giám sát nhiệt độ và độ ẩm đang tắt.' : 'Đang giám sát nhiệt độ, độ ẩm và trạng thái thẻ RFID.')}</Text>
      {active && muted && <Text style={styles.bannerDesc}>Đã tắt còi; cảnh báo vẫn còn hiệu lực.</Text>}
      {active && !muted && <TouchableOpacity style={styles.muteBtn} onPress={onMute}>
        <Text style={styles.muteBtnText}>🔇 Tắt còi đang kêu</Text>
      </TouchableOpacity>}
    </View>
  );
}

export function MiniTrendChart({ samples = [], valueKey, maxVal = 100, color = COLORS.primary, unit = '' }) {
  const recent = samples.filter((item) => Number.isFinite(item?.[valueKey])).slice(-14);
  if (recent.length === 0) {
    return (
      <View style={styles.chartEmpty}>
        <Text style={styles.chartEmptyText}>Đang thu thập dữ liệu biểu đồ...</Text>
      </View>
    );
  }

  const latest = Number(recent[recent.length - 1]?.[valueKey] || 0);

  return (
    <View>
      <View style={styles.chartRow}>
        {recent.map((item, idx) => {
          const val = Math.max(0, Number(item?.[valueKey] || 0));
          const pct = Math.max(8, Math.min(100, Math.round((val / maxVal) * 100)));
          const isLast = idx === recent.length - 1;
          return (
            <View key={`${idx}`} style={styles.barSlot}>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      height: `${pct}%`,
                      backgroundColor: isLast ? color : `${color}75`,
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
      <View style={styles.chartFooter}>
        <Text style={styles.chartLabel}>{recent.length} mẫu gần nhất</Text>
        <Text style={[styles.chartLatest, { color }]}>
          Hiện tại: {latest}
          {unit}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    alignSelf: 'flex-start',
  },
  pillText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  cardSub: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  banner: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 14,
    marginBottom: 14,
  },
  bannerTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  bannerIcon: {
    fontSize: 26,
    marginTop: 2,
  },
  bannerTitle: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  bannerDesc: {
    fontSize: 12.5,
    marginTop: 3,
    lineHeight: 18,
  },
  muteBtn: {
    marginTop: 12,
    backgroundColor: COLORS.danger,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  muteBtnText: {
    color: COLORS.white,
    fontSize: 13.5,
    fontWeight: '700',
  },
  chartEmpty: {
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
  },
  chartEmptyText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 76,
    gap: 5,
    paddingHorizontal: 4,
    paddingTop: 8,
  },
  barSlot: {
    flex: 1,
    height: '100%',
    justifyContent: 'flex-end',
  },
  barTrack: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 6,
  },
  chartFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  chartLabel: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  chartLatest: {
    fontSize: 12,
    fontWeight: '700',
  },
});
