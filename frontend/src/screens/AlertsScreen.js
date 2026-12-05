import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { COLORS } from '../config/theme';
import { SectionCard, formatUptime } from '../components/CommonUI';
import { ALERT_LABELS } from '../config/storeProfile';

export default function AlertsScreen({ snapshot, refreshing, onRefresh }) {
  const [filter, setFilter] = useState('ALL');
  const history = (snapshot?.history || []).filter((item) => ALERT_LABELS[item.event] && (filter === 'ALL' || item.event === filter));
  return (
    <ScrollView contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <View style={styles.filters}>
        {[['ALL', 'Tất cả'], ['HEAT_ALERT', 'Nhiệt độ'], ['HUMIDITY_ALERT', 'Độ ẩm'], ['GAS_ALERT', 'Khí gas'], ['CARD_DENIED', 'Thẻ bị từ chối']].map(([key, label]) => (
          <TouchableOpacity key={key} style={[styles.chip, filter === key && styles.selected]} onPress={() => setFilter(key)}>
            <Text style={{ color: filter === key ? COLORS.white : COLORS.textPrimary }}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {history.length === 0 && <SectionCard title="Chưa có cảnh báo" subtitle="Lịch sử nhiệt độ, độ ẩm, khí gas và thẻ bị từ chối sẽ hiển thị tại đây." />}
      {history.map((item) => (
        <SectionCard key={item.id} title={ALERT_LABELS[item.event]} subtitle={'Uptime thiết bị: ' + formatUptime(item.uptimeSec)}>
          <Text>{item.detail}</Text>
        </SectionCard>
      ))}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 28 }, filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { padding: 10, borderRadius: 20, backgroundColor: COLORS.white }, selected: { backgroundColor: COLORS.primary },
});
