import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Switch, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { COLORS } from '../config/theme';
import { SectionCard } from '../components/CommonUI';
import { DEFAULT_CONTROLS, gasStatus } from '../config/storeProfile';

export default function ControlScreen({ snapshot, onUpdateControls, onMuteAlarm }) {
  const controls = snapshot?.controls || DEFAULT_CONTROLS;
  const sensors = snapshot?.sensors || {};
  const available = snapshot?.status?.deviceOnline && snapshot?.status?.firmwareCompatible;
  const [edits, setDraft] = useState(null);
  const draft = edits || controls;
  const [saving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    try {
      await onUpdateControls({
        tempThreshold: draft.tempThreshold, humidityMin: draft.humidityMin,
        humidityMax: draft.humidityMax, alertDelaySec: draft.alertDelaySec,
      });
      setDraft(null);
    } catch (error) {
      Alert.alert('Không lưu được ngưỡng', error.message);
    } finally { setSaving(false); }
  };
  const update = async (value) => {
    try { await onUpdateControls(value); } catch (error) { Alert.alert('Không gửi được lệnh', error.message); }
  };
  const toggle = (label, hint, key, disabled = false) => (
    <View style={styles.row} key={key}>
      <View style={styles.label}><Text style={styles.title}>{label}</Text><Text style={styles.hint}>{hint}</Text></View>
      <Switch disabled={disabled} value={Boolean(controls[key])} onValueChange={(value) => update({ [key]: value })} />
    </View>
  );
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <SectionCard title="🚪 Cửa và thẻ RFID">
        {toggle('Mở cửa bằng thẻ', 'Thẻ đã đăng ký mở cửa trong 4 giây rồi tự đóng.', 'autoMode')}
        {toggle('Khóa cửa từ xa', 'Giữ cửa đóng và từ chối quét thẻ. Tắt khóa trước khi mở cửa.', 'securityMode')}
        <Text style={styles.hint}>Lệnh mở/đóng chuyển cửa sang thủ công. Tắt khóa cửa từ xa trước khi mở cửa.</Text>
        <View style={styles.row}>
          <TouchableOpacity accessibilityRole="button" disabled={controls.securityMode}
            style={[styles.button, controls.securityMode && styles.disabled]} onPress={() => update({ doorOpen: true })}>
            <Text style={styles.buttonText}>Mở cửa</Text>
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={() => update({ doorOpen: false })}>
            <Text style={styles.buttonText}>Đóng cửa</Text>
          </TouchableOpacity>
        </View>
      </SectionCard>
      <SectionCard title="💡 Đèn quầy">
        {toggle('Bật đèn', 'Điều khiển độc lập với chế độ tự động của cửa.', 'lightOn')}
      </SectionCard>
      <SectionCard title="🌡️ Cảnh báo khu bếp">
        {toggle('Giám sát nhiệt độ và độ ẩm', 'Không ảnh hưởng đến cảnh báo thẻ bị từ chối.', 'alertsEnabled')}
        {[
          ['tempThreshold', 'Ngưỡng nhiệt độ cao (°C)', 10, 50],
          ['humidityMin', 'Độ ẩm tối thiểu (%)', 0, 99],
          ['humidityMax', 'Độ ẩm tối đa (%)', 1, 100],
          ['alertDelaySec', 'Thời gian vượt ngưỡng (giây)', 1, 60],
        ].map(([key, label, min, max]) => (
          <View style={styles.row} key={key}>
            <Text style={styles.label}>{label}</Text>
            <TouchableOpacity accessibilityLabel={'Giảm ' + label} style={styles.step} onPress={() => {
              setDraft((prev) => ({ ...(prev || controls), [key]: Math.max(min, (prev || controls)[key] - 1) }));
            }}><Text>−</Text></TouchableOpacity>
            <Text style={styles.number}>{draft[key]}</Text>
            <TouchableOpacity accessibilityLabel={'Tăng ' + label} style={styles.step} onPress={() => {
              setDraft((prev) => ({ ...(prev || controls), [key]: Math.min(max, (prev || controls)[key] + 1) }));
            }}><Text>+</Text></TouchableOpacity>
          </View>
        ))}
        <TouchableOpacity style={styles.button} disabled={saving} onPress={save}>
          {saving ? <ActivityIndicator color={COLORS.white} /> : <Text style={styles.buttonText}>Lưu ngưỡng cảnh báo</Text>}
        </TouchableOpacity>
      </SectionCard>
      <SectionCard title="Khí gas / khói">
        {toggle('Giám sát khí gas', 'Chỉ bật sau khi đã nối cảm biến. Hoạt động độc lập với giám sát nhiệt độ và độ ẩm.', 'gasEnabled', !available || !sensors.gasSupported)}
        <Text style={styles.hint}>{gasStatus(sensors, controls, available)}</Text>
        <Text style={styles.hint}>Chờ 60 giây sau khi bật; tín hiệu vượt ngưỡng liên tục 1 giây sẽ bật còi và LED. Ngưỡng chỉnh trên module.</Text>
      </SectionCard>
      <SectionCard title="🔇 Tắt còi">
        <Text style={styles.hint}>Cảnh báo vẫn hiển thị. Sự cố mới sẽ kích hoạt còi trở lại.</Text>
        <TouchableOpacity style={[styles.button, { backgroundColor: COLORS.danger }]} onPress={onMuteAlarm}>
          <Text style={styles.buttonText}>Tắt còi đang kêu</Text>
        </TouchableOpacity>
      </SectionCard>
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 28, backgroundColor: COLORS.background },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 10 },
  label: { flex: 1, color: COLORS.textPrimary }, title: { fontWeight: '700', color: COLORS.textPrimary },
  hint: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18, marginVertical: 5 },
  button: { flexGrow: 1, backgroundColor: COLORS.primary, borderRadius: 10, padding: 13, marginTop: 8 },
  buttonText: { color: COLORS.white, fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: 0.4 }, number: { width: 32, textAlign: 'center', fontWeight: '700' },
  step: { padding: 12, borderRadius: 8, backgroundColor: COLORS.surfaceAlt },
});
