import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { COLORS, SHADOWS } from '../config/theme';
import { StatusPill, formatUptime } from '../components/CommonUI';

export default function AlertsScreen({ snapshot, refreshing, onRefresh }) {
  const [tab, setTab] = useState('alerts'); // 'alerts' | 'audit'
  const [filter, setFilter] = useState('ALL'); // 'ALL' | 'FIRE_ALERT' | 'INTRUDER_ALERT'

  const history = snapshot?.history || [];
  const auditLogs = snapshot?.auditLogs || [];

  const filteredAlerts =
    filter === 'ALL' ? history : history.filter((item) => item.event === filter);

  return (
    <View style={styles.container}>
      {/* ── Segment Switch ── */}
      <View style={styles.segmentWrap}>
        <TouchableOpacity
          style={[styles.segBtn, tab === 'alerts' && styles.segBtnActive]}
          onPress={() => setTab('alerts')}
        >
          <Text style={[styles.segText, tab === 'alerts' && styles.segTextActive]}>
            🚨 Cảnh báo IoT ({history.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.segBtn, tab === 'audit' && styles.segBtnActive]}
          onPress={() => setTab('audit')}
        >
          <Text style={[styles.segText, tab === 'audit' && styles.segTextActive]}>
            📝 Nhật ký ({auditLogs.length})
          </Text>
        </TouchableOpacity>
      </View>

      {tab === 'alerts' && (
        <View style={styles.filterRow}>
          {[
            { key: 'ALL', label: 'Tất cả' },
            { key: 'FIRE_ALERT', label: '🔥 Cháy / Gas' },
            { key: 'INTRUDER_ALERT', label: '🚨 Đột nhập' },
          ].map((f) => (
            <TouchableOpacity
              key={f.key}
              style={[styles.chip, filter === f.key && styles.chipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text style={[styles.chipText, filter === f.key && styles.chipTextActive]}>
                {f.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />
        }
      >
        {tab === 'alerts' ? (
          filteredAlerts.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyIcon}>🛡️</Text>
              <Text style={styles.emptyTitle}>Chưa có cảnh báo nào</Text>
              <Text style={styles.emptySub}>
                Các sự kiện cháy/gas hoặc đột nhập từ ESP32 sẽ hiển thị tại đây.
              </Text>
            </View>
          ) : (
            filteredAlerts.map((item) => {
              const isFire = item.event === 'FIRE_ALERT';
              return (
                <View
                  key={item.id}
                  style={[
                    styles.itemCard,
                    {
                      borderLeftWidth: 4,
                      borderLeftColor: isFire ? COLORS.danger : COLORS.orange,
                    },
                  ]}
                >
                  <View style={styles.itemHead}>
                    <Text style={styles.itemTitle}>
                      {isFire ? '🔥 Cảnh báo Cháy / Khí Gas' : '🚨 Phát hiện Đột nhập'}
                    </Text>
                    <StatusPill
                      label={`Uptime ${formatUptime(item.uptimeSec)}`}
                      tone={isFire ? 'danger' : 'warning'}
                    />
                  </View>
                  <Text style={styles.itemDetail}>{item.detail}</Text>
                </View>
              );
            })
          )
        ) : auditLogs.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>📋</Text>
            <Text style={styles.emptyTitle}>Chưa có nhật ký Backend</Text>
            <Text style={styles.emptySub}>
              Kết nối với Backend LAN để xem đầy đủ lịch sử đăng nhập &amp; điều khiển.
            </Text>
          </View>
        ) : (
          auditLogs.map((log) => (
            <View key={log.id} style={styles.itemCard}>
              <View style={styles.itemHead}>
                <Text style={styles.itemTitle}>{log.action}</Text>
                <StatusPill label={log.actor || 'system'} tone="primary" />
              </View>
              <Text style={styles.itemDetail}>{log.detail}</Text>
              <Text style={styles.itemTime}>
                {log.createdAt ? new Date(log.createdAt).toLocaleString('vi-VN') : ''}
              </Text>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  segmentWrap: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  segBtnActive: { backgroundColor: COLORS.primary },
  segText: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary },
  segTextActive: { color: COLORS.white },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primary,
  },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.primary, fontWeight: '700' },
  scrollContent: { padding: 16, paddingBottom: 28 },
  itemCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  itemHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  itemTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary, flex: 1 },
  itemDetail: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 19 },
  itemTime: { fontSize: 11.5, color: COLORS.textMuted, marginTop: 6 },
  emptyBox: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 32,
    alignItems: 'center',
    marginTop: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyIcon: { fontSize: 38, marginBottom: 10 },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  emptySub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
});
