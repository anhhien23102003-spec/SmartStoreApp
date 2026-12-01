import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { COLORS, SHADOWS } from '../config/theme';
import { SectionCard, StatusPill } from '../components/CommonUI';

export default function ControlScreen({ snapshot, onUpdateControls, onMuteAlarm, onResetCounter }) {
  const controls = snapshot?.controls || {};
  const [tempThresh, setTempThresh] = useState(Number(controls.tempThreshold || 30));
  const [gasThresh, setGasThresh] = useState(Number(controls.gasThreshold || 2500));
  const [threshDirty, setThreshDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (threshDirty) return;
    if (controls.tempThreshold !== undefined) {
      setTempThresh(Number(controls.tempThreshold));
    }
    if (controls.gasThreshold !== undefined) {
      setGasThresh(Number(controls.gasThreshold));
    }
  }, [controls.tempThreshold, controls.gasThreshold, threshDirty]);

  const handleToggleDevice = (key) => {
    const next = !controls[key];
    const payload = controls.autoMode ? { autoMode: false, [key]: next } : { [key]: next };
    onUpdateControls(payload);
  };

  const handleSaveThresholds = async () => {
    setSaving(true);
    try {
      await onUpdateControls({ tempThreshold: tempThresh, gasThreshold: gasThresh });
      setThreshDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Smart Modes ── */}
      <SectionCard
        title="🤖 Chế độ Vận hành Thông minh"
        subtitle="Đồng bộ trực tiếp với ESP32 Smart Store"
        right={
          <StatusPill
            label={controls.autoMode ? 'AUTO' : 'THỦ CÔNG'}
            tone={controls.autoMode ? 'primary' : 'warning'}
          />
        }
      >
        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.switchTitle}>Chế độ Tự động (AUTO)</Text>
            <Text style={styles.switchSub}>
              Tự bật đèn khi tối, quạt khi nóng, mở cửa khi có khách
            </Text>
          </View>
          <Switch
            value={Boolean(controls.autoMode)}
            onValueChange={(v) => onUpdateControls({ autoMode: v })}
            trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
            thumbColor={controls.autoMode ? COLORS.primary : '#F8FAFC'}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.switchTitle}>Chế độ Bảo vệ ban đêm (Security)</Text>
            <Text style={styles.switchSub}>
              Khóa cửa 0° &amp; kích hoạt còi hú nếu có chuyển động PIR
            </Text>
          </View>
          <Switch
            value={Boolean(controls.securityMode)}
            onValueChange={(v) => onUpdateControls({ securityMode: v })}
            trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
            thumbColor={controls.securityMode ? COLORS.danger : '#F8FAFC'}
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.switchRow}>
          <View style={styles.switchTextWrap}>
            <Text style={styles.switchTitle}>Chuông chào khách (Welcome Chime)</Text>
            <Text style={styles.switchSub}>Phát âm báo nhẹ khi có khách bước vào cửa hàng</Text>
          </View>
          <Switch
            value={Boolean(controls.welcomeChime)}
            onValueChange={(v) => onUpdateControls({ welcomeChime: v })}
            trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
            thumbColor={controls.welcomeChime ? COLORS.primary : '#F8FAFC'}
          />
        </View>
      </SectionCard>

      {/* ── Manual Device Controls ── */}
      <SectionCard
        title="🎛️ Điều khiển Thiết bị (GPIO)"
        subtitle={
          controls.autoMode
            ? 'Bấm nút bất kỳ sẽ tự chuyển sang chế độ Thủ công (APP)'
            : 'Đang ở chế độ Thủ công (APP)'
        }
      >
        <View style={styles.deviceGrid}>
          <TouchableOpacity
            style={[styles.ctrlTile, controls.lightOn && styles.ctrlTileActive]}
            onPress={() => handleToggleDevice('lightOn')}
            activeOpacity={0.82}
          >
            <Text style={styles.tileIcon}>💡</Text>
            <Text style={styles.tileLabel}>Đèn cửa hàng</Text>
            <View style={[styles.tileBadge, controls.lightOn && styles.tileBadgeOn]}>
              <Text style={[styles.tileBadgeText, controls.lightOn && { color: COLORS.white }]}>
                {controls.lightOn ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.ctrlTile, controls.fanOn && styles.ctrlTileActive]}
            onPress={() => handleToggleDevice('fanOn')}
            activeOpacity={0.82}
          >
            <Text style={styles.tileIcon}>🌀</Text>
            <Text style={styles.tileLabel}>Quạt thông gió</Text>
            <View style={[styles.tileBadge, controls.fanOn && styles.tileBadgeOn]}>
              <Text style={[styles.tileBadgeText, controls.fanOn && { color: COLORS.white }]}>
                {controls.fanOn ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.ctrlTile, controls.doorOpen && styles.ctrlTileActive]}
            onPress={() => handleToggleDevice('doorOpen')}
            activeOpacity={0.82}
          >
            <Text style={styles.tileIcon}>🚪</Text>
            <Text style={styles.tileLabel}>Cửa Servo</Text>
            <View style={[styles.tileBadge, controls.doorOpen && styles.tileBadgeOn]}>
              <Text style={[styles.tileBadgeText, controls.doorOpen && { color: COLORS.white }]}>
                {controls.doorOpen ? 'MỞ 90°' : 'ĐÓNG 0°'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      </SectionCard>

      {/* ── Threshold Configuration ── */}
      <SectionCard
        title="🎚️ Cấu hình Ngưỡng Cảnh báo"
        subtitle="Điều chỉnh ngưỡng kích hoạt quạt & còi báo động"
      >
        <View style={styles.stepperBox}>
          <View>
            <Text style={styles.stepperLabel}>Ngưỡng nhiệt độ cao</Text>
            <Text style={styles.stepperVal}>{tempThresh.toFixed(1)} °C</Text>
          </View>
          <View style={styles.stepperBtns}>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => {
                setThreshDirty(true);
                setTempThresh((v) => Math.max(15, Number((v - 1).toFixed(1))));
              }}
            >
              <Text style={styles.stepBtnTxt}>−</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => {
                setThreshDirty(true);
                setTempThresh((v) => Math.min(50, Number((v + 1).toFixed(1))));
              }}
            >
              <Text style={styles.stepBtnTxt}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.stepperBox, { marginTop: 12 }]}>
          <View>
            <Text style={styles.stepperLabel}>Ngưỡng báo cháy / Khí Gas</Text>
            <Text style={styles.stepperVal}>{gasThresh} ADC</Text>
          </View>
          <View style={styles.stepperBtns}>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => {
                setThreshDirty(true);
                setGasThresh((v) => Math.max(800, v - 100));
              }}
            >
              <Text style={styles.stepBtnTxt}>−</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.stepBtn}
              onPress={() => {
                setThreshDirty(true);
                setGasThresh((v) => Math.min(3900, v + 100));
              }}
            >
              <Text style={styles.stepBtnTxt}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSaveThresholds}
          disabled={saving}
          activeOpacity={0.85}
        >
          {saving ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.saveBtnText}>💾 Lưu ngưỡng lên ESP32</Text>
          )}
        </TouchableOpacity>
      </SectionCard>

      {/* ── Quick Emergency Actions ── */}
      <SectionCard title="⚡ Tác vụ Nhanh">
        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.actionBtnDanger} onPress={onMuteAlarm} activeOpacity={0.85}>
            <Text style={styles.actionBtnText}>🔇 Tắt còi báo động</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtnNeutral}
            onPress={onResetCounter}
            activeOpacity={0.85}
          >
            <Text style={styles.actionBtnDark}>🔄 Reset lượt khách</Text>
          </TouchableOpacity>
        </View>
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 16, paddingBottom: 28 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
  },
  switchTextWrap: { flex: 1 },
  switchTitle: { fontSize: 14.5, fontWeight: '700', color: COLORS.textPrimary },
  switchSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 10 },
  deviceGrid: { flexDirection: 'row', gap: 10 },
  ctrlTile: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.border,
  },
  ctrlTileActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  tileIcon: { fontSize: 26, marginBottom: 6 },
  tileLabel: { fontSize: 12.5, fontWeight: '700', color: COLORS.textPrimary, textAlign: 'center' },
  tileBadge: {
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 99,
    backgroundColor: '#E2E8F0',
  },
  tileBadgeOn: { backgroundColor: COLORS.primary },
  tileBadgeText: { fontSize: 10.5, fontWeight: '800', color: COLORS.textSecondary },
  stepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stepperLabel: { fontSize: 12.5, color: COLORS.textSecondary, fontWeight: '600' },
  stepperVal: { fontSize: 20, fontWeight: '800', color: COLORS.primary, marginTop: 2 },
  stepperBtns: { flexDirection: 'row', gap: 10 },
  stepBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.card,
  },
  stepBtnTxt: { fontSize: 22, fontWeight: '700', color: COLORS.textPrimary },
  saveBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.elevated,
  },
  saveBtnText: { color: COLORS.white, fontWeight: '700', fontSize: 14.5 },
  quickActions: { flexDirection: 'row', gap: 10 },
  actionBtnDanger: {
    flex: 1,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  actionBtnText: { color: '#B91C1C', fontWeight: '700', fontSize: 13 },
  actionBtnNeutral: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  actionBtnDark: { color: COLORS.textPrimary, fontWeight: '700', fontSize: 13 },
});
