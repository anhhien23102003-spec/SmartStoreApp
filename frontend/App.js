import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  Platform,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { activeAlarms, ALERT_LABELS } from './src/config/storeProfile';
import { COLORS, SHADOWS } from './src/config/theme';
import {
  fetchDashboard,
  updateControls,
  muteAlarm,
  clearSession,
} from './src/services/api';
import SplashScreen from './src/screens/SplashScreen';
import LoginScreen from './src/screens/LoginScreen';
import HomeScreen from './src/screens/HomeScreen';
import ControlScreen from './src/screens/ControlScreen';
import AlertsScreen from './src/screens/AlertsScreen';
import ManagementScreen from './src/screens/ManagementScreen';

const TABS = [
  { key: 'home', label: 'Tổng quan', icon: '📊' },
  { key: 'control', label: 'Điều khiển', icon: '🎛️' },
  { key: 'alerts', label: 'Cảnh báo', icon: '🚨' },
  { key: 'manage', label: 'Kết nối', icon: '👤' },
];

export default function App() {
  const [stage, setStage] = useState('splash'); // 'splash' | 'login' | 'main'
  const [user, setUser] = useState(null);
  const [loginMode, setLoginMode] = useState('backend');
  const [savedUsername, setSavedUsername] = useState('admin');
  const [activeTab, setActiveTab] = useState('home');
  const [snapshot, setSnapshot] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const previousAlarms = useRef([]);
  const loadingSnapshot = useRef(false);
  const sessionVersion = useRef(0);

  const sendAlarmNotification = useCallback(async (title, body, alarmLevel = 1) => {
    if (Platform.OS === 'web') return;
    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          sound: alarmLevel >= 2 ? 'default' : undefined,
          priority: Notifications.AndroidNotificationPriority?.HIGH,
          data: { alarmLevel, type: 'smart-store-alarm' },
        },
        trigger: null,
      });
    } catch {
      // Notification permissions are optional; live alerts remain visible in the app.
    }
  }, []);

  const initializeNotifications = useCallback(async () => {
    if (Platform.OS === 'web') return;
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        }),
      });
      await Notifications.requestPermissionsAsync();
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('smart-store-alerts', {
          name: 'Cảnh báo cửa hàng',
          importance: AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#EF4444',
          sound: 'default',
        });
      }
    } catch {
      // The app still receives and displays live alerts through polling/SSE.
    }
  }, []);

  const loadSnapshot = useCallback(async (forceRefresh = false) => {
    if (loadingSnapshot.current) return;
    const version = sessionVersion.current;
    loadingSnapshot.current = true;
    try {
      const data = await fetchDashboard(forceRefresh);
      if (version !== sessionVersion.current) return;
      setSnapshot(data);
      if (!data.status?.deviceOnline || !data.status?.firmwareCompatible) return;
      const alarms = activeAlarms(data.sensors);
      const newAlarms = alarms.filter((key) => !previousAlarms.current.includes(key));
      previousAlarms.current = alarms;
      for (const key of newAlarms) {
        await sendAlarmNotification(ALERT_LABELS[key],
          key === 'HEAT_ALERT' ? `Nhiệt độ khu bếp: ${data.sensors.temperature}°C.` :
          key === 'HUMIDITY_ALERT' ? `Độ ẩm: ${data.sensors.humidity}%.` :
          key === 'GAS_ALERT' ? 'Tín hiệu khí gas / khói vượt ngưỡng của module.' :
          'Thẻ chưa đăng ký hoặc cửa đang khóa từ xa.', key === 'CARD_DENIED' || key === 'GAS_ALERT' ? 2 : 1);
      }
    } catch {
      if (version === sessionVersion.current) {
        setSnapshot((previous) => previous ? { ...previous, status: { ...previous.status, deviceOnline: false, transportConnected: false } } : previous);
      }
    } finally { loadingSnapshot.current = false; }
  }, [sendAlarmNotification]);

  useEffect(() => {
    if (stage !== 'main') return undefined;
    let active = true;
    initializeNotifications().then(() => { if (active) loadSnapshot(true); });
    const timer = setInterval(() => {
      loadSnapshot(false);
    }, 2500);
    return () => { active = false; clearInterval(timer); };
  }, [stage, loadSnapshot, initializeNotifications]);

  const handleLoginSuccess = ({ user: loggedUser, mode, saveId }) => {
    setUser(loggedUser);
    setLoginMode(mode || 'backend');
    if (saveId && loggedUser?.username) {
      setSavedUsername(loggedUser.username);
    } else {
      setSavedUsername('');
    }
    setActiveTab('home');
    setStage('main');
  };

  const handleLogout = () => {
    sessionVersion.current += 1;
    previousAlarms.current = [];
    clearSession();
    setUser(null);
    setSnapshot(null);
    setStage('login');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadSnapshot(true);
    setRefreshing(false);
  };

  const handleUpdateControls = async (updates) => {
    const version = sessionVersion.current;
    const nextControls = await updateControls(updates);
    if (version !== sessionVersion.current) return;
    setSnapshot((prev) =>
      prev
        ? {
            ...prev,
            controls: { ...prev.controls, ...nextControls },
          }
        : prev
    );
    loadSnapshot(true);
    return nextControls;
  };


  const handleMuteAlarm = async () => {
    try {
      await muteAlarm();
      Alert.alert('Đã gửi lệnh', 'Đã gửi lệnh tắt còi báo động tới UNO.');
      loadSnapshot(true);
    } catch (err) {
      Alert.alert('Lỗi', err.message);
    }
  };

  if (stage === 'splash') {
    return <SplashScreen onFinish={() => setStage('login')} />;
  }

  if (stage === 'login') {
    return (
      <LoginScreen
        savedUsername={savedUsername}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const alertCount = snapshot?.history?.length || 0;
  const activeTitle =
    TABS.find((t) => t.key === activeTab)?.label || 'Smart Store PRO';

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.white} />

      {/* ── Top App Bar ── */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.headerLogo}>
            <Text style={styles.headerLogoTxt}>SS</Text>
          </View>
          <View>
            <Text style={styles.headerTitle}>{activeTitle}</Text>
            <Text style={styles.headerSub}>Smart Store PRO</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.syncChip} onPress={handleRefresh}>
          <Text style={styles.syncChipTxt}>↻ Đồng bộ</Text>
        </TouchableOpacity>
      </View>

      {/* ── Active Screen ── */}
      <View style={styles.body}>
        {activeTab === 'home' && (
          <HomeScreen
            user={user}
            snapshot={snapshot}
            refreshing={refreshing}
            onRefresh={handleRefresh}
            onMuteAlarm={handleMuteAlarm}
            onGoControl={() => setActiveTab('control')}
          />
        )}
        {activeTab === 'control' && (
          <ControlScreen
            snapshot={snapshot}
            onUpdateControls={handleUpdateControls}
            onMuteAlarm={handleMuteAlarm}
          />
        )}
        {activeTab === 'alerts' && (
          <AlertsScreen
            snapshot={snapshot}
            refreshing={refreshing}
            onRefresh={handleRefresh}
          />
        )}
        {activeTab === 'manage' && (
          <ManagementScreen
            user={user}
            loginMode={loginMode}
            onLogout={handleLogout}
          />
        )}
      </View>

      {/* ── Bottom Navigation Bar ── */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.tabItem, isActive && styles.tabItemActive]}
              onPress={() => setActiveTab(tab.key)}
              activeOpacity={0.75}
            >
              <View style={{ position: 'relative' }}>
                <Text style={styles.tabIcon}>{tab.icon}</Text>
                {tab.key === 'alerts' && alertCount > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>
                      {alertCount > 9 ? '9+' : alertCount}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.white,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 28 : 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerLogo: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogoTxt: { color: COLORS.white, fontWeight: '900', fontSize: 15 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: COLORS.textPrimary },
  headerSub: { fontSize: 11.5, color: COLORS.textMuted },
  syncChip: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
  },
  syncChipTxt: { color: COLORS.primary, fontWeight: '700', fontSize: 12.5 },
  body: { flex: 1, backgroundColor: COLORS.background },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingBottom: Platform.OS === 'ios' ? 6 : 10,
    paddingHorizontal: 8,
    ...SHADOWS.card,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    borderRadius: 12,
  },
  tabItemActive: {
    backgroundColor: COLORS.primarySoft,
  },
  tabIcon: { fontSize: 20 },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    marginTop: 2,
  },
  tabLabelActive: { color: COLORS.primary, fontWeight: '800' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: COLORS.danger,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: COLORS.white, fontSize: 9.5, fontWeight: '800' },
});
