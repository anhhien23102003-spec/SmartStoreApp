// Shared by Expo, the backend and the web dashboard. Keep this module dependency-free.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StoreProfile = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PROFILE_ID = 'self-service-uno-v1';
  const DEFAULT_CONTROLS = Object.freeze({
    autoMode: true, securityMode: false, lightOn: false, doorOpen: false,
    alertsEnabled: true, muteAlarm: false, gasEnabled: false,
    tempThreshold: 35, humidityMin: 40, humidityMax: 75, alertDelaySec: 5,
  });
  const DEFAULT_SENSORS = Object.freeze({
    temperature: null, humidity: null, environmentValid: false,
    heatAlert: false, humidityAlert: false, accessDenied: false,
    alarmLevel: 0, alarmMuted: false, autoMode: true, securityMode: false,
    lightState: false, doorOpen: false, uptimeSec: 0, profileId: '',
    rfidReady: false, cardEnrolled: false, learningCard: false, lastCardUid: '',
    gasSupported: false, gasReady: false, gasDetected: null, gasAlert: false,
  });
  const ALERT_LABELS = Object.freeze({
    HEAT_ALERT: 'Nhiệt độ khu bếp cao',
    HUMIDITY_ALERT: 'Độ ẩm ngoài khoảng cho phép',
    GAS_ALERT: 'Cảnh báo khí gas / khói',
    CARD_DENIED: 'Thẻ bị từ chối',
  });
  const BOOLEAN_KEYS = ['autoMode', 'securityMode', 'lightOn', 'doorOpen', 'alertsEnabled', 'muteAlarm', 'gasEnabled'];
  const RANGES = {
    tempThreshold: [10, 50, 'Ngưỡng nhiệt độ DHT11 phải từ 10 đến 50°C'],
    humidityMin: [0, 100, 'Ngưỡng độ ẩm phải từ 0 đến 100%'],
    humidityMax: [0, 100, 'Ngưỡng độ ẩm phải từ 0 đến 100%'],
    alertDelaySec: [1, 60, 'Thời gian xác nhận cảnh báo phải từ 1 đến 60 giây'],
  };

  function normalizeControls(raw = {}) {
    raw = raw || {};
    const controls = { ...DEFAULT_CONTROLS };
    for (const key of BOOLEAN_KEYS) {
      if (typeof raw[key] === 'boolean') controls[key] = raw[key];
    }
    for (const [key, [min, max]] of Object.entries(RANGES)) {
      if (typeof raw[key] === 'number' && Number.isFinite(raw[key]) && raw[key] >= min && raw[key] <= max) {
        controls[key] = raw[key];
      }
    }
    if (controls.humidityMin >= controls.humidityMax) {
      controls.humidityMin = DEFAULT_CONTROLS.humidityMin;
      controls.humidityMax = DEFAULT_CONTROLS.humidityMax;
    }
    if (controls.securityMode) controls.doorOpen = false;
    return controls;
  }

  function validateControls(updates, current = DEFAULT_CONTROLS) {
    if (!updates || typeof updates !== 'object' || Array.isArray(updates) || !Object.keys(updates).length) {
      throw new Error('Không có tham số điều khiển hợp lệ');
    }
    const allowed = {};
    for (const [key, value] of Object.entries(updates)) {
      if (BOOLEAN_KEYS.includes(key)) {
        if (typeof value !== 'boolean') throw new Error(`Giá trị ${key} phải là bật/tắt`);
        allowed[key] = value;
      } else if (RANGES[key]) {
        const [min, max, message] = RANGES[key];
        if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
          throw new Error(message);
        }
        allowed[key] = Math.round(value * 10) / 10;
      } else {
        throw new Error(`Chức năng ${key} đã tắt trong mô hình quầy ăn`);
      }
    }
    const next = { ...normalizeControls(current), ...allowed };
    if (next.humidityMin >= next.humidityMax) throw new Error('Độ ẩm tối thiểu phải nhỏ hơn độ ẩm tối đa');
    if (next.securityMode && allowed.doorOpen === true) {
      throw new Error('Tắt khóa cửa từ xa trước khi mở cửa');
    }
    if (allowed.securityMode === true) allowed.doorOpen = false;
    if (updates.doorOpen !== undefined && updates.securityMode !== true) allowed.autoMode = false;
    return allowed;
  }

  function normalizeSensors(raw = {}) {
    raw = raw || {};
    const sensors = { ...DEFAULT_SENSORS };
    for (const key of Object.keys(sensors)) {
      if (raw[key] !== undefined && typeof raw[key] === typeof sensors[key]) sensors[key] = raw[key];
    }
    sensors.temperature = Number.isFinite(raw.temperature) ? raw.temperature : null;
    sensors.humidity = Number.isFinite(raw.humidity) ? raw.humidity : null;
    sensors.gasDetected = typeof raw.gasDetected === 'boolean' ? raw.gasDetected : null;
    sensors.gasReady = sensors.gasSupported && sensors.gasReady && sensors.gasDetected !== null;
    if (!sensors.gasReady) { sensors.gasDetected = null; sensors.gasAlert = false; }
    if (sensors.gasDetected !== true) sensors.gasAlert = false;
    sensors.environmentValid = sensors.environmentValid && sensors.temperature !== null &&
      sensors.humidity !== null && sensors.humidity >= 0 && sensors.humidity <= 100;
    if (!sensors.environmentValid) {
      sensors.temperature = null;
      sensors.humidity = null;
      sensors.heatAlert = false;
      sensors.humidityAlert = false;
    }
    // Ignore alerts from firmware for a different hardware profile.
    if (sensors.profileId !== PROFILE_ID) {
      sensors.heatAlert = false;
      sensors.humidityAlert = false;
      sensors.accessDenied = false;
      sensors.environmentValid = false;
      sensors.gasSupported = sensors.gasReady = sensors.gasAlert = false;
      sensors.gasDetected = null;
    }
    sensors.alarmLevel = sensors.gasAlert || sensors.accessDenied ? 2 : (sensors.heatAlert || sensors.humidityAlert ? 1 : 0);
    return sensors;
  }

  function normalizeHistory(raw) {
    return Object.entries(raw || {})
      .filter(([, item]) => item && ALERT_LABELS[item.event])
      .map(([id, item]) => ({ id, event: item.event, detail: String(item.detail || ''), uptimeSec: Number(item.uptimeSec || 0) }))
      .reverse();
  }

  function activeAlarms(sensors = {}) {
    return [sensors.gasAlert && 'GAS_ALERT', sensors.heatAlert && 'HEAT_ALERT', sensors.humidityAlert && 'HUMIDITY_ALERT',
      sensors.accessDenied && 'CARD_DENIED'].filter(Boolean);
  }

  function gasStatus(sensors = {}, controls = {}, available = false) {
    if (!available) return 'Chờ UNO kết nối';
    if (!sensors.gasSupported) return 'Cần nạp firmware có hỗ trợ khí gas';
    if (!controls.gasEnabled) return 'Chưa bật giám sát';
    if (!sensors.gasReady) return 'Đang chờ khởi động (60 giây sau khi bật)';
    return sensors.gasDetected ? 'Tín hiệu khí gas / khói vượt ngưỡng' : 'Chưa có tín hiệu vượt ngưỡng';
  }

  return { PROFILE_ID, DEFAULT_CONTROLS, DEFAULT_SENSORS, ALERT_LABELS,
    normalizeControls, validateControls, normalizeSensors, normalizeHistory, activeAlarms, gasStatus };
});
